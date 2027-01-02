import {latestText} from './brief.ts'
import {safeUrl} from './model.ts'
import type {Letter} from './model.ts'

// The model names each operation. The app owns the effects and their UI.
export const operations=['remind','track','save','organize','calendar','open','draft'] as const
export type Operation=typeof operations[number]
export type MailAction={type:Operation,label:string,text?:string,at?:string,end?:string,link?:number}
export type ReminderMode='remind'|'track'
export type SavedSheet={label:string,text:string,kind:'save'|'organize'}

// These slots follow the order in the current message, before quoted history.
// A response can point to an existing slot. It never supplies a destination.
export const linkPattern=/(?:https?:\/\/|www\.|mailto:)\S+/gi
export function mailWebUrl(raw:unknown){
  if(typeof raw!=='string'||/[\x00-\x20\x7f]/.test(raw)||raw.length>4096)return
  if(!/^http:\/\//i.test(raw))return safeUrl(raw)
  try{
    const url=new URL(raw)
    if(url.protocol==='http:'&&!url.username&&!url.password)return url.href
  }catch{return}
}
export function originalLink(l:Pick<Letter,'text'>,slot?:number){
  if(!Number.isSafeInteger(slot)||!slot||slot<1)return
  const slots=new RegExp(linkPattern.source+'|\\[link\\]','gi')
  const value=latestText(l.text).match(slots)?.[slot-1]?.replace(/[.,;)>。！，、；）]+$/u,'')
  return value&&mailWebUrl(/^www\./i.test(value)?'https://'+value:value)
}
export function textValue(value:unknown,lines=false){
  if(typeof value!=='string')return ''
  const text=value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()
  return lines?text.replace(/\r\n?/g,'\n'):text.replace(/\s+/g,' ')
}
// The front of the card refers to the original tool position. If one tool
// is unusable, never let a different action silently take its place.
export function selectActions(value:unknown,slots:number,selected?:unknown){
  const tools:MailAction[]=[]
  let primary=0
  if(!Array.isArray(value))return {tools,primary}
  for(const [index,item] of value.entries()){
    if(!item||!operations.includes(item.type))continue
    const {type,link}=item
    const label=textValue(item.label)
    if(!label)continue
    const step:MailAction={type,label}
    if(type==='open'){
      if(!Number.isSafeInteger(link)||link<1||link>slots)continue
      step.link=link
    }
    const text=textValue(item.text,true)
    if(text)step.text=text
    if(type==='draft'&&!text)continue
    const at=textValue(item.at),end=textValue(item.end)
    if(at)step.at=at
    if(end)step.end=end
    tools.push(step)
    if(selected===index+1)primary=tools.length
  }
  return {tools,primary}
}

export function numberedLinks(text:string){
  let i=0
  return text.replace(/\[link\]/g,()=>'[link '+(++i)+']')
}
