import {sanitize} from 'lettersanitizer'
import {bodyAttribute,bodyLink,bodyTag,imageData,mailCss,needsResponsiveRefresh,type BodyPart,type MailBody} from './mailBody.ts'
import {tr} from './i18n.ts'

// Mail CSS lives entirely in a shadow root. The host clips the layout and
// provides the available reading width, independent of the app window.
const defaults=String.raw`
  :host{display:block;contain:content;container-type:inline-size;overflow:auto;white-space:normal;
    overflow-wrap:anywhere;font:400 15px/1.65 Arial,"Microsoft YaHei UI",sans-serif}
  a[href]{color:#1967d2;cursor:pointer}
  a[href]:focus-visible,summary:focus-visible{outline:2px solid #4285f4;outline-offset:2px}
  pre{white-space:pre-wrap;overflow-wrap:anywhere}
  blockquote{border-inline-start:2px solid #bdc1c6;padding-inline-start:12px;margin:12px 0}
  :where(div,table,center,p,pre,img,a,h1,h2,h3,h4,h5,h6,[data-alt]){max-width:100%;min-width:0!important;box-sizing:border-box}
  :where(a,h1,h2,h3,h4,h5,h6,td,th,pre,p){overflow-wrap:anywhere!important}
  :where([data-fit]){width:min(100%,var(--mail-width))}
  :where(td,th){min-width:0!important}
  img{height:auto!important}
  :where([data-alt]){font:13px/1.6 Arial,sans-serif;color:inherit;overflow-wrap:anywhere}
  [data-alt]{height:auto!important;min-height:0!important}
  [data-alt]:empty{width:0!important;height:0!important;margin:0!important;padding:0!important;border:0!important;line-height:0!important}
  td:has(> [data-duplicate]:only-child){width:0!important;padding-inline:0!important}
  @container (min-width:240px){
    [data-compact],[data-compact] :is(span,bdi,b,strong){white-space:nowrap!important}
  }
  :where([data-root])>:first-child{margin-block-start:0}
  :where([data-root])>:last-child{margin-block-end:0}
  details>summary{list-style:none;cursor:pointer;display:block;width:fit-content;padding:0 7px;
    font:700 12px/16px Arial;letter-spacing:1px;border-radius:5px;background:#e8eaed;color:#5f6368;margin-block:12px}
  details>summary:hover{color:#202124;background:#dadce0}
`

// A fixed child table otherwise sets its parent's intrinsic minimum width.
// Keep the sender's pixel cap on wide screens and allow narrower parents.
function fitWidth(style:CSSStyleDeclaration){
  if(style.whiteSpace==='nowrap')style.setProperty('white-space','normal',style.getPropertyPriority('white-space'))
  for(const key of ['width','max-width','min-width']){
    const width=style.getPropertyValue(key)
    if(/^\d+(?:\.\d+)?px$/.test(width)){
      style.setProperty(key,'min(100%, '+width+')',style.getPropertyPriority(key))
    }
  }
}

// Email media queries need to follow the reading pane, even when the
// application window is much wider. Keep width ranges and simple selectors.
function rules(list:CSSRuleList,media=true){
  let result=''
  for(const rule of list){
    if(media&&rule instanceof CSSMediaRule){
      const condition=rule.conditionText.replace(/^(?:only )?(?:screen|all) and /i,'').replaceAll('device-width','width')
      const widths=condition.split(' and ')
      if(widths.length<=2&&widths.every(s=>/^\((?:(?:min|max)-)?width:\s*\d{1,4}px\)$/i.test(s))){
        result+='@media '+condition+'{'+rules(rule.cssRules,false)+'}'
      }
    }
    if(!(rule instanceof CSSStyleRule))continue
    // Permit simple element, class and id selectors only. No :host, ::part,
    // attribute probes, generated content, imports or other at-rules.
    const selector=rule.selectorText
    if(selector.length>512||!/^[-\w\s,.#*>+~]+$/.test(selector))continue
    fitWidth(rule.style)
    const scoped=selector.replace(/(^|[\s,>+~])body(?![\w-])/gi,'$1.tudo-body')
      .replace(/(^|[\s,>+~])img(?![\w-])/gi,'$1:is(img,:where([data-alt]))')
    result+=scoped+'{'+rule.style.cssText+'}'
  }
  return result
}
// The sanitizer accepts HTML. Serialize the cache through an inert template
// so text stays text and even its DOMParser only ever sees local image IDs.
const blocks=new Set(['body','section','article','aside','header','footer','main','figure','figcaption'])
function messageContent(body:MailBody){
  const template=document.createElement('template')
  const doc=template.content.ownerDocument
  const sources:string[]=[]
  const metadata:Record<string,string>[]=[]
  if(body.css){
    // Detached constructed sheets ignore @import. Pass only the supported
    // rules to lettersanitizer together with the inline declarations.
    const parsed=new CSSStyleSheet()
    parsed.replaceSync(body.css)
    const style=doc.createElement('style')
    // A legacy record may only have the default version. Don't let a
    // breakpoint hide it while offline or waiting for the complete copy.
    style.textContent=rules(parsed.cssRules,!needsResponsiveRefresh(body)).replaceAll('<','\\3c ')
    template.content.append(style)
  }
  function append(parent:HTMLElement|DocumentFragment,parts:BodyPart[]){
    for(const part of parts){
      if(typeof part==='string'){parent.append(part);continue}
      const [tag,props,children]=part
      if(!bodyTag(tag))continue
      const el=doc.createElement(blocks.has(tag)?'div':tag)
      for(const [name,value] of Object.entries(props)){
        if(bodyAttribute(name))el.setAttribute(name,value)
      }
      // The sanitizer drops language and accessible labels on some tags.
      // Carry a temporary index so table normalization cannot reorder them.
      if(props.id||props.lang||props.dir||props.title||props['aria-label']){
        el.id=String(metadata.push(props)-1)
      }
      if(tag==='body')el.classList.add('tudo-body')
      if(tag==='blockquote'&&props.cite)el.classList.add('gmail_quote')
      if(props.bgcolor)el.style.backgroundColor=props.bgcolor
      if(props.style){
        el.style.cssText+=';'+props.style
        fitWidth(el.style)
      }
      if(tag==='a'&&props.href)el.setAttribute('href',props.href)
      if(tag==='img'){
        el.setAttribute('alt',props.alt||'')
        el.setAttribute('src','cid:'+sources.length)
        sources.push(props.src||'')
      }
      parent.append(el)
      append(el,children)
    }
  }
  append(template.content,JSON.parse(body.tree))
  // The shadow root already scopes IDs and classes. Preserve them so the
  // sender's stylesheet and Gmail's quoted-text marker still match.
  template.innerHTML=sanitize(template.innerHTML,undefined,{
    noWrapper:true,allowedCssProperties:mailCss,allowedSchemas:['cid'],
    rewriteExternalLinks:href=>bodyLink(href)||'',
  })
  for(const el of template.content.querySelectorAll('[id]')){
    const props=metadata[Number(el.id)]
    el.removeAttribute('id')
    for(const key of ['id','lang','dir','title','aria-label']){
      if(props?.[key])el.setAttribute(key,props[key])
    }
  }
  const style=template.content.querySelector('style')
  const sheet=new CSSStyleSheet()
  sheet.replaceSync(defaults+(style?.textContent||'').replace(/^@media\b/gm,'@container'))
  style?.remove()
  return {content:template.content,sources,sheet}
}

export type Pictures=Map<string,Array<(source:string)=>void>>

// Let the description wrap first. Don't impose a minimum on decorative
// layout tables, wide spreadsheets or long content supplied by a sender.
function keepShortColumns(content:DocumentFragment){
  for(const table of content.querySelectorAll('table')){
    const headers=table.rows[0]?.cells
    if(!headers||headers.length<2||headers.length>4||!headers[0].matches('th'))continue
    for(const row of Array.from(table.rows).slice(1)){
      if(row.cells.length!==headers.length)continue
      for(let i=Math.max(1,headers.length-2);i<headers.length;i++){
        const cell=row.cells[i],header=headers[i]
        if(header.tagName!=='TH'||header.colSpan>1||cell.colSpan>1||cell.querySelector('table,img,br'))continue
        const value=cell.textContent.trim()
        if(value.length>12||!/\p{Nd}/u.test(value)||/\p{L}{4}/u.test(value))continue
        cell.dataset.compact=''
        if(header.textContent.trim().length<=5)header.dataset.compact=''
      }
    }
  }
}

function imagePlaceholder(img:HTMLImageElement){
  const label=document.createElement('span')
  label.dataset.alt=''
  for(const key of ['id','class','style','lang','dir']){
    const value=img.getAttribute(key)
    if(value)label.setAttribute(key,value)
  }
  const link=img.closest<HTMLAnchorElement>('a[href]')
  const only=link&&!link.textContent?.trim()
  const text=img.alt.trim()||img.ariaLabel||img.title||(only&&(link.ariaLabel||link.title))||''
  const host=only?link.hostname||tr('Image'):''
  // A thumbnail can repeat the adjacent product title verbatim. Keep
  // its load target, and reclaim the space until the real image arrives.
  const cell=img.parentElement
  if(text&&cell?.tagName==='TD'&&!cell.textContent.trim()&&cell.childElementCount===1){
    const title=text.replace(/\s+/g,' ')
    const adjacent=[cell.nextElementSibling,cell.previousElementSibling]
    if(adjacent.some(other=>other?.textContent.trim().replace(/\s+/g,' ')===title)){
      label.dataset.duplicate=''
      return label
    }
  }
  label.textContent=/^(?:https?:)?\/\//i.test(text)||/^\S{80,}$/.test(text)?host:text||host
  return label
}

export function renderLayout(host:HTMLElement,body:MailBody,open:(event:MouseEvent,url:string)=>void){
  const root=host.shadowRoot||host.attachShadow({mode:'open'})
  const frame=document.createElement('div')
  frame.dataset.root=''
  frame.dir=body.dir||'auto'
  if(body.lang)frame.lang=body.lang
  const {content,sources,sheet}=messageContent(body)
  keepShortColumns(content)
  for(const el of content.querySelectorAll<HTMLElement>('table[width],img[width]')){
    const width=el.getAttribute('width')?.trim().match(/^(\d{1,5})(?:px)?$/i)
    if(!width)continue
    el.dataset.fit=''
    el.style.setProperty('--mail-width',width[1]+'px')
  }
  const remotes:{source:string,el:HTMLImageElement,label:HTMLElement}[]=[]
  for(const el of content.querySelectorAll('img')){
    const source=sources[Number(el.getAttribute('src')?.slice(4))]||''
    el.removeAttribute('src')
    const label=imagePlaceholder(el)
    el.decoding='async'
    el.referrerPolicy='no-referrer'
    el.onerror=()=>el.replaceWith(label)
    const data=source.startsWith('#')&&body.images?.[Number(source.slice(1))]
    if(data&&imageData(data)){el.src=data;continue}
    if(/^https:\/\//i.test(source))remotes.push({source,el,label})
    el.replaceWith(label)
  }
  for(const el of content.querySelectorAll('a')){
    const url=el.getAttribute('href')
    if(!url){el.removeAttribute('href');continue}
    el.referrerPolicy='no-referrer'
    el.title=url.length>96?el.hostname:url
    el.addEventListener('click',event=>open(event,url))
    el.addEventListener('auxclick',event=>{if(event.button===1)open(event,url)})
  }
  const walker=document.createTreeWalker(content,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT)
  let first:Node|null
  while((first=walker.nextNode())&&!(first instanceof HTMLImageElement)&&!first.nodeValue?.trim()){}
  for(const quote of content.querySelectorAll('.gmail_quote')){
    if(!first||quote.contains(first)||quote.closest('details'))continue
    const details=document.createElement('details')
    const summary=document.createElement('summary')
    summary.textContent='•••'
    summary.title=tr('Quoted text')
    summary.setAttribute('aria-label',summary.title)
    quote.replaceWith(details)
    details.append(summary,quote)
  }
  frame.append(content)
  root.adoptedStyleSheets=[sheet]
  root.replaceChildren(frame)
  // The sender's class rules apply only after attachment. Keep hidden
  // variants and invisible images out of the user-initiated download batch.
  function visible(){
    const pictures:Pictures=new Map()
    for(const {source,el,label} of remotes){
      if(!label.isConnected||label.closest('details:not([open])'))continue
      if(label.checkVisibility&&!label.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
      const group=pictures.get(source)||[]
      group.push(value=>{
        if(!imageData(value))return
        el.src=value
        label.replaceWith(el)
      })
      pictures.set(source,group)
    }
    return pictures
  }
  return Object.assign(visible(),{visible})
}
