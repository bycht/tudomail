import { formatTime, language, qty, tr, type Message } from './i18n.ts'
import type { Attachment, MailCursor } from './mailAccounts.ts'
import type { PreparedCard } from './prepared.ts'
import type { MailAction, SavedSheet } from './mailActions.ts'
import type { InboxReminder } from './inboxReminder.ts'
import type { LiveView } from './live/program.ts'
import type { ContactBook } from './contacts.ts'
import { waiting, type FollowDays, type FollowUp } from './followUp.ts'
import { isAddress } from './recipients.ts'
import { expiredCode, versions, type Invitation } from './versions.ts'
export { isAddress }

export type Box = 'demo' | 'local'
export type Section = 'today' | 'all' | 'starred' | 'drafts' | 'sent' | 'archive' | 'trash' | 'digest'
export type Phase = 'pending' | 'later' | 'done'
export type Kind = 'otp' | 'reply' | 'offer' | 'newsletter' | 'read' | 'action'
export type Sort = 'smart' | 'recent' | 'oldest'
export type Folder = 'inbox' | 'archive' | 'trash' | 'sent'
export type Stamp = 'jia' | 'ning' | 'github' | 'claude' | 'openai' | 'figma' | 'notion' | 'linear' | 'dribbble' | 'producthunt' | 'medium' | 'substack' | 'vercel' | 'apple' | 'stripe' | 'raycast'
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
  star?: boolean
  read?: boolean
  later?: number
  result?: Result
  finished?: number
  files?: string[]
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
}
export type Task = { id: string, item: Letter, sources: Letter[], phase: Phase }

export const minute = 60_000
export const hour = 60 * minute
export const day = 24 * hour
export const phases: Record<Phase,Message> = { pending: 'To do', later: 'Snoozed', done: 'Done' }
export const sections: Record<Section,Message> = {
  today: 'Today', all: 'Inbox', starred: 'Starred', drafts: 'Drafts',
  sent: 'Sent', archive: 'Archive', trash: 'Trash',
  digest:'Briefing',
}
export const kinds: Record<Kind,Message> = {
  otp:'Code', reply:'Reply', offer:'Offer', newsletter:'Newsletter', read:'General', action:'Action',
}
export const sorts: Record<Sort,Message> = { smart: 'Priority', recent: 'Newest first', oldest: 'Oldest first' }

export function count(n: number, singular: string, plural = singular + 's') {
  return `${n} ${n===1 ? singular : plural}`
}
export function id() {
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}
export function pad(n: number) { return String(n).padStart(2,'0') }
export function clock(t:number,seconds=false) {
  return formatTime(t,{hour:'numeric',minute:'2-digit',...(seconds?{second:'2-digit'}:{})})
}
export function dateLabel(t:number,lang=language()) {return formatTime(t,{month:'short',day:'numeric'},lang)}
export function week(t:number) {return formatTime(t,{weekday:'long'})}
export function headingDate(t:number) {
  if(language()==='en')return week(t)+', '+dateLabel(t)
  return dateLabel(t)+(language()==='ja'?'（'+week(t)+'）':' '+week(t))
}
export function isNight(t: number) {
  const hour = new Date(t).getHours()
  return hour >= 18 || hour < 5
}
export function greeting(t: number) {
  const hr = new Date(t).getHours()
  return tr(hr < 5 ? 'Hello' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening')
}
export function timeLabel(t: number, now: number, future = false) {
  const d = new Date(now)
  const dayAt = (n:number) => +new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)
  const diff = Math.floor((now-t)/minute)
  if (!future && diff === 0) return tr('Just now')
  if (!future && diff >= 1 && diff < 60) return tr('{0}m ago',diff)
  if (t >= dayAt(0) && t < dayAt(1)) return future?tr('Today, {0}',clock(t)):clock(t)
  if (t >= dayAt(1) && t < dayAt(2)) return tr('Tomorrow, {0}',clock(t))
  if (t >= dayAt(-1) && t < dayAt(0)) return tr('Yesterday, {0}',clock(t))
  const year = new Date(t).getFullYear()
  const date=d.getFullYear()===year?dateLabel(t):formatTime(t,{year:'numeric',month:'short',day:'numeric'})
  return future?tr('{0} at {1}',date,clock(t)):date
}
export function getPhase(l: Letter, now: number): Phase {
  if(waiting(l))return l.followUp.due>now?'later':'pending'
  if (l.result && l.result !== 'Confirmation needed') return 'done'
  if (l.later && l.later > now) return 'later'
  return 'pending'
}
export function listRecipient(letter:Letter){
  return letter.remote?.recipients?.length===1?letter.remote.recipients[0]:letter.unsubscribe?.recipient
}
export function sourceKey(letter: Letter) {
  const identity=letter.listId || letter.address || letter.id
  const recipient=listRecipient(letter)
  return JSON.stringify([letter.accountId,recipient?.toLowerCase(),letter.listId?'list':'sender',identity.trim().toLowerCase()])
}
export function uniqueSources(letters: Letter[]) {
  const seen = new Set<string>()
  return letters.filter(l => {
    const key = sourceKey(l)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
}
export function tasksFor(letters: Letter[], now: number, phase: Phase, sort: Sort): Task[] {
  const tasks: Task[] = []
  const {newer,root}=versions(letters)
  const groups = new Map<string,Task>()
  for (const item of letters) {
    if(waiting(item)){
      if(getPhase(item,now)===phase)tasks.push({id:item.id,item,sources:[item],phase})
      continue
    }
    if (item.folder !== 'inbox' || item.kind === 'read' || getPhase(item,now) !== phase) continue
    if(newer.has(item.id)||item.invitation?.cancelled||(phase!=='done'&&expiredCode(item,now)))continue
    if (item.kind === 'newsletter') {
      const id = 'subscriptions-' + (phase === 'done' ? item.finished : phase === 'later' ? item.later : item.result==='Confirmation needed'?'confirm':phase)
      const group = groups.get(id)
      if (group) {
        group.sources.push(item)
        if (item.time > group.item.time) group.item = item
      } else {
        const task = { id, item, sources:[item], phase }
        groups.set(id,task)
        tasks.push(task)
      }
    } else tasks.push({id:root.get(item.id)||item.id, item, sources:[item], phase})
  }
  const ranks = { otp: 0, reply: 1, action: 1, offer: 2, newsletter: 3, read: 4 }
  const date = (t: Task) => phase === 'done' ? t.item.finished || t.item.time : t.item.followUp?.due??t.item.time
  const due = (t:Task) => t.item.followUp?.due??t.item.later??0
  const priority = (t:Task)=>waiting(t.item)?1:ranks[t.item.kind]
  return tasks.sort((a,b) => {
    if (sort === 'smart' && phase === 'later') return due(a)-due(b)
    if (sort === 'smart' && phase === 'pending') {
      const rank = priority(a) - priority(b)
      if (rank) return rank
    }
    return (date(b) - date(a)) * (sort === 'oldest' ? -1 : 1)
  })
}
export function inBriefing(l:Letter){
  return l.kind==='newsletter'||l.inBriefing===true
}
export function isBriefing(t:Task){
  return t.item.kind==='newsletter'&&!t.sources.some(l=>l.result==='Confirmation needed')
}
export function pendingActions(letters:Letter[],now:number,sort:Sort){
  return tasksFor(letters,now,'pending',sort).filter(t=>!isBriefing(t))
}
export function folderItems(letters: Letter[], section: Section) {
  return letters.filter(l => section === 'starred' ? l.star && l.folder !== 'trash' :
    section === 'all' ? l.folder === 'inbox' : l.folder === section)
    .sort((a,b) => b.time-a.time)
}
const searchName=(s:string)=>s.normalize('NFKC').toLowerCase().trim()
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
    l.text,l.code,l.result,kinds[l.kind],l.result&&tr(l.result),tr(kinds[l.kind])].filter(Boolean).join(' ').toLocaleLowerCase()
  return search.toLocaleLowerCase().trim().split(/\s+/).every(word => content.includes(word)||!!match&&searchName(match.name).includes(searchName(word)))
}
export function searchMail(letters:Letter[],input:string){
  return letters.filter(l=>l.folder!=='trash'&&matchMail(l,input)).map(letter=>({letter,file:matchingFile(letter,input)}))
    .sort((a,b)=>(b.file?.rank||0)-(a.file?.rank||0)||b.letter.time-a.letter.time)
    .slice(0,input.trim()?80:6)
}
export function resultText(t: Task, demo: boolean) {
  if (t.item.kind !== 'newsletter') return t.item.result ? tr(t.item.result) : ''
  const sources = uniqueSources(t.sources)
  const requested=sources.filter(l=>l.result==='Unsubscribe requested').length
  if(requested)return requested===1?tr('Unsubscribe requested'):tr('{0} unsubscribe requests submitted',requested)
  const removed = sources.filter(l=>l.result === 'Unsubscribed').length
  if (!removed) return demo ? tr('Kept {0}',qty(sources.length,'subscription')) : tr('Subscriptions reviewed')
  return tr('Unsubscribed from {0}',removed) + (removed < sources.length ? ' · '+tr('Kept {0}',sources.length-removed) : '')
}
export function complete(result: Result, time = Date.now()): Partial<Letter> {
  return {result, finished: time, later:undefined, watch:undefined, read:true}
}
export function moveLetter(l: Letter, destination: Folder | 'restore'): Letter {
  if (destination === 'trash') {
    if (l.folder === 'trash') return l
    return {...l, previous:l.folder, folder:'trash',...(waiting(l)?{followUp:undefined}:{})}
  }
  return {...l, folder: destination === 'restore' ? l.previous || 'inbox' : destination, previous:undefined}
}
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
