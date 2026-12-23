export type Box = 'demo' | 'local'
export type Section = 'today' | 'all' | 'starred' | 'drafts' | 'sent' | 'archive' | 'trash'
export type Phase = 'pending' | 'later' | 'done'
export type Kind = 'otp' | 'reply' | 'offer' | 'newsletter' | 'read'
export type Sort = 'smart' | 'recent' | 'oldest'
export type Folder = 'inbox' | 'archive' | 'trash' | 'sent'
export type Stamp = 'jia' | 'github' | 'claude' | 'figma' | 'notion' | 'linear' | 'dribbble' | 'producthunt' | 'medium' | 'substack' | 'vercel' | 'apple' | 'stripe' | 'raycast'
export type Result = '已回复' | '无需回复' | '已提交申请' | '已跳过' | '已复制' | '已处理' | '已退订' | '已保留' | '待确认退订' | '已过期'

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
export const phases: Record<Phase,string> = { pending: '待处理', later: '稍后处理', done: '已完成' }
export const sections: Record<Section,string> = {
  today: '今日行动', all: '收件箱', starred: '星标邮件', drafts: '草稿箱',
  sent: '已发送', archive: '已归档', trash: '回收站',
}
export const kinds: Record<Kind,string> = {
  otp:'验证码', reply:'待回复', offer:'可申请', newsletter:'订阅', read:'普通邮件',
}
export const sorts: Record<Sort,string> = { smart: '智能排序', recent: '最新优先', oldest: '最早优先' }

export function id() {
  return crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')
}
export function pad(n: number) { return String(n).padStart(2,'0') }
export function clock(t: number) { const d = new Date(t); return pad(d.getHours()) + ':' + pad(d.getMinutes()) }
export function dateLabel(t: number) {
  const d = new Date(t)
  return `${d.getMonth()+1}月${d.getDate()}日`
}
export function week(t: number) { return '星期' + '日一二三四五六'[new Date(t).getDay()] }
export function greeting(t: number) {
  const hr = new Date(t).getHours()
  return hr < 5 ? '夜深了' : hr < 11 ? '早上好' : hr < 14 ? '中午好' : hr < 18 ? '下午好' : '晚上好'
}
export function timeLabel(t: number, now: number, future = false) {
  const d = new Date(now)
  const start = d.setHours(0,0,0,0)
  const diff = Math.floor((now-t)/minute)
  if (!future && diff >= 0 && diff < 1) return '刚刚'
  if (!future && diff >= 1 && diff < 60) return diff + ' 分钟前'
  if (t >= start && t < start+day) return (future ? '今天 ' : '') + clock(t)
  if (t >= start+day && t < start+day*2) return '明天 ' + clock(t)
  if (t >= start-day && t < start) return '昨天 ' + clock(t)
  return (d.getFullYear() !== new Date(t).getFullYear() ? new Date(t).getFullYear() + '年' : '') + dateLabel(t) + (future ? ' ' + clock(t) : '')
}
export function getPhase(l: Letter, now: number): Phase {
  if (l.result && l.result !== '待确认退订') return 'done'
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
  const ranks = { otp: 0, reply: 1, offer: 2, newsletter: 3, read: 4 }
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
  const content = [l.from,l.address,l.to,l.subject,l.action,l.extra,l.text,l.code,l.result,kinds[l.kind]].filter(Boolean).join(' ').toLocaleLowerCase()
  return search.toLocaleLowerCase().trim().split(/\s+/).every(word => content.includes(word))
}
export function resultText(t: Task, demo: boolean) {
  if (t.item.kind !== 'newsletter') return t.item.result || ''
  const sources = uniqueSources(t.sources)
  const count = sources.filter(l=>l.result === '已退订').length
  if (!count) return demo ? `保留了 ${sources.length} 个订阅` : '订阅已整理'
  return `已退订 ${count} 个来源` + (count < sources.length ? `，保留 ${sources.length-count} 个` : '')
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
