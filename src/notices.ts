import {complete,minute,type Inbox,type Letter} from './model.ts'

export type NoticeRequest={kind:'code'|'follow'|'reminder'|'task'|'digest',id:string,label?:string,
  /** The company, when the address proves it. Only for codes. */
  name?:string
  title?:string,body?:string
  /** What the first button says. A second one puts the reminder off for half an hour. */
  act?:string}
export type NoticeEvent={type:'copied'|'review'|'failed'|'closed'|'later',id:string}
export type NoticeBridge={
  /** Whether the system keeps quiet about this app, and its page for that. */
  muted?():Promise<boolean>
  settings?():void
  show(input:NoticeRequest):void
  dismiss(id:string):void
  onEvent(callback:(event:NoticeEvent)=>void):()=>void
}

// A ten-minute ceiling applies to the desktop shortcut only. Never invent
// an issuer expiry for a message which does not state one.
export function codeDeadline(l:Letter){
  return Math.min(l.time+10*minute,l.expires??Infinity)
}
export function codeAvailable(l:Letter,now:number){
  return l.kind==='otp'&&!!l.remote&&!l.remote.limited&&!!l.accountId&&l.folder==='inbox'&&
    !l.history&&!l.result&&!l.read&&(!l.later||l.later<=now)&&l.time<=now+2*minute&&
    codeDeadline(l)>now&&typeof l.code==='string'&&/^\d{4,8}$/.test(l.code)
}

// Run after merging, so the same delivery in two mailboxes gets one alert.
// Pick the newest UID for each sender in a batch of new messages.
export function newCodes(before:Inbox,after:Inbox,now:number){
  if(before.cursors===after.cursors||before.letters===after.letters)return []
  const known=new Set(before.letters.map(l=>l.id))
  const latest=new Map<string,Letter>()
  for(const l of after.letters){
    if(known.has(l.id)||!l.arrived||!l.remote||l.kind!=='otp')continue
    const key=codeScope(l)
    if((latest.get(key)?.remote?.uid??0)<l.remote.uid)latest.set(key,l)
  }
  return [...latest.values()].filter(l=>codeAvailable(l,now))
}
export function codeScope(l:Letter){
  return JSON.stringify([l.accountId,(l.address||l.from).toLowerCase()])
}

export function markCodeCopied(local:Inbox,id:string,now:number):Inbox{
  const target=local.letters.find(l=>l.id===id)
  if(!target||target.kind!=='otp'||!target.remote||target.folder!=='inbox'||target.result)return local
  return {...local,letters:local.letters.map(l=>l===target?{...l,...complete('Copied',now)}:l)}
}
