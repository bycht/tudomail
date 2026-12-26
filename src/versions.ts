import type {Letter} from './model.ts'

export type Invitation={uid:string,instance:string,sequence:number,cancelled:boolean,rsvp?:boolean}
export const expiredCode=(l:Letter,now:number)=>l.kind==='otp'&&l.expires!==undefined&&l.expires<=now

type Versions={newer:Map<string,Letter>,root:Map<string,string>}
type Chain={first:string,current:Letter,event?:string,sequence?:number}
const cache=new WeakMap<Letter[],Versions>()

// Pick one current message without changing the old email, its read flag or
// the destination of a reply. A newer archived, finished or cancelled event
// still retires its previous invitation and its reminders.
export function versions(letters:Letter[]):Versions{
  const cached=cache.get(letters)
  if(cached)return cached
  const newer=new Map<string,Letter>(),root=new Map<string,string>()
  const events=new Map<string,Chain>()
  const copies=new Map<string,Letter>()
  const byId=new Map<string,Letter>()
  const chains=new Map<string,Chain>()
  const ordered=letters.filter(l=>l.folder!=='sent'&&l.previous!=='sent'&&l.kind!=='otp'&&
    !!(l.invitation||l.replaces||l.kind!=='read'||l.watch)).sort((a,b)=>a.time-b.time)
  for(const l of ordered){
    byId.set(l.id,l)
    if(l.reviewed==='manual'&&!l.replaces&&!l.invitation)continue
    const scope=[l.accountId,l.address.toLowerCase(),l.remote?.recipients||l.to?.toLowerCase()]
    const event=l.invitation&&l.address?JSON.stringify([...scope,l.invitation.uid,l.invitation.instance]):undefined
    let previous=l.replaces?byId.get(l.replaces):undefined
    // An immediate redelivery with a different Message-ID is also common
    // offline. A repeated subject or a similar title is not enough.
    if(!event&&l.address&&l.kind!=='newsletter'&&l.text.length>=32){
      const key=JSON.stringify([...scope,l.from,l.subject])
      const last=copies.get(key)
      copies.set(key,l)
      if(!previous&&last&&l.time-last.time<=600_000&&last.text===l.text&&
        JSON.stringify(last.files||[])===JSON.stringify(l.files||[]))previous=last
    }
    // A text-only reschedule or cancellation can follow a calendar invite.
    // Distinct calendar instances cannot be bridged by a model prediction.
    let chain=event?events.get(event):undefined
    if(!chain&&previous&&previous!==l&&l.accountId===previous.accountId&&
       previous.reviewed!=='manual'&&previous.result!=='Confirmation needed'){
      const prior=chains.get(previous.id)
      if(!event||!prior?.event||prior.event===event){
        chain=prior||{first:previous.id,current:previous}
        chains.set(previous.id,chain)
      }
    }
    if(!chain&&!event)continue
    chain??={first:l.id,current:l}
    chains.set(l.id,chain)
    if(event&&l.invitation){
      chain.event=event
      events.set(event,chain)
      if(chain.sequence!==undefined&&l.invitation.sequence<chain.sequence)continue
      chain.sequence=l.invitation.sequence
    }
    chain.current=l
  }
  for(const [id,{first,current}] of chains){
    root.set(id,first)
    if(id!==current.id)newer.set(id,current)
  }
  const result={newer,root}
  cache.set(letters,result)
  return result
}
