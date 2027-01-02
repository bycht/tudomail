import {Parser} from 'htmlparser2'
import {allowedCssProperties} from 'lettersanitizer'
import type {Email} from 'postal-mime'
import {mailWebUrl} from './mailActions.ts'
import {isAddress} from './recipients.ts'
import {rasterPixels} from './bodyRaster.ts'

// IMAP and file imports share the same DOM-free, inert storage format.
// Only the open message is materialized for the browser sanitizer.
export type BodyPart=string|[string,Record<string,string>,BodyPart[]]
export type MailBody={tree:string,css?:string,images?:string[],version?:2,lang?:string,dir?:string}
// Early cached layouts discarded the hidden half of responsive messages.
// Only refresh those that could be missing an alternate layout.
export function needsResponsiveRefresh(body:MailBody){
  if(body.version||!body.css)return false
  const start=body.css.search(/@media\b/i)
  return start>=0&&/(?:display|visibility)\s*:/i.test(body.css.slice(start))
}
const words=(s:string)=>new Set(s.split(/\s+/))
const tags=words('body div span p br wbr hr a h1 h2 h3 h4 h5 h6 strong em b i s u del ins mark small big sub sup code pre kbd samp var tt font center blockquote q cite address abbr time bdi bdo ruby rt rp table colgroup col caption thead tbody tfoot tr td th ul ol li dl dd dt section article aside header footer main figure figcaption img')
const ignore=words('script iframe object embed svg math canvas noscript template title audio video textarea select')
const attributes=words('dir lang title aria-label align valign bgcolor color face size border cellpadding cellspacing colspan rowspan width height start id class')
export const bodyTag=(tag:string)=>tags.has(tag)
export const bodyAttribute=(name:string)=>attributes.has(name)
// The library supplies the mail CSS vocabulary. The reader loads images
// separately and owns zoom and wrapping, including in the offline edition.
const excluded=words('background background-image list-style zoom mix-blend-mode')
export const mailCss=[...allowedCssProperties.filter(key=>!excluded.has(key)),'overflow-wrap','visibility']
const properties=new Set(mailCss)

// An image and its fallback colour often share a single declaration. Keep
// only a colour token; never pass the CSS resource to the document.
function backgroundColor(value:string){
  const base=value.replace(/\s*!important\s*$/i,'').replace(/url\((?:"[^"]*"|'[^']*'|[^)]*)\)/gi,' ')
  const color=base.match(/(?:^|\s)(#[a-f\d]{3,8}|(?:rgba?|hsla?)\([\d\s,.%/+-]+\))(?=\s|$)/i)?.[1]||
    base.split(/\s+/).find(s=>/^[a-z]+$/i.test(s)&&!/^(?:left|right|top|bottom|center|repeat|scroll|fixed|cover|contain|auto|none)$/i.test(s))
  return color?color+(/\s*!important\s*$/i.test(value)?'!important':''):''
}

// A deliberately small CSS value grammar. No escapes, variables, resource
// references, positioning or custom properties, even in the offline edition.
export function bodyStyle(input:string){
  const result:string[]=[]
  for(const part of input.split(';')){
    const colon=part.indexOf(':')
    if(colon<1)continue
    let name=part.slice(0,colon).trim().toLowerCase()
    let value=part.slice(colon+1).trim()
    if(name==='background'){
      name='background-color'
      value=backgroundColor(value)
    }
    if(!properties.has(name)||!value||value.length>300)continue
    const simple=value.replace(/\b(?:rgba?|hsla?)\([\d\s,.%/+-]+\)/gi,'')
    if(!/^[\p{L}\d\s.,%#!'"-]*$/u.test(simple))continue
    result.push(name+':'+value)
  }
  return result.join(';')
}

export function bodyLink(input:string){
  const url=input.trim()
  const email=url.match(/^mailto:([^?]+)/i)?.[1]
  if(email&&email.length<=254&&isAddress(email))return 'mailto:'+email.trim()
  return mailWebUrl(url)
}

const pictureType=/^image\/(?:png|jpeg|gif|webp)$/i
export const imageData=(url:string)=>/^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/]+={0,2}$/i.test(url)
function contentId(input:string){
  return input.trim().replace(/^<|>$/g,'')
}
function encode(bytes:Uint8Array){
  let value=''
  for(let i=0;i<bytes.length;i+=8192)value+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return btoa(value)
}
function pictures(mail:Pick<Email,'attachments'>){
  const images:string[]=[]
  const found=new Map<string,string>()
  // The encoded budget is shared by desktop and mobile variants.
  let remaining=2*1024*1024,pixels=48_000_000
  function image(input:string){
    if(found.has(input))return found.get(input)
    if(!input)return
    if(!/^(?:cid|data):/i.test(input)){
      const remote=mailWebUrl(input.startsWith('//')?'https:'+input:input)
      if(remote?.startsWith('https://')&&!new URL(remote).port)return remote
      return
    }
    if(images.length>=32||!pixels||!remaining)return
    let url:string,area:number
    if(/^cid:/i.test(input)){
      let cid
      try{cid=contentId(decodeURIComponent(input.slice(4)))}catch{return}
      const file=cid&&mail.attachments.find(a=>a.contentId&&contentId(a.contentId)===cid)
      if(!file||!pictureType.test(file.mimeType)||typeof file.content==='string'||file.content.byteLength>remaining)return
      const bytes=file.content instanceof Uint8Array?file.content:new Uint8Array(file.content)
      area=rasterPixels(file.mimeType,bytes)
      if(!area||area>pixels)return
      url='data:'+file.mimeType+';base64,'+encode(bytes)
    }else{
      url=input.replace(/\s/g,'')
      if(url.length>remaining||!imageData(url))return
      try{
        const bytes=Uint8Array.from(atob(url.slice(url.indexOf(',')+1)),s=>s.charCodeAt(0))
        area=rasterPixels(url.slice(5,url.indexOf(';')).toLowerCase(),bytes)
      }catch{return}
    }
    if(!area||area>pixels||url.length>remaining)return
    pixels-=area
    remaining-=url.length
    const ref='#'+images.length
    images.push(url)
    found.set(input,ref)
    return ref
  }
  return {images,image}
}
/** roomy lifts the limits on request. heavy comes back true when they were the reason for no layout. */
export type Reading={roomy?:boolean,heavy?:boolean}
const pixel=/^(?:0|1)(?:\.0+)?(?:px)?$/i
export function extractBody(mail:Pick<Email,'html'|'attachments'>,how:Reading={}):MailBody|undefined{
  const html=mail.html,most=how.roomy?{size:6*1024*1024,tags:60_000}:{size:1024*1024,tags:12_000}
  if(!html)return
  if(html.length>most.size){how.heavy=true;return}
  const responsive=/@media\b/i.test(html)
  const {image,images}=pictures(mail)
  const root:BodyPart[]=[]
  const stack=[root]
  const documentAttrs:Pick<MailBody,'lang'|'dir'>={}
  let skip=0,head=false,style=false,css='',visible=false,count=0
  const reader=new Parser({
    onopentag(tag,attrs){
      if(++count>most.tags||stack.length>80)throw new RangeError('Mail layout limit')
      if(skip||ignore.has(tag)||'hidden' in attrs){skip++;return}
      if(tag==='html'){
        if(/^[a-z][a-z\d-]{0,62}$/i.test(attrs.lang||''))documentAttrs.lang=attrs.lang
        if(/^(auto|ltr|rtl)$/i.test(attrs.dir||''))documentAttrs.dir=attrs.dir
      }
      if(tag==='head')head=true
      if(tag==='body')head=false
      if(tag==='style'){style=true;return}
      if(head||!tags.has(tag))return
      const props:Record<string,string>={}
      for(const [key,value] of Object.entries(attrs)){
        if(attributes.has(key)&&value.length<=512)props[key]=value
      }
      if(attrs.style){
        props.style=bodyStyle(attrs.style)
        // Some templates hide one variant inline and reveal it only with
        // a media rule. Keep those nodes, never hidden tracking images.
        const variant=responsive&&(props.class||props.id)&&
          (tag!=='img'||/^(?:cid|data):/i.test(attrs.src?.trim())||attrs.alt?.trim()||props['aria-label'])
        if(!variant&&/(?:^|;)(?:display:none|visibility:hidden)\s*(?:!important)?\s*(?:;|$)/i.test(props.style)){skip++;return}
      }
      if(tag==='blockquote'&&attrs.type==='cite')props.cite='1'
      if(tag==='a'&&attrs.href){
        const link=bodyLink(attrs.href)
        if(link)props.href=link
      }
      if(tag==='img'){
        if(pixel.test(attrs.width?.trim())||pixel.test(attrs.height?.trim())||
          /(?:^|;)\s*(?:width|height)\s*:\s*[01](?:\.0+)?(?:px)?\s*(?:!important)?\s*(?:;|$)/i.test(props.style)){skip++;return}
        const src=image(attrs.src?.trim()||'')
        if(src)props.src=src
        if(attrs.alt)props.alt=attrs.alt.slice(0,512)
        if(!src&&!props.alt&&!props.title&&!props['aria-label']){skip++;return}
        visible=true
      }
      const children:BodyPart[]=[]
      stack.at(-1)!.push([tag,props,children])
      stack.push(children)
    },
    ontext(value){
      if(skip)return
      if(style){
        if(css.length+value.length<32768)css+=value+'\n'
        return
      }
      if(head)return
      if(value.trim())visible=true
      const parts=stack.at(-1)!
      if(typeof parts.at(-1)==='string')parts[parts.length-1]+=value
      else parts.push(value)
    },
    onclosetag(tag){
      if(skip){skip--;return}
      if(tag==='head')head=false
      if(tag==='style')style=false
      if(!head&&tags.has(tag)&&stack.length>1)stack.pop()
    },
  })
  try{reader.end(html)}catch{how.heavy=true;return}
  if(!visible)return
  return {version:2,...documentAttrs,tree:JSON.stringify(root),css:css||undefined,images:images.length?images:undefined}
}
