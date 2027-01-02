import {tr} from './i18n.ts'
import {complete,moveLetter,type Inbox,type Letter} from './model.ts'

// A reply that went out from a phone or a webmail finishes the letter here as well. Only mail
// that came in while the app was connected counts, so old mail does not start to move.
export function settleElsewhere(inbox:Inbox,sent:Letter[]):Inbox{
  const replies=new Map<string,Letter>()
  for(const s of sent){
    const parent=s.threadRefs?.at(-1)
    if(parent&&(replies.get(parent)?.time??Infinity)>s.time)replies.set(parent,s)
  }
  if(!replies.size)return inbox
  let n=0
  const letters=inbox.letters.map(l=>{
    const reply=l.folder==='inbox'&&!l.result&&!l.history&&l.messageId?replies.get(l.messageId):undefined
    if(!reply||reply.time<l.time||l.accountId!==reply.accountId&&!l.copies?.some(c=>c.accountId===reply.accountId))return l
    const line=reply.text.split('\n').map(x=>x.trim()).filter(Boolean),said=(line.find((x,i)=>!(i===0&&line.length>1&&x.length<16&&/[,，:：、]$/.test(x)))||'').slice(0,40)
    n++
    return {...moveLetter(l,'archive'),...complete('Replied',reply.time,said?reply.handheld?tr('answered on your phone: {0}',said):tr('answered elsewhere: {0}',said):tr('answered elsewhere')),pinned:undefined,remindAt:undefined}
  })
  return n?{...inbox,letters}:inbox
}
