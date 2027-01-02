import type { Letter, Stamp } from './model.ts'
import { addressList, isAddress, sendsOnly } from './recipients.ts'
import {relayId} from './senderDomain.ts'
import {senderIdentity} from './senders.ts'
import {selfMail} from './selfMail.ts'
export {brandOf} from './senders.ts'

const canonical=(email:string)=>email.trim().toLowerCase()

// Sources saved before member pictures were selectable always mean the original logo.
type PictureSource={kind:'source',id:string,follow?:true}
export type ContactAvatar=
  | {kind:'mascot',id:string,color:string,outfit?:string}
  | {kind:'image',src:string,description?:string}
  | {kind:'icon',id:string,color:string}
  // Patterns of the app, one letter, or a shape drawn by the reader's own assistant.
  | {kind:'mark',mark:number,dye:number}
  | {kind:'word',word:string,dye:number}
  | {kind:'glyph',src:string,dye:number}
  | PictureSource
  | {kind:'stack'}
export type ContactProfile={name?:string,avatar?:ContactAvatar}
export type ContactBook={
  links:Record<string,string>
  // Older versions saved only a label per conversation. Upgrade each one when edited.
  names:Record<string,string>
  members?:Record<string,ContactProfile>
  groups?:Record<string,{manual:boolean,profile:ContactProfile}>
}
export type Conversation={
  key:string
  name:string
  defaultName:string
  manual:boolean
  profile:ContactProfile
  avatar?:ContactAvatar
  stamp?:Stamp
  primary:Member
  members:Member[]
  addresses:string[]
  letters:Letter[]
  unread:number
}
export type Member={id:string,address:string,from?:string,stamp?:Stamp,organization?:string,profile:ContactProfile}

function member(address:string,letter?:Letter):Member{
  const id=relayId(address,letter?.from)||address
  return {id,address,from:letter?.from,stamp:letter?.stamp,profile:{}}
}
function groupKey(id:string,book:ContactBook|undefined,sender:ReturnType<typeof senderIdentity>){
  // A bare relay's preferences must never absorb the distinct people using that relay.
  if(book?.links[id])return book.links[id]
  if(book?.names['mail:'+id])return 'mail:'+id
  return sender.organization?.key||'mail:'+id
}
// The old merge kept the absorbed contact's label under its former mail key.
// The anchor's key still names the group itself, never its individual sender.
function memberProfile(book:ContactBook|undefined,id:string,key:string):ContactProfile{
  const legacy='mail:'+id
  const name=key!==legacy&&book?.names[legacy]
  return book?.members?.[id]||(name?{name}:{})
}
export function contactMatches(group:Conversation,query:string){
  const q=query.trim().toLowerCase()
  const includes=(s?:string)=>!!s&&s.toLowerCase().includes(q)
  return !q||includes(group.name)||includes(group.defaultName)||group.members.some(m=>
    includes(m.profile.name)||includes(m.address)||includes(m.from)||includes(m.organization))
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
  const {id,from,address,to,cc,subject,text,bodyHtml,time,messageId,files,inlineFiles}=l
  return {id,from,address,to,cc,subject,text,bodyHtml,time,messageId,files,inlineFiles,
    threadRefs:l.threadRefs||l.replyTargets,kind:'read',folder:'sent',read:true}
}

export function conversations(letters:Letter[],book?:ContactBook,self=selfMail(letters)){
  const groups=new Map<string,Conversation>()
  const legacyMerges=new Set<string>()
  for(const [id,key] of Object.entries(book?.links||{}))if(key!=='mail:'+id)legacyMerges.add(key)
  const people=new Map<string,Member>()
  const recipients=new Map<string,string>()
  const visible=letters.filter(l=>l.folder!=='trash'&&!self.aliases.has(l.id)).sort((a,b)=>a.time-b.time)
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
        const key=groupKey(id,book,sender)
        contact.organization=sender.organization?.name
        contact.profile=memberProfile(book,id,key)
        group=groups.get(key)
        if(!group){
          const saved=book?.groups?.[key]
          const legacy=book?.names[key]
          group={key,name:'',defaultName:'',manual:saved?.manual??legacyMerges.has(key),
            profile:saved?.profile||(legacy?{name:legacy}:{}),
            primary:contact,members:[],letters:[],addresses:[],unread:0}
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
    group.defaultName=org?.name||
      (org&&(common||group.addresses.length>1&&sender.symbol))||from||address
    if(group.members.length===1&&!group.manual){
      // Even a one-address organization can gain more addresses later. An edited group
      // keeps its identity if the current mailbox filter shows just one participant.
      if(!book?.groups?.[group.key]&&!book?.names[group.key])group.profile=group.primary.profile
      else if(!book?.members?.[group.primary.id]&&book?.names[group.key])group.primary.profile=group.profile
    }
    group.name=group.profile.name||group.defaultName
    group.avatar=group.profile.avatar
    group.stamp=stamp||sender.stamp
  }
  return Array.from(groups.values()).sort((a,b)=>b.letters.at(-1)!.time-a.letters.at(-1)!.time)
}

function editBook(book?:ContactBook){
  const next={links:{...book?.links},names:{...book?.names},members:{...book?.members},groups:{...book?.groups}}
  // Migrate before moving or erasing any group key, including the next anchor
  // and participants hidden by a mailbox filter. Clearing a nickname then sticks.
  for(const [key,name] of Object.entries(next.names)){
    if(!key.startsWith('mail:'))continue
    const id=key.slice(5)
    if(next.links[id]&&next.links[id]!==key){
      next.members[id]??={name}
      delete next.names[key]
    }
  }
  return next
}

// The stable identity is the member id, even if it is also the anchor of a manual
// conversation. Never write a group's name or picture back to its individual members.
export function setContactProfile(book:ContactBook|undefined,group:Conversation,memberId:string|undefined,input:ContactProfile):ContactBook{
  const next=editBook(book)
  const name=input.name?.replace(/[\x00-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim().slice(0,48)
  const profile:ContactProfile={}
  if(name)profile.name=name
  if(input.avatar)profile.avatar=input.avatar
  const single=group.members.length===1&&!group.manual
  if(single||memberId!==undefined){
    const id=memberId??group.primary.id
    if(!group.members.some(m=>m.id===id))return next
    if(profile.avatar?.kind==='stack'||profile.avatar?.kind==='source')delete profile.avatar
    if(profile.name||profile.avatar)next.members[id]=profile
    else delete next.members[id]
    if(!single)return next
  }
  delete next.names[group.key]
  if(single&&group.key==='mail:'+group.primary.id){
    // Preserve the address key if the service directory later learns this domain.
    if(profile.name||profile.avatar)next.links[group.primary.id]=group.key
    delete next.groups[group.key]
  }else{
    next.groups[group.key]={manual:group.manual,profile}
  }
  return next
}

export function mergeMany(book:ContactBook|undefined,target:Conversation,sources:Conversation[]):ContactBook{
  const next=editBook(book)
  const keys=new Set(sources.map(g=>g.key))
  keys.delete(target.key)
  if(!keys.size)return next
  for(const [id,key] of Object.entries(next.links))if(keys.has(key))next.links[id]=target.key
  for(const group of [target,...sources]){
    // Keep the individual label of a single pre-upgrade contact after joining.
    if(group.members.length===1&&!group.manual&&next.names[group.key]&&!next.members[group.primary.id])
      next.members[group.primary.id]=group.primary.profile
    for(const {id} of group.members)next.links[id]=target.key
    delete next.names[group.key]
    delete next.groups[group.key]
  }
  const current=book?.groups?.[target.key]?.profile??target.profile
  const profile=target.members.length>1||target.manual?{name:target.name,...current}:{name:target.name}
  next.groups[target.key]={manual:true,profile}
  return next
}

export function splitContact(book:ContactBook|undefined,group:Conversation,id:string):ContactBook{
  const next=editBook(book)
  if(group.members.length<2||!group.members.some(m=>m.id===id))return next
  const others=new Set(group.members.map(m=>m.id))
  for(const [memberId,key] of Object.entries(next.links))if(key===group.key)others.add(memberId)
  others.delete(id)
  const detached='mail:'+id
  next.links[id]=detached
  delete next.names[detached]
  delete next.groups[detached]
  // A group anchored on the departing member must move, including any temporarily
  // hidden members. A singleton always resumes using its own personal profile.
  const remains=group.members.filter(m=>m.id!==id)
  const lostAnchor=detached===group.key||group.manual&&!group.key.startsWith('mail:')&&
    !remains.some(m=>senderIdentity(m.address,m.from).organization?.key===group.key)
  const key=lostAnchor?'mail:'+remains[0].id:group.key
  delete next.names[group.key]
  delete next.groups[group.key]
  if(lostAnchor)for(const memberId of others)next.links[memberId]=key
  if(others.size>1){
    const saved=book?.groups?.[group.key]??{manual:group.manual,profile:group.profile}
    const pic=saved.profile.avatar
    next.groups[key]=pic?.kind==='source'&&pic.id===id?{...saved,profile:{...saved.profile,avatar:undefined}}:saved
  }
  else if(key===senderIdentity(remains[0].address,remains[0].from).organization?.key)delete next.links[remains[0].id]
  return next
}

// An answer inside a conversation goes to one address in it. Mail I sent to several people never
// turns into a group answer, and an address that stepped in through Reply-To is named beforehand.
export function answerRoute(parent:Letter|undefined,group:Pick<Conversation,'addresses'|'primary'>,picked?:string){
  const mine=!!parent&&(parent.folder==='sent'||parent.previous==='sent')
  const to=picked??(parent&&!mine?undefined:
    [...addressList(parent?.to),...addressList(parent?.cc)].map(canonical).find(a=>group.addresses.includes(a))??group.primary.address)
  const goal=to??(parent!.replyTo||parent!.address)
  return {to,elsewhere:!to&&canonical(goal)!==canonical(parent!.address)?goal:undefined,deaf:sendsOnly(goal)}
}
