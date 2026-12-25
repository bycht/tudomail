import type {Letter} from './model.ts'
import type {ReminderMode} from './mailActions.ts'

export interface ReminderItem {
  mode:ReminderMode
  due:number
  started:number
  slot?:number
  label?:string
  notified?:boolean
  replyId?:string
}
export interface InboxReminder extends ReminderItem {
  promoted?:'read'|'newsletter'
  more?:ReminderItem[]
}

// Each proposed button owns its own reminder. Today still shows one task per
// email, with the first due time, or the actual reply if it arrived earlier.
export function reminders(l:Letter):ReminderItem[]{
  if(!l.watch)return []
  const {more=[],promoted,...first}=l.watch
  return [first,...more]
}
function withReminders(l:Letter,items:ReminderItem[]):Letter{
  const promoted=l.watch?.promoted||(l.kind==='read'||l.kind==='newsletter'?l.kind:undefined)
  if(!items.length)return {...l,later:undefined,watch:undefined,...(promoted?{kind:promoted,action:undefined,plan:undefined}:{})}
  const [first,...more]=items.sort((a,b)=>Number(!!b.replyId)-Number(!!a.replyId)||a.due-b.due)
  const title=first.label||l.action||l.subject
  return {...l,later:first.replyId?undefined:first.due,watch:{...first,promoted,...(more.length?{more}:{})},
    ...(promoted?{kind:'action' as const,inBriefing:l.inBriefing||promoted==='newsletter',action:title,
      plan:{action:'complete' as const,title,draft:'',detail:'',blocks:[]}}:{})}
}
export function scheduleInbox(l:Letter,when:number,mode?:ReminderMode,label?:string,now=Date.now(),slot?:number):Letter{
  if(!Number.isFinite(when)||when<=now||l.folder!=='inbox'||l.result)return l
  const use=mode||l.watch?.mode
  if(!use)return {...l,later:when}
  const key=slot??l.watch?.slot
  const items=reminders(l)
  const previous=items.find(w=>w.slot===key)
  return withReminders(l,[...items.filter(w=>w!==previous),
    {mode:use,due:when,started:now,slot:key,label:label||previous?.label}])
}
export function cancelInbox(l:Letter,slot?:number):Letter{
  return l.watch?withReminders(l,slot===undefined?[]:reminders(l).filter(w=>w.slot!==slot)):l
}
export function dueInbox(l:Letter,now:number,when?:number){
  return l.folder==='inbox'&&!l.result&&!!l.watch&&reminders(l).some(w=>!w.replyId&&w.due<=now&&(when===undefined||when===w.due))
}
export function pendingInboxNotice(l:Letter,now:number){
  if(!l.watch||l.folder!=='inbox'||l.result)return
  return reminders(l).find(w=>!w.replyId&&!w.notified&&w.due<=now)?.due
}
export function markInboxNotified(l:Letter,now:number){
  return withReminders(l,reminders(l).map(w=>w.replyId||w.due>now?w:{...w,notified:true}))
}

// A watch is a local check-in. An actual inbound message referencing this
// thread can surface it sooner. Never infer progress from matching subjects.
export function reconcileInbox(letters:Letter[]){
  const watches=new Map<string,Letter[]>()
  for(const l of letters){
    if(!l.watch||!reminders(l).some(w=>w.mode==='track'&&!w.replyId)||l.result||l.folder!=='inbox'||!l.messageId||!l.accountId)continue
    const group=watches.get(l.messageId)||[]
    group.push(l)
    watches.set(l.messageId,group)
  }
  if(!watches.size)return letters
  const replies=new Map<string,Letter>()
  for(const next of letters){
    if(!next.remote||!next.replyTargets?.length||next.history||next.folder==='sent'||next.folder==='trash')continue
    for(const ref of next.replyTargets){
      for(const l of watches.get(ref)||[]){
        if(l.id===next.id||(next.arrived??next.time)<(replies.get(l.id)?.arrived??replies.get(l.id)?.time??0))continue
        const owner=l.mailboxId||l.accountId
        if(next.accountId!==owner&&!next.copies?.some(copy=>copy.accountId===owner))continue
        const from=next.address.toLowerCase()
        if(from&&[l.address,l.replyTo].some(address=>address?.toLowerCase()===from))replies.set(l.id,next)
      }
    }
  }
  if(!replies.size)return letters
  return letters.map(l=>{
    const reply=replies.get(l.id)
    if(!reply)return l
    let changed=false
    const items=reminders(l).map(w=>{
      if(w.mode!=='track'||w.replyId||(reply.arrived??reply.time)<w.started)return w
      changed=true
      return {...w,replyId:reply.id}
    })
    return changed?withReminders(l,items):l
  })
}
