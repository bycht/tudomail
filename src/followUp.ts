import type { Draft, Letter } from './model.ts'
import { addressList } from './recipients.ts'
import {reconcileInbox} from './inboxReminder.ts'

export const intervals=[1,3,7] as const
export type FollowDays=typeof intervals[number]
/** closed means the reader stopped waiting. */
export type FollowUp={due:number, notified?:boolean, replyId?:string, closed?:boolean}

// Start the timer from provider acceptance, in local calendar days. A saved
// draft may sit for days and never starts a timer on its own.
export function scheduleFollowUp(draft:Draft,sentAt:number):FollowUp|undefined {
  if(!draft.followDays||!intervals.includes(draft.followDays))return
  const date=new Date(sentAt)
  return {due:date.setDate(date.getDate()+draft.followDays)}
}

export function waiting(l:Letter):l is Letter & {followUp:FollowUp} {
  return l.folder==='sent'&&!!l.followUp&&!l.followUp.replyId&&!l.followUp.closed
}

// Keep only message identifiers. Never look for IDs in quoted text, and
// ignore delivery reports, vacation responders and bulk/list traffic.
export function replyTargets(headers:{key:string,value:string}[]) {
  const refs:string[]=[]
  for(const {key,value} of headers){
    if((key==='auto-submitted'&&!/^no(?:\s*;|\s*$)/i.test(value.trim()))||
      key==='x-autoreply'||key==='x-autorespond'||key==='list-id'||
      (key==='precedence'&&/^(?:bulk|junk|list)\b/i.test(value.trim()))||
      (key==='content-type'&&/^multipart\/report\b/i.test(value.trim())))return
    if(key==='in-reply-to'||key==='references'){
      const ids=value.match(/<[^<>\s\x00-\x1f\x7f]{1,250}>/g)
      if(ids)refs.push(...ids.slice(-32))
    }
  }
  if(refs.length)return [...new Set(refs)].slice(-64)
}

// The same email can arrive in multiple inboxes. A reply must belong to the
// sending mailbox and come from an actual accepted recipient in this thread.
// Reconcile after delivery as well as sync to handle a fast reply racing SMTP.
export function reconcileFollowUps(input:Letter[]):Letter[]{
  const letters=reconcileInbox(input)
  const watched=new Map<string,Letter[]>()
  for(const sent of letters){
    if(!waiting(sent)||!sent.messageId||!sent.accountId)continue
    const list=watched.get(sent.messageId)??[]
    list.push(sent)
    watched.set(sent.messageId,list)
  }
  if(!watched.size)return letters
  const answers=new Map<string,string>()
  for(const reply of letters){
    if(!reply.remote||!reply.replyTargets?.length||!reply.address)continue
    const from=reply.address.trim().toLowerCase()
    for(const target of reply.replyTargets){
      for(const sent of watched.get(target)||[]){
        const owner=sent.mailboxId||sent.accountId
        if(answers.has(sent.id)||from===sent.address.toLowerCase()||
          (owner!==reply.accountId&&!reply.copies?.some(c=>c.accountId===owner)))continue
        if([sent.to,sent.cc,sent.bcc].some(raw=>addressList(raw).some(a=>a.toLowerCase()===from))){
          answers.set(sent.id,reply.id)
        }
      }
    }
  }
  if(!answers.size)return letters
  return letters.map(l=>answers.has(l.id)?{...l,followUp:{...l.followUp!,replyId:answers.get(l.id)}}:l)
}
