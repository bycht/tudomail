import type { PreparedCard } from './prepared.ts'

export type Box = 'demo' | 'local'
export type Section = 'today' | 'all' | 'starred' | 'drafts' | 'sent' | 'archive' | 'trash'
export type Phase = 'pending' | 'later' | 'done'
export type Kind = 'otp' | 'reply' | 'offer' | 'newsletter' | 'read' | 'action'
export type Sort = 'smart' | 'recent' | 'oldest'
export type Folder = 'inbox' | 'archive' | 'trash' | 'sent'
export type Stamp = 'jia' | 'github' | 'claude' | 'figma' | 'notion' | 'linear' | 'dribbble' | 'producthunt' | 'medium' | 'substack' | 'vercel' | 'apple' | 'stripe' | 'raycast'
export type Result = 'Replied' | 'No reply needed' | 'Applied' | 'Skipped' | 'Copied' | 'Done' | 'Unsubscribed' | 'Kept' | 'Confirmation needed' | 'Expired'

export interface Letter {
  id: string
  from: string
  address: string
  to?: string
  subject: string
  text: string
  time: number
  stamp?: Stamp
  kind: Kind
  action?: string
  plan?: PreparedCard
  checked?: number[]
  arrived?: number
  reviewed?: 'none'|'manual'|'fallback'
  extra?: string
  link?: string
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
}

export interface Draft {
  id: string
  parent?: string
  to: string
  subject: string
  text: string
  time: number
}
export interface ArchiveRule { key: string, title: string, source: string }
export interface Inbox { letters: Letter[], drafts: Draft[], rules?: ArchiveRule[] }
export type Task = { id: string, item: Letter, sources: Letter[], phase: Phase }

export const minute = 60_000
export const hour = 60 * minute
export const day = 24 * hour
export const phases: Record<Phase,string> = { pending: 'To do', later: 'Snoozed', done: 'Done' }
export const sections: Record<Section,string> = {
  today: 'Today', all: 'Inbox', starred: 'Starred', drafts: 'Drafts',
  sent: 'Sent', archive: 'Archive', trash: 'Trash',
}
export const kinds: Record<Kind,string> = {
  otp:'Code', reply:'Reply', offer:'Offer', newsletter:'Newsletter', read:'General', action:'Action',
}
export const sorts: Record<Sort,string> = { smart: 'Priority', recent: 'Newest first', oldest: 'Oldest first' }

export function count(n: number, singular: string, plural = singular + 's') {
  return `${n} ${n===1 ? singular : plural}`
}
export function id() {
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}
export function pad(n: number) { return String(n).padStart(2,'0') }
const dateFormat = new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric'})
const weekFormat = new Intl.DateTimeFormat('en-US',{weekday:'long'})
const timeFormat = new Intl.DateTimeFormat('en-US',{hour:'numeric',minute:'2-digit'})
export function clock(t: number) { return timeFormat.format(t) }
export function dateLabel(t: number) { return dateFormat.format(t) }
export function week(t: number) { return weekFormat.format(t) }
export function isNight(t: number) {
  const hour = new Date(t).getHours()
  return hour >= 18 || hour < 5
}
export function greeting(t: number) {
  const hr = new Date(t).getHours()
  return hr < 5 ? 'Hello' : hr < 12 ? 'Good morning' : hr < 18 ? 'Good afternoon' : 'Good evening'
}
export function timeLabel(t: number, now: number, future = false) {
  const d = new Date(now)
  const dayAt = (n:number) => +new Date(d.getFullYear(),d.getMonth(),d.getDate()+n)
  const diff = Math.floor((now-t)/minute)
  if (!future && diff === 0) return 'Just now'
  if (!future && diff >= 1 && diff < 60) return diff + 'm ago'
  if (t >= dayAt(0) && t < dayAt(1)) return (future ? 'Today, ' : '') + clock(t)
  if (t >= dayAt(1) && t < dayAt(2)) return 'Tomorrow, ' + clock(t)
  if (t >= dayAt(-1) && t < dayAt(0)) return 'Yesterday, ' + clock(t)
  const year = new Date(t).getFullYear()
  return dateLabel(t) + (d.getFullYear() !== year ? ', ' + year : '') + (future ? ' at ' + clock(t) : '')
}
export function getPhase(l: Letter, now: number): Phase {
  if (l.result && l.result !== 'Confirmation needed') return 'done'
  if (l.later && l.later > now) return 'later'
  return 'pending'
}
export function sourceKey(letter: Letter) {
  return (letter.listId || letter.address || letter.from || letter.id).trim().toLowerCase()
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
  const groups = new Map<string,Task>()
  for (const item of letters) {
    if (item.folder !== 'inbox' || item.kind === 'read' || getPhase(item,now) !== phase) continue
    if (item.kind === 'newsletter') {
      const id = 'subscriptions-' + (phase === 'done' ? item.finished : phase === 'later' ? item.later : phase)
      const group = groups.get(id)
      if (group) {
        group.sources.push(item)
        if (item.time > group.item.time) group.item = item
      } else {
        const task = { id, item, sources:[item], phase }
        groups.set(id,task)
        tasks.push(task)
      }
    } else tasks.push({id:item.id, item, sources:[item], phase})
  }
  const ranks = { otp: 0, reply: 1, action: 1, offer: 2, newsletter: 3, read: 4 }
  const date = (t: Task) => phase === 'done' ? t.item.finished || t.item.time : t.item.time
  return tasks.sort((a,b) => {
    if (sort === 'smart' && phase === 'later') return (a.item.later||0) - (b.item.later||0)
    if (sort === 'smart' && phase === 'pending') {
      const priority = (t: Task) => t.item.kind === 'otp' && (t.item.expires || Infinity) <= now ? 4 : ranks[t.item.kind]
      const rank = priority(a) - priority(b)
      if (rank) return rank
    }
    return (date(b) - date(a)) * (sort === 'oldest' ? -1 : 1)
  })
}
export function folderItems(letters: Letter[], section: Section) {
  return letters.filter(l => section === 'starred' ? l.star && l.folder !== 'trash' :
    section === 'all' ? l.folder === 'inbox' : l.folder === section)
    .sort((a,b) => b.time-a.time)
}
export function matchMail(l: Letter, search: string) {
  const content = [l.from,l.address,l.to,l.subject,l.action,l.extra,l.plan?.blocks.flatMap(b=>b.items.map(i=>i.value)).join(' '),l.text,l.code,l.result,kinds[l.kind]].filter(Boolean).join(' ').toLocaleLowerCase()
  return search.toLocaleLowerCase().trim().split(/\s+/).every(word => content.includes(word))
}
export function resultText(t: Task, demo: boolean) {
  if (t.item.kind !== 'newsletter') return t.item.result || ''
  const sources = uniqueSources(t.sources)
  const removed = sources.filter(l=>l.result === 'Unsubscribed').length
  if (!removed) return demo ? `Kept ${count(sources.length,'subscription')}` : 'Subscriptions reviewed'
  return `Unsubscribed from ${removed}` + (removed < sources.length ? ` · Kept ${sources.length-removed}` : '')
}
export function complete(result: Result, time = Date.now()): Partial<Letter> {
  return {result, finished: time, later:undefined, read:true}
}
export function moveLetter(l: Letter, destination: Folder | 'restore'): Letter {
  if (destination === 'trash') {
    if (l.folder === 'trash') return l
    return {...l, previous:l.folder, folder:'trash'}
  }
  return {...l, folder: destination === 'restore' ? l.previous || 'inbox' : destination, previous:undefined}
}
export function makeDraft(parent?: Letter): Draft {
  return {id:id(), time:Date.now(), parent:parent?.id, to:parent?.replyTo || parent?.address || '',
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
export function isAddress(address: string) {
  return /^[\w.+%-]+@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/i.test(address.trim())
}
export function draftUri(draft: Draft) {
  if (!isAddress(draft.to)) return ''
  return `mailto:${draft.to.trim()}?subject=${encodeURIComponent(draft.subject.replace(/[\r\n]/g,' '))}&body=${encodeURIComponent(draft.text)}`
}

// Prefer the newsletter list identifier. Sender display names are never used
// for persistent archive rules, and personal requests and codes stay visible.
export function archiveRule(letter:Letter):ArchiveRule|undefined {
  if (letter.kind!=='newsletter') return
  const source=letter.listId?.trim() || (isAddress(letter.address)?letter.address.trim():'')
  if (!source) return
  return {key:(letter.listId?.trim()?'list:':'mail:')+source.toLowerCase(),title:letter.from,source}
}
export function matchesRule(l:Letter,rules?:ArchiveRule[]){
  if(!rules?.length)return false
  const candidate=archiveRule(l)
  return !!candidate&&rules.some(rule=>rule.key===candidate.key)
}
export function addLocalMail(current:Inbox, incoming:Letter[]){
  const seen=new Set(current.letters.map(l=>l.id))
  const added:Letter[]=[]
  for(const mail of incoming){
    if(seen.has(mail.id))continue
    seen.add(mail.id)
    added.push(matchesRule(mail,current.rules)?moveLetter(mail,'archive'):mail)
  }
  return {updated:{...current,letters:[...added,...current.letters]},added}
}
