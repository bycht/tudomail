import {tr} from './i18n.ts'
import {makeDraft,type Draft,type Letter} from './model.ts'
import {inbox,useData} from './store.ts'
import {look,openPen,view} from './view.ts'
import {now} from './clock.ts'
import {dateOf} from './when.ts'

// Starting a message. The panel itself is panels/Pen.tsx.
const signed=(text:string)=>{
  const {signature}=useData.getState()
  return signature?text+(text?'\n\n':'\n\n')+signature:text
}
export function newPen(patch:Partial<Draft>={}){
  const {pen}=look()
  // The key for a new message brings back the one that is already open.
  if(pen&&!Object.keys(patch).length)return
  openPen({...makeDraft(),time:now(),text:signed(''),...patch})
}
export function replyTo(l:Letter,text?:string){
  const parent=inbox().letters.find(x=>x.id===l.id)||l
  const saved=inbox().drafts.find(d=>d.parent===parent.id)
  openPen(saved&&!text?saved:{...(saved||makeDraft(parent)),time:now(),text:signed(text||'')})
}
export function forward(l:Letter){
  const parent=inbox().letters.find(x=>x.id===l.id)||l
  const head=[tr('From: {0}',parent.from+' <'+parent.address+'>'),tr('Date: {0}',dateOf(parent.time,now())),tr('Subject: {0}',parent.subject)].join('\n')
  openPen({...makeDraft(),time:now(),subject:/^(?:fwd?|转发|転送)\s*[:：]/i.test(parent.subject)?parent.subject:'Fwd: '+parent.subject,
    text:signed('')+'\n\n----------\n'+head+'\n\n'+parent.text})
}
export const writeTo=(address:string)=>{view({find:undefined});newPen({to:address})}
