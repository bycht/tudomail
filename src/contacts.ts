import type { Draft, Letter, Stamp } from './model.ts'
import { addressList, isAddress } from './recipients.ts'

// Match the mailbox domain only. Logos are visual cues, never authentication.
// Shared publishing and hosting domains can have a logo without merging authors.
type Brand={name:string,stamp:Stamp,domains:string[],individual?:boolean}
const brands:Brand[]=[
  {name:'Claude',stamp:'claude',domains:['anthropic.com','claude.ai','claude.com','anthropic.example','claude.example']},
  {name:'ChatGPT',stamp:'openai',domains:['openai.com','chatgpt.com','openai.example','chatgpt.example']},
  {name:'Figma',stamp:'figma',domains:['figma.com','figma.example']},
  {name:'GitHub',stamp:'github',domains:['github.com','github.example']},
  {name:'Notion',stamp:'notion',domains:['notion.so','notion.com','notion.example']},
  {name:'Linear',stamp:'linear',domains:['linear.app','linear.example']},
  {name:'Dribbble',stamp:'dribbble',domains:['dribbble.com','dribbble.example']},
  {name:'Product Hunt',stamp:'producthunt',domains:['producthunt.com','producthunt.example']},
  {name:'Apple',stamp:'apple',domains:['apple.com','apple.example']},
  {name:'Raycast',stamp:'raycast',domains:['raycast.com','raycast.example']},
  {name:'Vercel',stamp:'vercel',domains:['vercel.com','vercel.example']},
  {name:'Stripe',stamp:'stripe',domains:['stripe.com','stripe.example'],individual:true},
  {name:'Medium',stamp:'medium',domains:['medium.com','medium.example'],individual:true},
  {name:'Substack',stamp:'substack',domains:['substack.com','substack.example'],individual:true},
]
const canonical=(email:string)=>email.trim().toLowerCase()
export function brandOf(address?:string) {
  if(!address||!isAddress(address)||address.includes('..'))return
  const domain=canonical(address).split('@')[1]
  return brands.find(b=>b.domains.some(d=>domain===d||domain.endsWith('.'+d)))
}

export type ContactBook={links:Record<string,string>,names:Record<string,string>}
export type Conversation={
  key:string
  name:string
  stamp?:Stamp
  addresses:string[]
  letters:Letter[]
  unread:number
}
export function contactKey(email:string,book?:ContactBook){
  const address=canonical(email)
  const brand=brandOf(address)
  return book?.links[address] || (brand&&!brand.individual?'brand:'+brand.stamp:'mail:'+address)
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
  const {id,from,address,to,cc,subject,text,time,messageId,files}=l
  return {id,from,address,to,cc,subject,text,time,messageId,files,kind:'read',folder:'sent',read:true}
}

export function conversations(letters:Letter[],book?:ContactBook){
  const groups=new Map<string,Conversation>()
  const seen=new Map<string,Set<string>>()
  const people=new Map<string,Letter>()
  for(const l of [...letters].filter(l=>l.folder!=='trash').sort((a,b)=>a.time-b.time)){
    const addresses=parties(l)
    if(l.folder!=='sent'&&addresses.length)people.set(addresses[0],l)
    const keys=new Set<string>()
    for(const address of addresses){
      const key=contactKey(address,book)
      let group=groups.get(key)
      if(!group){
        group={key,name:'',letters:[],addresses:[],unread:0}
        groups.set(key,group)
        seen.set(key,new Set())
      }
      if(!seen.get(key)!.has(address)){
        seen.get(key)!.add(address)
        group.addresses.push(address)
      }
      if(keys.has(key))continue
      keys.add(key)
      group.letters.push(l)
      if(l.folder!=='sent'&&!l.read)group.unread++
    }
  }
  for(const group of groups.values()){
    const brand=brands.find(b=>'brand:'+b.stamp===group.key)
    const preferred=group.addresses.find(email=>'mail:'+email===group.key)||group.addresses[0]
    const person=people.get(preferred)
    group.name=book?.names[group.key]||brand?.name||person?.from||preferred
    group.stamp=brand?.stamp||person?.stamp||brandOf(preferred)?.stamp
  }
  return Array.from(groups.values()).sort((a,b)=>b.letters.at(-1)!.time-a.letters.at(-1)!.time)
}

export function mergeContacts(book:ContactBook|undefined,target:Conversation,source:Conversation){
  const links={...book?.links}
  for(const address of source.addresses)links[address]=target.key
  for(const [email,key] of Object.entries(links))if(key===source.key)links[email]=target.key
  return {links,names:{...book?.names,[target.key]:target.name}}
}
export function splitContact(book:ContactBook|undefined,group:Conversation,email:string){
  const links={...book?.links},names={...book?.names}
  const key='mail:'+email
  if(group.key===key){
    const other=group.addresses.find(a=>a!==email)
    if(other){
      const next='mail:'+other
      for(const a of group.addresses)if(a!==email)links[a]=next
      for(const a of Object.keys(links))if(links[a]===key)links[a]=next
      delete names[next]
    }
  }
  links[email]=key
  delete names[key]
  return {links,names}
}

// Never make a group reply or reuse a changed recipient in the compact editor.
export function chatTarget(l:Letter,group:Conversation,draft?:Draft){
  const to=l.folder==='sent'?l.to?.trim():l.replyTo||l.address
  if(!to||!isAddress(to)||!group.addresses.includes(canonical(to)))return
  if(l.folder!=='sent'&&l.replyTo&&canonical(l.replyTo)!==canonical(l.address))return
  if(l.folder==='sent'&&(l.cc||l.bcc))return
  if(draft&&(canonical(draft.to)!==canonical(to)||draft.cc||draft.bcc))return
  if(/^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply)(?:[+@._-])/i.test(to))return
  return to
}
