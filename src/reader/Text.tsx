import type {MouseEvent,ReactNode} from 'react'
import {tr} from '../i18n.ts'
import {plainLinkLabel,plainLinks} from '../plainLinks.ts'
import {Marked} from '../cards/Doubtful.tsx'
import {anchor} from '../menus.ts'
import {newPen} from '../pen.ts'
import {view} from '../view.ts'

/** A link shows where it goes before anything opens. */
export function peek(el:Element,url:string,text:string){
  if(url.startsWith('mailto:')){newPen({to:decodeURIComponent(url.slice(7).split('?')[0])});return}
  view({menu:undefined,popup:{kind:'link',at:anchor(el),url,text}})
}
const click=(url:string,text:string)=>(e:MouseEvent<HTMLElement>)=>{e.preventDefault();peek(e.currentTarget,url,text)}

/** Plain text with its links and highlights. Line breaks and punctuation stay as written. */
export function Line({text,marks,dead}:{text:string,marks?:string[],dead?:boolean}){
  const items:ReactNode[]=[]
  let index=0
  const say=(part:string)=>part&&<Marked key={'t'+index} text={part} marks={marks}/>
  for(const {index:start,lastIndex,url} of plainLinks(text,true)){
    const raw=text.slice(start,lastIndex),label=plainLinkLabel(raw,url).replace(/^https?:\/\/(?:www\.)?/i,'')
    items.push(say(text.slice(index,start)),dead?<span key={start} className="tk-dead" title={raw}>{label}</span>:
      url?<button key={start} type="button" className="tk-go" title={label!==raw?raw:undefined} onClick={click(url,raw)}>{label}</button>:<span key={start} title={raw}>{label}</span>)
    index=lastIndex
  }
  items.push(say(text.slice(index)))
  return <>{items}</>
}
export function Paragraphs({text,marks,dead}:{text:string,marks?:string[],dead?:boolean}){
  const parts=text.replace(/\r\n?/g,'\n').split(/\n[ \t]*\n\s*/).filter(p=>p.trim())
  return parts.length?<>{parts.map((p,i)=><p key={i}><Line text={p} marks={marks} dead={dead}/></p>)}</>:<p className="is-faint">{tr('There is no text in this email')}</p>
}
const quoteStart=/\r?\n[ \t]*(?:On [^\n]{1,200}wrote:|\d{4}年[^\n]{1,120}写道[:：]|-{2,}\s*(?:Original Message|原始邮件)\s*-{2,}|>.*\r?\n>)/i
/** The new part of a message, and the older messages it repeats below. */
export function splitQuote(text:string):[string,string]{
  const at=text.search(quoteStart)
  return at>0&&text.slice(0,at).trim()?[text.slice(0,at).trimEnd(),text.slice(at).trim().replace(/^> ?/gm,'')]:[text,'']
}
