import {inbox,pref,useData} from './store.ts'
import {look,settled,view} from './view.ts'
import {seen} from './banner.ts'
import {useMail} from './sync.ts'

// What the last session left behind: an unsent message after a crash, and how long ago it was.
const key='tako:session'
type Session={open?:boolean,at?:number,draft?:string}
const read=():Session=>{try{return JSON.parse(localStorage.getItem(key)||'{}')}catch{return {}}}
const write=(s:Session)=>{try{localStorage.setItem(key,JSON.stringify(s))}catch{/* private mode */}}
export function wakeUp(){
  const last=read()
  if(last.at&&useData.getState().box==='local')seen.away=Math.floor((Date.now()-last.at)/86400_000)
  const draft=last.open&&last.draft&&inbox().drafts.find(d=>d.id===last.draft)
  if(draft&&(draft.text.trim()||draft.subject))view({notes:[...look().notes,'back:'+draft.id]})
  const note=()=>write({open:true,at:Date.now(),draft:look().pen?.draft.id})
  note()
  setInterval(note,30_000)
  addEventListener('pagehide',()=>write({at:Date.now()}))
  // Closing waits for mail that is already on its way.
  window.breeze?.onClose?.(()=>{if(useMail.getState().outbox.length)view({halt:true});else window.breeze?.leave?.()})
  useMail.subscribe((next,prev)=>{
    if(next.accounts===prev.accounts)return
    if(next.accounts.length&&!useData.getState().welcomed)pref({welcomed:true})
    // The last mailbox was taken off: start over, unless old mail is still here.
    if(!next.accounts.length&&prev.accounts.length)setTimeout(()=>{if(nothingYet()&&useData.getState().box==='local')view({...settled,welcome:true})})
  })
}
/** No mailbox and no mail of the reader's own. */
export const nothingYet=()=>!useMail.getState().accounts.length&&!useData.getState().local.letters.length
