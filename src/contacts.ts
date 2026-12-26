import type { Draft, Letter, Stamp } from './model.ts'
import { addressList, isAddress } from './recipients.ts'
import {relayId} from './senderDomain.ts'
import {senderIdentity} from './senders.ts'
import {selfMail} from './selfMail.ts'
export {brandOf} from './senders.ts'

const canonical=(email:string)=>email.trim().toLowerCase()

// Sources saved before member pictures were selectable always mean the original logo.
export type PictureSource={kind:'source',id:string,follow?:true}
export type ContactAvatar=
  | {kind:'mascot',id:string,color:string,outfit?:string}
  | {kind:'image',src:string,description?:string}
  | {kind:'icon',id:string,color:string}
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

// Compare the actual default marks, including aliases in the logo directory.
// A custom picture always belongs to the member, even if someone else chose it too.
function memberMark(m:Member){
  if(m.profile.avatar)return
  const sender=senderIdentity(m.address,m.from)
  const stamp=m.stamp||sender.stamp
  if(stamp)return stamp==='jia'||stamp==='ning'?undefined:'stamp:'+stamp
  if(sender.icon!==undefined)return 'icon:'+sender.icon
  if(sender.symbol)return 'symbol:'+sender.symbol
}

export type PictureTile={member:Member,initial?:string}|{more:number}

// Use the same representatives on every message. Reserve the top right for
// the remaining count, away from the sender badge on the bottom right.
export function pictureRows(members:Member[],compact=false):PictureTile[][]{
  const overflow=members.length>4&&!compact
  const visible=members.slice(0,overflow?3:4)
  const marks=visible.map(memberMark)
  const initial=(s:string)=>s.match(/[\p{L}\p{N}]/u)?.[0].toUpperCase()
  const letters=visible.map(m=>initial(m.profile.name||m.from||m.address))
  const tiles:PictureTile[]=visible.map((member,i)=>{
    const mark=marks[i]
    if(!mark||marks.indexOf(mark)===marks.lastIndexOf(mark))return {member}
    const repeated=marks.some((other,j)=>i!==j&&mark===other&&letters[i]===letters[j])
    const fallback=initial(member.address.split('@')[0])
    return {member,initial:repeated?fallback||letters[i]:letters[i]||fallback}
  })
  if(overflow)tiles.splice(1,0,{more:members.length-visible.length})
  return tiles.length<=2?[tiles]:[tiles.slice(0,-2),tiles.slice(-2)]
}

export function pictureSources(members:Member[]){
  const choice=(member:Member,follow:boolean)=>{
    const source:PictureSource=follow?{kind:'source',id:member.id,follow:true}:{kind:'source',id:member.id}
    return {member,source}
  }
  // Keep the same order as the combined picture. Only add a second choice when it differs.
  return [
    ...members.map(m=>choice(m,!!m.profile.avatar)),
    ...members.filter(m=>m.profile.avatar).map(m=>choice(m,false))
  ]
}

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
export function contactKey(email:string,book?:ContactBook,from?:string){
  const address=canonical(email)
  return groupKey(relayId(address,from)||address,book,senderIdentity(address,from))
}

export function memberForLetter(group:Conversation,letter:Letter){
  if(letter.folder==='sent'||letter.previous==='sent')return
  const address=canonical(letter.address)
  const id=relayId(address,letter.from)||address
  return group.members.find(m=>m.id===id)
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

export function mergeContacts(book:ContactBook|undefined,target:Conversation,source:Conversation){
  return mergeMany(book,target,[source])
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
