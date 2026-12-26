import type {Letter} from './model.ts'
import {senderIdentity} from './senders.ts'
import {relayId} from './senderDomain.ts'

// The candidates never leave this mailbox. Only short, redacted extracts
// are numbered for the model. Contact-book edits do not change task identity.
function recipient(l:Letter){
  return (l.remote?.recipients?.join(',')||l.to||l.unsubscribe?.recipient||'').toLowerCase().trim()
}
const actors=new WeakMap<Letter,string>()
function actor(l:Letter){
  const cached=actors.get(l)
  if(cached)return cached
  const address=l.address.trim().toLowerCase()
  const key=relayId(address,l.from)||senderIdentity(address,l.from).organization?.key||address
  actors.set(l,key)
  return key
}
const incoming=(l:Letter)=>l.folder!=='sent'&&l.previous!=='sent'&&l.kind!=='otp'&&!l.code&&!l.history
const subscription=(l:Letter)=>l.kind==='newsletter'||l.inBriefing===true
const subject=(l:Letter)=>l.subject.trim().toLowerCase().replace(/^(?:(?:re|回复|答复|返信)\s*[:：]\s*)+/,'')
export function relatedLetters(l:Letter,letters:Letter[],since=0){
  if(!l.address||!incoming(l))return []
  const party=actor(l),to=recipient(l),title=subject(l)
  const candidates:{item:Letter,rank:number}[]=[]
  for(const item of letters){
    if(item.id===l.id||item.time>=l.time||!incoming(item)||item.folder==='trash'||
      item.accountId!==l.accountId||!item.address||since&&(item.arrived||0)<since)continue
    if(to!==recipient(item)||item.listId!==l.listId&&!!(item.listId||l.listId))continue
    if(actor(item)!==party)continue
    const thread=!!item.messageId&&l.replyTargets?.includes(item.messageId)
    const same=subject(item)===title
    if(!thread&&!same&&!subscription(l)&&(item.kind==='read'&&!!item.reviewed||item.result))continue
    candidates.push({item,rank:thread?2:same?1:0})
  }
  return candidates.sort((a,b)=>b.rank-a.rank||b.item.time-a.item.time).map(c=>c.item)
}
