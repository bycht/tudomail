import {tr} from './i18n.ts'
import type {Draft} from './model.ts'
import {now} from './clock.ts'
import {inbox,pref,useData} from './store.ts'
import {exitFor} from './outgoing.ts'
import {queueDelivery} from './delivery.ts'
import {toast} from './toast.ts'
import {inText,moment} from './when.ts'
import {spacedEnd} from './cards/words.ts'

// Messages with a time. They only leave while the app is open. One that was missed while
// the computer was off is never sent by surprise, the reader decides.
const late=10*60_000
export const missedSends=(drafts:Draft[],t:number)=>drafts.filter(d=>d.sendAt&&d.sendAt<t-late)
export async function sendNow(draft:Draft,at?:number){
  const box=useData.getState().box
  if(at!==undefined){
    pref(s=>({[box]:{...s[box],drafts:s[box].drafts.map(d=>d.id===draft.id?{...d,sendAt:at,failed:undefined}:d)}}))
    toast(tr('Goes to{0}, {1}',spacedEnd(draft.to.split('@')[0]),inText(moment(at,now()))),{icon:'PaperAirplane'})
    return
  }
  const parent=draft.parent?inbox().letters.find(l=>l.id===draft.parent):undefined,exit=exitFor(draft,parent)
  if(exit.way==='stuck'||exit.way==='app')return
  const mail=exit.way==='mail'?exit:undefined
  const {sendAt:_,authored,...rest}=draft
  const result=await queueDelivery(authored?{...rest,text:authored.wire}:rest,parent,()=>{},mail?.sender,mail?.owner,authored?{text:draft.text,language:authored.language}:undefined)
  if(result==='sent')toast(tr('Sent to{0}',spacedEnd(draft.to.split('@')[0])),{icon:'PaperAirplane'})
}
/** Called on every tick of the clock. */
const started=new Set<string>()
export function sendDue(){
  const t=now()
  for(const d of inbox().drafts)if(d.sendAt&&d.sendAt<=t&&d.sendAt>=t-late&&!started.has(d.id+d.sendAt)){
    started.add(d.id+d.sendAt)
    void sendNow(d)
  }
}
