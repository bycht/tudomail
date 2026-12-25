import {Parser} from 'htmlparser2'
import {hasSensitiveContent} from '../localCodes.ts'
import {markupLimit,validName} from './program.ts'

export type ViewNode={tag:string,props:Record<string,string>,style?:Record<string,string>,children:(ViewNode|string)[]}
export type ViewOutput={kind:'copy'|'save'|'reply',label:string,text:string}
export type ParsedView={nodes:ViewNode['children'],outputs:ViewOutput[]}

const html=new Set(('div section header footer main article aside p span strong b i em u s sub sup small mark br hr pre code blockquote '+
  'h1 h2 h3 h4 h5 h6 ol ul li dl dt dd figure figcaption table thead tbody tfoot tr td th caption '+
  'label button input textarea select option output progress meter time details summary fieldset legend').split(' '))
const svg=new Set('svg g path rect circle ellipse line polygon polyline title desc text tspan'.split(' '))
const svged=new Set('viewbox x y x1 y1 x2 y2 cx cy rx ry r d fill stroke stroke-width stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity fill-opacity stroke-opacity points text-anchor dominant-baseline width height font-size font-weight transform'.split(' '))
const controls=new Set(['input','textarea','select','button'])
const types=new Set('text number range checkbox radio date time month week datetime-local search'.split(' '))
const fields=new Set('type name value checked selected step min max rows maxlength placeholder disabled readonly'.split(' '))
const styleNames=new Set(('display flex flex-direction flex-wrap flex-grow flex-shrink flex-basis align-items justify-content align-self justify-items '+
  'grid-template-columns grid-template-rows grid-column grid-row gap column-gap row-gap width height max-height max-width min-width '+
  'margin margin-block margin-inline margin-top margin-left margin-bottom margin-right padding padding-top padding-bottom padding-left padding-right padding-inline padding-block '+
  'color background background-color border border-color border-left border-right border-bottom border-top border-radius text-align text-decoration font-weight font-size line-height white-space').split(' '))
const palette=/^var\(--(?:accent|ink|muted|good|warn|line|soft|soft-blue|blue|border|text|green|red)\)$/i
const paint=(v:string)=>palette.test(v)||/^(?:none|currentcolor|transparent|#[a-f0-9]{3,4}|#[a-f0-9]{6}|#[a-f0-9]{8})$/i.test(v)
const cssName=(s:string)=>s.replace(/-([a-z])/g,(_,c:string)=>c.toUpperCase())
const badText=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]|(?:\w+:\/\/|www\.|mailto:|javascript:|data:text\/|[\w.]+@[\w-]+\.)/iu
// Treat generated fields as untrusted even when a provider returns ordinary
// text controls for a credential. Check decoded labels, including split tags.
const asksForCredential=(value:string)=>hasSensitiveContent(value,credential)
const credential=/密[码碼]|助[记記][词詞]|私[钥鑰]|密[钥鑰]|口令|パスワード|暗証番号|秘密鍵|password|passcode|(?:api|private)[ _-]?key|(?:seed|recovery) phrase|(?:login|security|verification|one.time)[ _-]?code|\botp\b/iu

// Copy individual presentation properties only. No URL-bearing, positioned,
// invisible, overlaid, inherited app classes or host event attributes.
function layout(raw:string) {
  const result:Record<string,string>={}
  for(const pair of raw.split(';')){
    const [property,value]=pair.trim().split(/\s*:\s*/)
    if(!value||!styleNames.has(property)||value.length>108)continue
    if(/color|background/.test(property)){
      if(!paint(value))continue
      if(value.startsWith('#')&&/^#([a-f\d])\1{2}$|^#([a-f\d]{2})\2{2}$/i.test(value)){
        if(property.startsWith('background'))result.background='var(--soft)'
        continue
      }
    }else if(property.startsWith('border')&&property!=='border-radius'){
      if(!/^[0-4]px (?:solid|dashed|dotted) /.test(value)||!paint(value.split(' ').pop()!))continue
    }else if(property==='display'){
      if(!/^(?:block|inline|inline-block|flex|inline-flex|grid|inline-grid)$/.test(value))continue
    }else if(property==='font-size'){
      if(!/^(?:1[2-9]|2\d|3[0-6])px$/.test(value))continue
    }else if(property.startsWith('grid-template')){
      // No arbitrary repeat counts or deeply nested CSS.
      if(!/^[\d.\s%a-z(),-]+$/.test(value)||/repeat\(/i.test(value)&&
        !/^repeat\((?:[1-9]|1[0-2]|auto-fill|auto-fit),\s*(?:minmax\([\d.\sa-z%,]+\)|[\d.a-z%]+)\)$/.test(value))continue
      if(/(?:\d{4,}|subgrid|masonry)/i.test(value))continue
    }else if(!/^[\da-z][\da-z% .\/-]*$/i.test(value)||/-\d|(?:^|[^\d.])\d{4,}/.test(value))continue
    result[cssName(property)]=value
  }
  return result
}

function vector(key:string,value:string){
  if(!svged.has(key))return false
  if(key==='fill'||key==='stroke')return paint(value)
  if(key==='d')return value.length<6000&&/^[\dmMlLvVhHaAsStTcCqQzZeE .,+-]+$/.test(value)
  if(key==='transform')return value.length<180&&/^(?:(?:translate|scale|rotate|matrix|skewX|skewY)\([\d .,+-]+\)\s*)+$/.test(value)
  return value.length<2400&&/^[a-zA-Z0-9 .,%+-]+$/.test(value)
}

export const nodeText=(node:ViewNode):string=>node.children.map(c=>typeof c==='string'?c:nodeText(c)).join('')

// Parse into a fresh tree, never mount markup or spread raw attributes into React.
export function parseView(markup:string):ParsedView|undefined{
  if(typeof markup!=='string'||markup.length>markupLimit||!markup.trim())return
  const root:ViewNode={tag:'',props:{},children:[]}
  const stack=[root]
  const outputs:ViewOutput[]=[]
  let count=0,useful=false
  const reject=():never=>{throw new Error('Invalid view')}
  try{
    const parser=new Parser({
      onopentag(tag,attrs){
        if(++count>450||stack.length>22||Object.keys(attrs).length>36)reject()
        const parent=stack.at(-1)!
        const output=tag==='reply'||tag==='save'||tag==='copy'
        const vectorParent=svg.has(parent.tag)
        if(!output&&!(vectorParent||tag==='svg'?svg:html).has(tag))reject()
        if(controls.has(tag)&&(!validName(attrs.name||'')||!attrs.name))reject()
        if(controls.has(tag)&&[attrs.name,attrs.placeholder,attrs.title,attrs['aria-label']].some(v=>v&&asksForCredential(v)))reject()
        if(tag==='input'&&!types.has(attrs.type||'text'))reject()
        if(tag==='button'||tag==='input'||tag==='textarea'||tag==='select'||tag==='svg'||tag==='progress'||tag==='meter')useful=true
        const props:Record<string,string>={}
        const node:ViewNode={tag,props,children:[]}
        for(const [key,value] of Object.entries(attrs)){
          if(/^on/i.test(key)||/^(href|src|srcdoc|formaction|action|is|form|xlink:href)$/.test(key))reject()
          if(badText.test(value))reject()
          if(key==='style')node.style=layout(value)
          else if(key==='class')props.className=value.split(/\s+/).filter(k=>/^[a-z][\w-]{0,32}$/.test(k)).map(k=>'lv-'+k).join(' ')
          else if(key==='aria-label'||key==='title'||key==='aria-pressed'||key==='aria-expanded')props[key]=value.slice(0,220)
          else if(output&&key==='label')props.label=value.trim().slice(0,64)
          else if(svg.has(tag)&&vector(key,value))props[key==='viewbox'?'viewBox':cssName(key)]=value
          else if((controls.has(tag)||tag==='option'||tag==='progress'||tag==='meter')&&fields.has(key))props[key]=value
          else if((tag==='th'||tag==='td')&&key==='colspan'&&/^[1-9]$/.test(value))props.colSpan=value
        }
        if(!output)parent.children.push(node)
        stack.push(node)
      },
      ontext(text){
        if(++count>950||badText.test(text))reject()
        stack.at(-1)!.children.push(text)
      },
      onclosetag(tag){
        const node=stack.pop()!
        if(!node||node.tag!==tag||!stack.length)reject()
        if(tag==='reply'||tag==='save'||tag==='copy'){
          const text=nodeText(node).trim()
          if(!text)return
          if(outputs.length>=6||text.length>6000||node.children.some(c=>typeof c!=='string')||badText.test(text))reject()
          outputs.push({kind:tag,text,label:node.props.label||''})
        }
      },
    },{decodeEntities:true,recognizeSelfClosing:true})
    parser.end(markup)
    if(stack.length!==1||(!useful&&!outputs.length)||(!useful&&!nodeText(root).trim()))return
    if(asksForCredential(nodeText(root))||outputs.some(o=>asksForCredential(o.text+o.label)))return
    return {nodes:root.children,outputs}
  }catch{return}
}
