import type { Draft, Letter, Stamp } from './model.ts'
import { addressList, isAddress } from './recipients.ts'
import {relayId} from './senderDomain.ts'
import {senderIdentity} from './senders.ts'
export {brandOf} from './senders.ts'

const canonical=(email:string)=>email.trim().toLowerCase()

export type ContactBook={links:Record<string,string>,names:Record<string,string>}
export type Conversation={
  key:string
  name:string
  stamp?:Stamp
  primary:Member
  members:Member[]
  addresses:string[]
  letters:Letter[]
  unread:number
}
type Member={id:string,address:string,from?:string,stamp?:Stamp}
function member(address:string,letter?:Letter):Member{
  const id=relayId(address,letter?.from)||address
  return {id,address,from:letter?.from,stamp:letter?.stamp}
}
function groupKey({address,id}:Member,book:ContactBook|undefined,sender:ReturnType<typeof senderIdentity>){
  // Keep old address-based preferences when a service is recognized for the first time.
  if(book?.links[id])return book.links[id]
  if(book?.names['mail:'+id])return 'mail:'+id
  if(book?.links[address])return book.links[address]
  if(book?.names['mail:'+address])return 'mail:'+address
  return sender.organization?.key||'mail:'+id
}
export function contactKey(email:string,book?:ContactBook,from?:string){
  const address=canonical(email)
  return groupKey({address,id:relayId(address,from)||address},book,senderIdentity(address,from))
}

// A sent copy appears once per visible party, never under my own From address.
// Reply-To is a destination for one email, never authority to merge two people.
export function parties(l:Letter){
  const addresses=l.folder==='sent'||l.previous==='sent'?[...addressList(l.to),...addressList(l.cc)]:[l.address]
  return [...new Set(addresses.filter(isAddress).map(canonical))]
}

// Only an address explicitly supplied for this import may identify a sent
// copy. A display name, Reply-To header or quoted From line cannot do so.
export function importDirection(l:Letter,own:string):Letter{
  if(l.remote||!(l.to||l.cc)||!isAddress(l.address)||!addressList(own).map(canonical).includes(canonical(l.address)))return l
  const {id,from,address,to,cc,subject,text,time,messageId,files,inlineFiles}=l
  return {id,from,address,to,cc,subject,text,time,messageId,files,inlineFiles,
    threadRefs:l.threadRefs||l.replyTargets,kind:'read',folder:'sent',read:true}
}

export function conversations(letters:Letter[],book?:ContactBook){
  const groups=new Map<string,Conversation>()
  const people=new Map<string,Member>()
  const recipients=new Map<string,string>()
  const visible=letters.filter(l=>l.folder!=='trash').sort((a,b)=>a.time-b.time)
  // Associate a sent copy with a named relay only if the recipient is unambiguous.
  // A name can separate senders sharing an address, never join unrelated domains.
  const rows=visible.map(letter=>{
    const addresses=parties(letter)
    if(letter.folder==='sent'||letter.previous==='sent'||!addresses.length)return {letter,addresses}
    const address=addresses[0],person=member(address,letter)
    const previous=recipients.get(address)
    recipients.set(address,previous&&previous!==person.id?address:person.id)
    people.set(person.id,person)
    return {letter,addresses,person}
  })
  const byId=new Map<string,Conversation>()
  for(const {letter,addresses,person} of rows){
    const seen=new Set<string>()
    for(const address of addresses){
      const id=person?.id||recipients.get(address)||address
      let group=byId.get(id)
      if(!group){
        const contact=people.get(id)||member(address)
        const sender=senderIdentity(address,contact.from)
        const key=groupKey(contact,book,sender)
        group=groups.get(key)
        if(!group){
          group={key,name:'',primary:contact,members:[],letters:[],addresses:[],unread:0}
          groups.set(key,group)
        }
        group.members.push(contact)
        byId.set(id,group)
        if(!group.addresses.includes(address))group.addresses.push(address)
        if('mail:'+id===key||sender.organization?.key===key)group.primary=contact
      }
      if(seen.has(group.key))continue
      seen.add(group.key)
      group.letters.push(letter)
      if(letter.folder!=='sent'&&!letter.read)group.unread++
    }
  }
  for(const group of groups.values()){
    const {address,from,stamp}=group.primary
    const sender=senderIdentity(address,from)
    const org=sender.organization?.key===group.key?sender.organization:undefined
    const names=group.members.map(m=>m.from?.trim()).filter((n):n is string=>!!n&&!n.includes('@'))
    const shortest=names.sort((a,b)=>a.length-b.length)[0]
    const common=shortest&&names.every(n=>n.toLowerCase().startsWith(shortest.toLowerCase()))?shortest:undefined
    group.name=book?.names[group.key]||org?.name||
      (org&&(common||group.addresses.length>1&&sender.symbol))||from||address
    group.stamp=stamp||sender.stamp
  }
  return Array.from(groups.values()).sort((a,b)=>b.letters.at(-1)!.time-a.letters.at(-1)!.time)
}

export function mergeContacts(book:ContactBook|undefined,target:Conversation,source:Conversation){
  const links={...book?.links}
  for(const {id} of source.members)links[id]=target.key
  for(const [email,key] of Object.entries(links))if(key===source.key)links[email]=target.key
  return {links,names:{...book?.names,[target.key]:target.name}}
}
export function splitContact(book:ContactBook|undefined,group:Conversation,email:string){
  const links={...book?.links},names={...book?.names}
  const key='mail:'+email
  if(group.key===key){
    const other=group.members.find(m=>m.id!==email)?.id
    if(other){
      const next='mail:'+other
      for(const {id} of group.members)if(id!==email)links[id]=next
      for(const a of Object.keys(links))if(links[a]===key)links[a]=next
      delete names[next]
    }
  }
  links[email]=key
  delete names[key]
  return {links,names}
}

export const turnAddress=(l:Letter)=>l.folder==='sent'?[l.to,l.cc].filter(Boolean).join(', '):l.address
export function sameSpeaker(l:Letter,previous?:Letter){
  if(!previous||l.accountId!==previous.accountId||l.mailboxId!==previous.mailboxId||
    (l.folder==='sent')!==(previous.folder==='sent')||new Date(l.time).toDateString()!==new Date(previous.time).toDateString())return false
  const address=canonical(turnAddress(l))
  return !!address&&address===canonical(turnAddress(previous))&&canonical(l.replyTo||l.address)===canonical(previous.replyTo||previous.address)&&
    (l.folder==='sent'||relayId(address,l.from)===relayId(address,previous.from))
}
// Never make a group reply or reuse a changed recipient in the compact editor.
export function chatTarget(l:Letter,group:Pick<Conversation,'addresses'>,draft?:Draft){
  const to=l.folder==='sent'?l.to?.trim():l.replyTo||l.address
  if(!to||!isAddress(to)||!group.addresses.includes(canonical(to)))return
  if(l.folder!=='sent'&&l.replyTo&&canonical(l.replyTo)!==canonical(l.address))return
  if(l.folder==='sent'&&(l.cc||l.bcc))return
  if(draft&&(canonical(draft.to)!==canonical(to)||draft.cc||draft.bcc))return
  if(/^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply)(?:[+@._-])/i.test(to))return
  return to
}
