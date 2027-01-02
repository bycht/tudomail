import { tr } from './i18n.ts'
import type { Attachment, MailCursor } from './mailAccounts.ts'
import type { PreparedCard } from './prepared.ts'
import type { MailAction, SavedSheet } from './mailActions.ts'
import type { InboxReminder } from './inboxReminder.ts'
import type { LiveView } from './live/program.ts'
import type { ContactBook } from './contacts.ts'
import { waiting, type FollowDays, type FollowUp } from './followUp.ts'
import { isAddress } from './recipients.ts'
import type { Invitation } from './versions.ts'
export { isAddress }

export type Box = 'demo' | 'local'
export type Kind = 'otp' | 'reply' | 'offer' | 'newsletter' | 'read' | 'action'
export type Folder = 'inbox' | 'archive' | 'trash' | 'sent'
export type Stamp = 'github' | 'claude' | 'openai' | 'figma' | 'notion' | 'linear' | 'dribbble' | 'producthunt' | 'medium' | 'substack' | 'vercel' | 'apple' | 'stripe' | 'raycast'
export type Result = 'Replied' | 'No reply needed' | 'Applied' | 'Skipped' | 'Copied' | 'Done' | 'Unsubscribed' | 'Unsubscribe requested' | 'Kept' | 'Confirmation needed' | 'Expired'
export type UnsubscribeStatus = 'submitted' | 'manual' | 'failed' | 'unknown'

// Undefined marks an older sync. Null means we checked and the server did
// not supply a thread ID, so we should not request these headers again.
export type RemoteSource={validity:string,uid:number,limited?:boolean,recipients?:string[],sent?:boolean,threadId?:string|null}
export interface Letter {
  id: string
  /** The writer's local copy. text always contains the actual wire body. */
  authored?: {text:string,language:string}
  translation?: import('./translationCore.ts').SavedTranslation
  accountId?: string
  messageId?: string
  threadRefs?: string[]
  sentThreadId?: string
  mailboxId?: string
  replyTargets?: string[]
  followUp?: FollowUp
  remote?: RemoteSource
  copies?: (RemoteSource & {accountId:string})[]
  contentDigest?: string
  from: string
  fallbackSender?: boolean
  address: string
  to?: string
  cc?: string
  bcc?: string
  subject: string
  text: string
  /** Missing on older copies. Null when the MIME message has no usable rich part. */
  bodyHtml?: import('./mailBody.ts').MailBody|Blob|null
  time: number
  stamp?: Stamp
  kind: Kind
  action?: string
  summary?: string
  plan?: PreparedCard
  tools?: MailAction[]
  inBriefing?: boolean
  /** An empty highlight means no new information for Today. */
  highlight?: string
  /** Local ID of an earlier task replaced or closed by this message. */
  replaces?: string
  invitation?: Invitation
  savedSheets?: SavedSheet[]
  /** What the reader wrote down about it. did holds the lines that are ticked. */
  note?: {text:string,list?:boolean,did?:number[]}
  watch?: InboxReminder
  live?: LiveView
  checked?: number[]
  arrived?: number
  history?: boolean
  reviewed?: 'none'|'manual'|'fallback'
  extra?: string
  link?: string
  unsubscribe?: {url:string,oneClick:boolean,recipient?:string,source?:Uint8Array}
  unsubscribeStatus?: UnsubscribeStatus
  listId?: string
  code?: string
  expires?: number
  suggestions?: string[]
  replyTo?: string
  reference?: string
  folder: Folder
  previous?: Exclude<Folder,'trash'>
  /** When it was deleted. Cleared for good 30 days later. */
  trashed?: number
  star?: boolean
  read?: boolean
  /** When it was pinned. Kept on this device only. */
  pinned?: number
  /** When the reader put it on Today by hand. */
  added?: number
  // Put back from Done by the reader, at this time.
  back?: number
  /** The kind of card the reader picked instead. */
  cast?: import('./cards/spec.ts').CardKind
  /** The reader confirmed a card that looked doubtful. */
  sure?: boolean
  /** Phrases in the text worth a highlight. */
  marks?: string[]
  /** The matter it belongs to, shared with other emails, and where that matter stands. */
  topic?: string
  topicLine?: string
  /** What an issue of a subscription says, in a few lines. */
  points?: string[]
  /** The sample has no older issues, only what is shown about them. */
  past?: {rate:string,opened:boolean[],issues:{title:string,time:number}[]}
  pictures?: string[]
  /** Why the text is not what was written: it is encrypted, its charset is unknown, or its layout is too much. */
  trouble?: 'locked'|'garbled'|'heavy'
  /** Too large to fetch whole. Its words are here, its files stay in the webmail. */
  large?: boolean
  /** The reader says this sender is who the name says. */
  vouched?: boolean
  /** Sent from a phone or tablet, as the program that wrote it says. */
  handheld?: boolean
  quoted?: {from:string,time?:number,text:string}[]
  toName?: string
  /** Sent by an organization. Known from the address otherwise. */
  company?: boolean
  later?: number
  /** When it was put off, so the card can say so on its return. */
  putOff?: number
  /** A notification for a card that stays where it is. */
  remindAt?: number
  /** The moment of the last notification about it. */
  rang?: number
  result?: Result
  finished?: number
  /** What the reader did, in the app's words or the label they picked. */
  how?: string
  /** The draft that finished this letter and is still on its way out. */
  sending?: string
  files?: string[]
  /** In bytes, in the order of files. Older copies have none. */
  fileSizes?: number[]
  /** Positions are preserved for fetching the matching original MIME part. */
  inlineFiles?: number[]
}

export interface Draft {
  id: string
  replyLanguage?: string
  followDays?: FollowDays
  accountId?: string
  files?: Attachment[]
  parent?: string
  /** Sent at a chosen time instead of right away. */
  sendAt?: number
  /** The translated body of a message with a time, and the language it was written in. */
  authored?: {wire:string,language:string}
  /** Why the last attempt did not go out. */
  failed?: string
  to: string
  cc?: string
  bcc?: string
  subject: string
  text: string
  time: number
}
export interface ArchiveRule { key: string, title: string, source: string }
export interface Inbox {
  cursors?: Record<string,MailCursor>
  sentCursors?: Record<string,MailCursor>
  contacts?: ContactBook
  letters: Letter[]
  drafts: Draft[]
  rules?: ArchiveRule[]
  /** Subscriptions that are read in the inbox like ordinary mail. */
  inboxRules?: ArchiveRule[]
  /** Addresses whose mail goes straight to the trash, and those that are fine although they looked false. */
  blocked?: string[]
  trusted?: string[]
}

export const minute = 60_000
export const hour = 60 * minute
export const day = 24 * hour
export function id() {
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}
export function listRecipient(letter:Letter){
  return letter.remote?.recipients?.length===1?letter.remote.recipients[0]:letter.unsubscribe?.recipient
}
export function sourceKey(letter: Letter) {
  const identity=letter.listId || letter.address || letter.id
  const recipient=listRecipient(letter)
  return JSON.stringify([letter.accountId,recipient?.toLowerCase(),letter.listId?'list':'sender',identity.trim().toLowerCase()])
}
export function inBriefing(l:Letter){
  return l.kind==='newsletter'||l.inBriefing===true
}
/** For comparing: full-width and half-width, upper and lower case are the same. */
export const searchName=(s:string)=>s.normalize('NFKC').toLowerCase().trim()
export function matchingFile(l:Letter,query:string){
  if(!l.files?.length||!query.trim())return
  const q=searchName(query),words=q.split(/\s+/)
  let hit:{index:number,name:string,rank:number}|undefined
  for(const [index,name] of l.files.entries()){
    if(l.inlineFiles?.includes(index)||name==='Unnamed attachment')continue
    const file=searchName(name)
    const rank=file===q?3:words.every(w=>file.includes(w))?2:words.some(w=>file.includes(w))?1:0
    if(rank>(hit?.rank||0))hit={index,name,rank}
  }
  return hit
}
export function matchMail(l: Letter, search: string) {
  if(!search.trim())return true
  const match=matchingFile(l,search)
  if(match&&match.rank>1)return true
  const content = [l.from,l.address,l.to,l.cc,l.bcc,l.subject,l.summary,l.action,l.plan?.lead,l.extra,l.savedSheets?.map(s=>s.label+' '+s.text).join(' '),l.tools?.map(t=>t.label).join(' '),l.plan?.blocks.flatMap(b=>b.items.map(i=>i.value)).join(' '),
    l.authored?.text,l.translation?.pairs.map(([,translated])=>translated).join(' '),
    l.text,l.code,l.toName,l.topic,l.highlight,...(l.points||[]),l.plan?.title,l.how,l.result&&tr(l.result)].filter(Boolean).join(' ').toLocaleLowerCase()
  return search.toLocaleLowerCase().trim().split(/\s+/).every(word => content.includes(word)||!!match&&searchName(match.name).includes(searchName(word)))
}
export function complete(result: Result, time = Date.now(), how?:string): Partial<Letter> {
  return {result, finished: time, later:undefined, watch:undefined, read:true, ...(how?{how}:{})}
}
export function moveLetter(l: Letter, destination: Folder | 'restore'): Letter {
  if (destination === 'trash') {
    if (l.folder === 'trash') return l
    return {...l, previous:l.folder, folder:'trash',...(waiting(l)?{followUp:undefined}:{})}
  }
  return {...l, folder: destination === 'restore' ? l.previous || 'inbox' : destination, previous:undefined}
}
/** Mail without a subject is stored with these words. They are never shown as they are. */
export const emptySubject='(No subject)'
export const bareSubject=(subject:string)=>{const s=subject.trim();return s===emptySubject?'':s}
export function makeDraft(parent?: Letter): Draft {
  const sent=parent?.folder==='sent'
  return {id:id(), time:Date.now(), parent:parent?.id, ...(sent&&!parent.remote?.sent?{accountId:parent.accountId}:{}),
    to:sent?parent.to||'':parent?.replyTo || parent?.address || '',
    subject:parent && !/^re[:：]/i.test(parent.subject) ? 'Re: ' + parent.subject : parent?.subject || '', text:''}
}
export function safeUrl(raw?: string) {
  if (!raw || raw.length>4096) return undefined
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' || url.username || url.password) return undefined
    return url.href
  } catch { return undefined }
}
export function draftUri(draft: Draft) {
  if (!isAddress(draft.to)) return ''
  return `mailto:${draft.to.trim()}?subject=${encodeURIComponent(draft.subject.replace(/[\r\n]/g,' '))}&body=${encodeURIComponent(draft.text)}`
}

// Prefer the newsletter list identifier. Sender display names are never used
// for persistent archive rules, and personal requests and codes stay visible.
export function archiveRule(letter:Letter):ArchiveRule|undefined {
  if (!inBriefing(letter)) return
  const source=letter.listId?.trim() || (isAddress(letter.address)?letter.address.trim():'')
  if (!source) return
  return {key:(letter.listId?.trim()?'list:':'mail:')+source.toLowerCase(),title:letter.from,source}
}
export function matchesRule(l:Letter,rules?:ArchiveRule[]){
  if(!rules?.length)return false
  const candidate=archiveRule(l)
  return !!candidate&&rules.some(rule=>rule.key===candidate.key)
}
// Preview and commit use the same checks. A reused Message-ID alone must
// never replace an existing message's contents or change its local state.
export function importKinds(existing:Letter[],incoming:Letter[]){
  const saved=new Map(existing.map(l=>[l.id,l]))
  const seen=new Set<string>()
  return incoming.map(mail=>{
    if(seen.has(mail.id))return 'duplicate'
    const old=saved.get(mail.id)
    if(old&&(old.remote||mail.remote||old.bodyHtml!==undefined||!mail.bodyHtml||
      old.address!==mail.address||old.subject!==mail.subject||old.text!==mail.text))return 'duplicate'
    seen.add(mail.id)
    return old?'format':'new'
  })
}
export function addLocalMail(current:Inbox, incoming:Letter[]){
  const kinds=importKinds(current.letters,incoming)
  const formats=new Map<string,Letter['bodyHtml']>()
  const added:Letter[]=[]
  for(const [i,mail] of incoming.entries()){
    if(kinds[i]==='format')formats.set(mail.id,mail.bodyHtml)
    if(kinds[i]==='new')added.push(matchesRule(mail,current.rules)?moveLetter(mail,'archive'):mail)
  }
  const letters=formats.size?current.letters.map(l=>formats.has(l.id)?{...l,bodyHtml:formats.get(l.id)}:l):current.letters
  return {updated:{...current,letters:[...added,...letters]},added,restored:formats.size}
}
