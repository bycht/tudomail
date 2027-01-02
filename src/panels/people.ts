import type {Inbox} from '../model.ts'
import {addressList,isAddress} from '../recipients.ts'
import {chatIndex} from '../topics.ts'
import type {Who} from '../ui/Face.tsx'
import {talkWho} from '../ui/Face.tsx'

// Names for addresses, and addresses for names, from everyone the reader has mail with.
/** also: what the person was called before the reader gave them a name. */
export type Known={name:string,also:string,address:string,who:Who,seen:number}
const books=new WeakMap<Inbox['letters'],{contacts:Inbox['contacts'],list:Known[]}>()
const machine=/^(?:no-?reply|do-?not-?reply|notifications?|mailer-daemon|bounces?)(?:[+@._-]|$)/i
export function knownPeople(box:Inbox):Known[]{
  const saved=books.get(box.letters)
  if(saved&&saved.contacts===box.contacts)return saved.list
  const list:Known[]=[]
  for(const talk of chatIndex(box.letters,box.contacts).people){
    const who=talkWho(talk),seen=talk.letters.at(-1)?.time||0
    for(const m of talk.members){
      if(!isAddress(m.address)||machine.test(m.address))continue
      const name=talk.members.length>1?m.profile.name||m.from||talk.name:talk.name
      list.push({name,also:[talk.defaultName,m.from,m.organization].filter(Boolean).join(' '),address:m.address,who:{...who,name},seen:seen+talk.letters.filter(l=>l.folder==='sent').length*86400_000*7})
    }
  }
  list.sort((a,b)=>b.seen-a.seen)
  books.set(box.letters,{contacts:box.contacts,list})
  return list
}
export function personOf(box:Inbox,address:string):Known|undefined{
  const key=address.trim().toLowerCase()
  return knownPeople(box).find(p=>p.address===key)
}
export const calledLike=(p:Known,q:string)=>p.name.toLowerCase().includes(q)||p.address.includes(q)||p.also.toLowerCase().includes(q)
export function matchPeople(box:Inbox,typed:string,taken:readonly string[],limit=4){
  const q=typed.trim().toLowerCase()
  if(!q)return []
  return knownPeople(box).filter(p=>!taken.some(t=>t.toLowerCase()===p.address)&&calledLike(p,q))
    .sort((a,b)=>Number(b.name.toLowerCase().startsWith(q)||b.address.startsWith(q))-Number(a.name.toLowerCase().startsWith(q)||a.address.startsWith(q))).slice(0,limit)
}
/** What the field holds, piece by piece. Broken addresses stay as they were typed. */
export const split=(value:string|undefined)=>(addressList(value)||(value||'').split(/[,;，；\n]/)).map(s=>s.trim()).filter(Boolean)
