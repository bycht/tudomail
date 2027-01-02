import { addressList, selectRecipients } from './recipients.ts'
import type { MailBody } from './mailBody.ts'
import { referencesFor } from './threadHeaders.ts'
import { reconcileFollowUps, scheduleFollowUp, waiting } from './followUp.ts'
import { addLocalMail, complete, id, type Draft, type Inbox, type Letter, type UnsubscribeStatus } from './model.ts'

export type ServerSettings = {
  imapHost:string
  imapPort:993|143
  smtpHost:string
  smtpPort:465|587
  login:string
  smtpLogin:string
}

export type ServerHint=Pick<ServerSettings,'imapHost'|'imapPort'|'smtpHost'|'smtpPort'> & {localLogin?:boolean,localSMTP?:boolean}
export type Sender = {id:string,email:string,name:string}
export type SendServer=Pick<ServerSettings,'smtpHost'|'smtpPort'|'smtpLogin'>
export type Alias = Sender & {server?:SendServer}
export type AliasSetup = Omit<Alias,'id'|'server'> & {
  id?:string
  accountId:string
  server?:SendServer & {password:string}
}
export type MailAccount = ServerSettings & Sender & {
  paused:boolean
  separatePassword?:boolean
  aliases?:Alias[]
  primaryAlias?:string
}
export type MailSetup = Omit<MailAccount,'id'|'paused'|'aliases'|'primaryAlias'|'separatePassword'> & {
  id?:string
  password:string
  smtpPassword?:string
}

export type MailProblem = 'invalid'|'duplicate'|'storage'|'incoming'|'outgoing'|'login'|'smtpLogin'|
  'offline'|'cancelled'|'busy'|'account'|'recipient'|'rejected'|'uncertain'|'file'|'gone'|'throttled'|'unavailable'
export type MailResult<T> = {data:T,error?:never}|{error:MailProblem,data?:never}
export type AccountChange = 'default'|'pause'|'resume'|'remove'|'removeAlias'
export type MailCursor = {validity:string, high:number, before?:number}
/** full: the provider says there is no room left, so new mail bounces. */
export type MailPage = {cursor:MailCursor, letters:Letter[], more?:boolean, live?:boolean, full?:boolean}
export type MailEvent={id:string,type:'new'|'closed'}
export type Attachment = {name:string, bytes:Uint8Array}
export type Delivery = {
  id:string
  accountId:string
  to:string
  cc?:string
  bcc?:string
  subject:string
  text:string
  inReplyTo?:string
  references?:string[]
  files?:Attachment[]
  /** The name others see. An extra address brings its own. */
  name?:string
  /** How long it can still be taken back, in milliseconds. */
  hold?:number
}
export type Receipt = {messageId:string,time:number,rejected?:string[]}
/** key names the saved copy, so it can be shown in its folder later. Index -1 is the message itself. */
export type RemoteFile = {accountId:string, validity:string, uid:number, index:number, sent?:boolean, key?:string}
export type RemoteMessage = Omit<RemoteFile,'index'|'key'>
/** Read one message again: with the charset the reader picked, or with its whole layout however large. */
export type Rereading = RemoteMessage & {charset?:string,roomy?:boolean}
export type ThreadQuery = {accountId:string,validity:string,sent:boolean,uids:number[]}
export type ThreadInfo = {uid:number,threadId:string|null,refs?:string[]}
export type UnsubscribeRequest = {url:string} & ({remote:RemoteMessage}|{raw:Uint8Array})

export type MailClient = {
  onChange?:(callback:(event:MailEvent)=>void)=>()=>void
  discover?(domain:string):Promise<ServerHint|undefined>
  list():Promise<MailResult<MailAccount[]>>
  save(input:MailSetup):Promise<MailResult<MailAccount[]>>
  saveAlias(input:AliasSetup):Promise<MailResult<MailAccount[]>>
  cancel():void
  change(id:string,action:AccountChange):Promise<MailResult<MailAccount[]>>
  sync(id:string,cursor?:MailCursor,older?:boolean,sent?:boolean):Promise<MailResult<MailPage>>
  threadInfo?(query:ThreadQuery):Promise<MailResult<ThreadInfo[]>>
  readBody?(input:RemoteMessage):Promise<MailResult<MailBody|null>>
  readAgain?(input:Rereading):Promise<MailResult<Letter>>
  send(input:Delivery,committing?:()=>void):Promise<MailResult<Receipt>>
  undoSend?(id:string):Promise<boolean>
  unsubscribe(input:UnsubscribeRequest):Promise<MailResult<UnsubscribeStatus>>
  download(input:RemoteFile):Promise<MailResult<boolean>>
  /** Shows a file that was saved in this session. False when it is gone. */
  reveal?(key:string):Promise<boolean>
}

export const services = {
  gmail:{title:'Gmail',imapHost:'imap.gmail.com',smtpHost:'smtp.gmail.com',smtpPort:465},
  icloud:{title:'iCloud',imapHost:'imap.mail.me.com',smtpHost:'smtp.mail.me.com',smtpPort:587},
  qq:{title:'QQ',imapHost:'imap.qq.com',smtpHost:'smtp.qq.com',smtpPort:465},
  netease:{title:'163',imapHost:'imap.163.com',smtpHost:'smtp.163.com',smtpPort:465},
  tencent:{title:'Tencent Exmail',imapHost:'imap.exmail.qq.com',smtpHost:'smtp.exmail.qq.com',smtpPort:465},
  alibaba:{title:'Alibaba Mail',imapHost:'imap.qiye.aliyun.com',smtpHost:'smtp.qiye.aliyun.com',smtpPort:465},
  feishu:{title:'Feishu Mail',imapHost:'imap.feishu.cn',smtpHost:'smtp.feishu.cn',smtpPort:465},
  business:{title:'NetEase Enterprise Mail',imapHost:'imap.qiye.163.com',smtpHost:'smtp.qiye.163.com',smtpPort:465},
  fastmail:{title:'Fastmail',imapHost:'imap.fastmail.com',smtpHost:'smtp.fastmail.com',smtpPort:465},
  zoho:{title:'Zoho Mail (Business)',imapHost:'imappro.zoho.com',smtpHost:'smtppro.zoho.com',smtpPort:465},
} as const
export type Service = keyof typeof services|'custom'
export function needsMicrosoftLogin(domain:string){
  return /^(?:outlook|hotmail|live|msn)\.com$/i.test(domain)
}
export function detectService(address:string):Service{
  const domain=address.trim().toLowerCase().split('@')[1]
  if(domain==='gmail.com'||domain==='googlemail.com')return 'gmail'
  if(domain==='icloud.com'||domain==='me.com'||domain==='mac.com')return 'icloud'
  if(domain==='qq.com'||domain==='foxmail.com')return 'qq'
  if(domain==='163.com')return 'netease'
  return 'custom'
}

export function sendingAddresses(accounts:MailAccount[]):Sender[]{
  return accounts.filter(a=>!a.paused).flatMap(a=>[a,...a.aliases||[]])
}
export function defaultSender(accounts:MailAccount[]):Sender|undefined{
  const first=accounts.find(a=>!a.paused)
  return first?.aliases?.find(alias=>alias.id===first.primaryAlias)||first
}

// Pin an explicitly selected address to its draft. For a fresh reply, only
// consider addresses added by the owner of the receiving mailbox.
export function senderFor(draft:Draft,parent:Letter|undefined,accounts:MailAccount[]):Sender|undefined {
  if(draft.accountId)return sendingAddresses(accounts).find(a=>a.id===draft.accountId)
  if(parent?.folder==='sent'&&(parent.remote?.sent||!parent.accountId)){
    return sendingAddresses(accounts.filter(a=>!parent.accountId||a.id===parent.accountId))
      .find(item=>item.email.toLowerCase()===parent.address.toLowerCase())
  }
  if(!parent?.accountId)return defaultSender(accounts)
  const inbox=accounts.find(a=>!a.paused&&a.id===parent.accountId)
  if(!inbox)return
  for(const recipient of parent.remote?.recipients||[]){
    const target=[inbox,...inbox.aliases||[]].find(item=>item.email.toLowerCase()===recipient.toLowerCase())
    if(target)return target
  }
  return inbox
}

// What the reader once said about an address holds for everything it sends later.
function verdict(inbox:Inbox,l:Letter,now:number):Partial<Letter>{
  const address=l.address.toLowerCase()
  return inbox.blocked?.includes(address)?{folder:'trash',trashed:now,read:true}:inbox.trusted?.includes(address)?{vouched:true}:{}
}
export function mergePage(inbox:Inbox,accountId:string,page:MailPage,now:number,older=false){
  const current=inbox.cursors?.[accountId]
  const history=older||current?.validity!==page.cursor.validity
  if(!page.letters.length&&current&&current.validity===page.cursor.validity&&current.high===page.cursor.high&&current.before===page.cursor.before)return inbox
  const byId=new Map(inbox.letters.map(l=>[l.id,l]))
  const byMessage=new Map<string,Letter>()
  const incoming:Letter[]=[]
  let changed=false
  // A Message-ID alone is insufficient. Providers can reuse one ID across
  // different personalized messages, and unrelated accounts reuse IMAP UIDs.
  const key=(l:Letter)=>l.remote&&!l.remote.sent&&!l.remote.limited&&l.messageId&&JSON.stringify([
    l.messageId,l.address,l.from,l.replyTo,l.subject,l.contentDigest,l.listId,l.link,l.replyTargets,
  ])
  for(const l of inbox.letters){
    const k=key(l)
    if(k)byMessage.set(k,l)
  }
  for(const l of page.letters){
    if(l.accountId!==accountId||l.remote?.validity!==page.cursor.validity||byId.has(l.id))continue
    const k=key(l)
    const prior=k&&byMessage.get(k)
    if(prior&&prior.text===l.text){
      const other=prior.copies?.find(c=>c.accountId===accountId)
      const same=prior.accountId===accountId
      if((same||other||l.contentDigest)&&prior.remote){
        let merged=prior
        if(same&&prior.remote.validity!==l.remote.validity)merged={...prior,remote:l.remote}
        if(!same&&(!other||other.validity!==l.remote.validity)){
          merged={...prior,copies:[...(prior.copies||[]).filter(c=>c.accountId!==accountId),{accountId,...l.remote}]}
        }
        if(merged!==prior){byId.set(prior.id,merged);byMessage.set(k,merged);changed=true}
        continue
      }
    }
    // The first page and explicitly fetched history predate the live subscription.
    // Keep local actions, but wait for an explicit request to process this backlog with AI.
    incoming.push({...l,arrived:history?0:now,history,...verdict(inbox,l,now)})
  }
  const base=changed?{...inbox,letters:inbox.letters.map(l=>byId.get(l.id)!)}:inbox
  const {updated,added}=addLocalMail(base,incoming)
  const {validity,high,before}=page.cursor
  if(!added.length&&!changed&&current&&current.validity===validity&&current.high===high&&current.before===before)return inbox
  const letters=changed||added.some(l=>l.replyTargets)?reconcileFollowUps(updated.letters):updated.letters
  return {...updated,letters,cursors:{...inbox.cursors,[accountId]:page.cursor}}
}

function sentKey(l:Letter){
  if(!l.messageId||l.remote?.limited||(l.folder!=='sent'&&l.previous!=='sent'))return
  const addresses=(value?:string)=>addressList(value).map(a=>a.toLowerCase()).sort()
  return JSON.stringify([l.mailboxId||l.accountId,l.messageId,l.address.toLowerCase(),addresses(l.to),addresses(l.cc),
    l.subject,l.text.trim().replace(/\r\n/g,'\n'),l.files||[]])
}

// Keep a different UID cursor for Sent. A local SMTP receipt takes precedence
// over its server copy so references, follow-ups and Bcc stay private and intact.
function withSentThread(receipt:Letter,server:Letter){
  if(receipt.remote)return receipt
  const sentThreadId=server.remote?.threadId||receipt.sentThreadId
  const threadRefs=receipt.threadRefs||server.threadRefs
  return sentThreadId===receipt.sentThreadId&&threadRefs===receipt.threadRefs?receipt:{...receipt,sentThreadId,threadRefs}
}

export function mergeSentPage(inbox:Inbox,accountId:string,page:MailPage){
  const byId=new Set(inbox.letters.map(l=>l.id))
  const originals=new Map<string,Letter>()
  const ids=new Set(page.letters.map(l=>l.messageId).filter(Boolean))
  for(const l of inbox.letters){
    if(!l.messageId||!ids.has(l.messageId)||(l.mailboxId||l.accountId)!==accountId)continue
    const key=sentKey(l)
    if(key)originals.set(key,l)
  }
  const added:Letter[]=[]
  const replace=new Map<string,Letter>()
  for(const l of page.letters){
    if(!l.remote?.sent||l.folder!=='sent'||l.accountId!==accountId||l.remote.validity!==page.cursor.validity||byId.has(l.id))continue
    const key=sentKey(l)
    const previous=key&&originals.get(key)
    if(previous&&(!previous.remote||previous.contentDigest===l.contentDigest)){
      const enriched=previous.remote&&previous.remote.validity!==l.remote.validity?
        {...previous,remote:l.remote,threadRefs:l.threadRefs||previous.threadRefs}:withSentThread(previous,l)
      if(enriched!==previous)replace.set(previous.id,enriched)
      continue
    }
    byId.add(l.id)
    if(key)originals.set(key,l)
    added.push({...l,history:true,arrived:0})
  }
  const current=inbox.sentCursors?.[accountId]
  if(!added.length&&!replace.size&&current&&current.validity===page.cursor.validity&&current.high===page.cursor.high&&current.before===page.cursor.before)return inbox
  const letters=replace.size?inbox.letters.map(l=>replace.get(l.id)||l):inbox.letters
  return {...inbox,letters:[...added,...letters],sentCursors:{...inbox.sentCursors,[accountId]:page.cursor}}
}

// A reply that went out finishes the letter it answers, unless it was finished before.
export function settleReply(l:Letter,time:number):Letter{
  const {sending:_,...rest}=l
  return l.sending?rest:{...rest,...complete('Replied',time)}
}
export function recordDelivery(inbox:Inbox,draft:Draft,account:Sender,receipt:Receipt,mailboxId=account.id,authored?:Letter['authored']):Inbox{
  const {time,messageId}=receipt
  if(inbox.letters.some(l=>l.id==='sent-'+draft.id))return inbox
  const rejected=new Set(receipt.rejected||[])
  const drafts=inbox.drafts.filter(d=>d.id!==draft.id)
  if(rejected.size)drafts.unshift({...draft,id:id(),time,text:authored?.text??draft.text,...selectRecipients(draft,email=>rejected.has(email))})
  const sent:Letter={id:'sent-'+draft.id,accountId:account.id,address:account.email,from:account.name||account.email,
    mailboxId,followUp:scheduleFollowUp(draft,time),...(authored?{authored}:{}),
    ...selectRecipients(draft,email=>!rejected.has(email)),subject:draft.subject.trim()||'(No subject)',text:draft.text.trim(),time,kind:'read',folder:'sent',
    read:true,reference:draft.parent,messageId,files:draft.files?.map(f=>f.name),
    threadRefs:draft.parent?referencesFor(inbox.letters.find(l=>l.id===draft.parent)):undefined}
  const key=sentKey(sent)
  let accepted=sent
  const remaining=inbox.letters.filter(l=>{
    if(!key||!l.remote?.sent||l.messageId!==messageId||sentKey(l)!==key)return true
    accepted=withSentThread(accepted,l)
    return false
  })
  const letters=[accepted,...remaining.map(l=>{
    if(l.id!==draft.parent||rejected.size)return l
    if(l.folder==='sent'){
      const {sending,...rest}=l
      return sending||waiting(l)?{...rest,followUp:undefined}:l
    }
    return settleReply(l,time)
  })]
  return {...inbox,letters:sent.followUp?reconcileFollowUps(letters):letters,drafts}
}

export function withoutAccount(inbox:Inbox,id:string):Inbox{
  const cursors={...inbox.cursors}
  const sentCursors={...inbox.sentCursors}
  delete sentCursors[id]
  delete cursors[id]
  const deleted=new Set<string>()
  const letters:Letter[]=[]
  for(const letter of inbox.letters){
    if(waiting(letter)&&(letter.mailboxId||letter.accountId)===id){
      letters.push({...letter,followUp:undefined})
      continue
    }
    if(letter.remote&&letter.accountId===id){
      if(!letter.copies?.length){deleted.add(letter.id);continue}
      const [{accountId,...remote},...copies]=letter.copies
      letters.push({...letter,accountId,remote,copies})
    }else if(letter.copies?.some(c=>c.accountId===id)){
      letters.push({...letter,copies:letter.copies.filter(c=>c.accountId!==id)})
    }else letters.push(letter)
  }
  return {...inbox,cursors,...(inbox.sentCursors?{sentCursors}:{}),letters,drafts:inbox.drafts.map(d=>d.parent&&deleted.has(d.parent)?
    {...d,parent:undefined,accountId:d.accountId||id}:d)}
}
