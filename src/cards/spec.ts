import {textValue} from '../mailActions.ts'

// What an email asks for, as plain data. The app owns the picture, the controls and
// the effect of each kind. A kind without the facts it needs falls back to a quote.
export const replyKinds=['rsvp','slots','moved','approve','form','seats','choose','files','quote','report','order','note'] as const
export const useKinds=['code','parcel','flight','ticket','stay','fetch'] as const
export const doKinds=['bill','sign','login','renew','exam','offer','backup','news'] as const
export const waitKinds=['dates','track','refund','stages','place','waiting'] as const
export const cardKinds=[...replyKinds,...useKinds,...doKinds,...waitKinds] as const
export type CardKind=typeof cardKinds[number]
export type Hue='reply'|'use'|'do'|'wait'
export const hueOf=(kind:CardKind):Hue=>(replyKinds as readonly string[]).includes(kind)?'reply':
  (useKinds as readonly string[]).includes(kind)?'use':(doKinds as readonly string[]).includes(kind)?'do':'wait'

export type RowState='done'|'now'|'next'
export type Row={
  label:string
  value?:string
  note?:string
  /** Local ISO. Date only when the email gives no clock time. */
  at?:string
  amount?:number
  state?:RowState
  options?:string[]
}
// What a picked option is called, and how it reads inside a reply: "No blockers|on track".
export const optionLabel=(option:string)=>option.split('|')[0]
export function phraseOf(row:Row,picked:string):string{
  const [label,words]=picked.split('|')
  return words??(row.note?.includes('{n}')?row.note.replace('{n}',()=>label):label)
}
/** Letter and numbers of a theatre row: "1-6" with the taken ones in the note. */
export function seatRow(row:Row){
  const [first,last=first]=(row.value||'').split('-').map(Number)
  const taken=new Set((row.note||'').match(/\d+/g)?.map(Number))
  return Array.from({length:Math.min(24,Math.max(0,last-first+1))},(_,i)=>({n:first+i,taken:taken.has(first+i)}))
}
/** original is the same reply in the language of the email, when that is not the reader's. */
export type Answer={label:string,text:string,original?:string}
export type DueMode='by'|'at'|'from'
export type CardSpec={
  kind:CardKind
  due?:string
  mode?:DueMode
  /** The email's own words for a time of day, such as "before you leave work". */
  part?:string
  start?:string
  end?:string
  /** Where it happens, and the earlier value when something changed. */
  place?:string
  before?:string
  amount?:number
  was?:number
  unit?:string
  /** What the amount covers. Prices are per month unless this says year. */
  every?:'month'|'year'
  /** One line under the number. */
  note?:string
  ref?:string
  rows?:Row[]
  answers?:Answer[]
  /** A reply with one {choice} slot for what was picked in the picture. */
  template?:string
  /** The same reply in the language of the email. Only invitations need it: their choice is a time. */
  wire?:string
  /** 1-based position of the link in the email. */
  link?:number
}
// Kept when the card could not be made with confidence. quotes are taken from the email.
export const doubts=['unsure','missing','mismatch','sum','late','gone','slow','paused','long','secret'] as const
export type DoubtKind=typeof doubts[number]
export type Doubt={why:DoubtKind,say?:string,quotes?:string[]}

// The reader's language decides the words, so dates travel as local ISO.
const iso=/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d(?::\d\d)?(?:Z|[+-]\d\d:\d\d)?)?$/
export const hasClock=(value?:string)=>!!value&&value.includes('T')
export function momentOf(value?:string){
  if(!value||!iso.test(value))return
  // Date-only strings would otherwise be read as UTC midnight.
  const time=Date.parse(hasClock(value)?value:value+'T00:00')
  return Number.isFinite(time)?time:undefined
}
const when=(value:unknown)=>{
  const text=textValue(value)
  return momentOf(text)===undefined?undefined:text
}
const short=(value:unknown,limit:number)=>{
  const text=textValue(value)
  return text&&text.length<=limit?text:undefined
}
const number=(value:unknown)=>typeof value==='number'&&Number.isFinite(value)&&Math.abs(value)<1e12?value:undefined

function readRow(raw:unknown):Row|undefined{
  if(!raw||typeof raw!=='object')return
  const {label,value,note,at,amount,state,options}=raw as Record<string,unknown>
  const name=short(label,80)
  if(!name)return
  const row:Row={label:name}
  const text=short(value,160),more=short(note,160),time=when(at),sum=number(amount)
  if(text)row.value=text
  if(more)row.note=more
  if(time)row.at=time
  // Zero is how the schema says "no amount".
  if(sum)row.amount=sum
  if(state==='done'||state==='now'||state==='next')row.state=state
  const picks=Array.isArray(options)?options.map(o=>short(o,40)).filter((o):o is string=>!!o):[]
  if(picks.length>1)row.options=picks.slice(0,6)
  return row
}
function readAnswer(raw:unknown):Answer|undefined{
  if(!raw||typeof raw!=='object')return
  const {label,text,original}=raw as Record<string,unknown>
  const name=short(label,24),body=textValue(text,true).slice(0,4000)
  if(!name||!body)return
  const other=textValue(original,true).slice(0,4000)
  return other&&other!==body?{label:name,text:body,original:other}:{label:name,text:body}
}

const dated=(rows:Row[])=>rows.filter(r=>r.at)
const priced=(rows:Row[])=>rows.filter(r=>r.amount!==undefined)
/** Facts a picture cannot do without. */
export function complete(spec:CardSpec):boolean{
  const rows=spec.rows||[]
  switch(spec.kind){
    case 'rsvp':return !!spec.start&&hasClock(spec.start)
    case 'slots':return rows.length>=2
    case 'moved':return dated(rows).length===2
    case 'approve':return priced(rows).length>0&&!!spec.amount
    case 'form':return rows.length>=2
    case 'seats':return rows.length>0&&rows.every(r=>seatRow(r).length>0)
    case 'choose':return rows.length>=2
    case 'files':return rows.length>0
    case 'quote':return priced(rows).length>=2
    case 'order':return rows.length>=2
    case 'flight':return dated(rows.slice(0,2)).length===2
    case 'ticket':return !!spec.start||rows.length>0
    case 'stay':return !!spec.start&&!!spec.end
    case 'fetch':return !!(spec.due||spec.amount)
    case 'bill':return !!spec.amount
    case 'renew':return !!spec.amount&&!!spec.was
    case 'exam':case 'offer':case 'login':return rows.length>0||!!spec.amount
    case 'backup':return rows.length>0
    case 'dates':return dated(rows).length>=1
    case 'track':case 'stages':return rows.length>=2&&rows.some(r=>r.state==='now')
    case 'refund':return !!spec.amount
    case 'place':return !!spec.place&&!!spec.before
    default:return true
  }
}

// Codes, pickups and sent mail are recognised on this device and never come back from a model.
const local:readonly CardKind[]=['code','parcel','waiting','news']
export const modelKinds=cardKinds.filter(k=>!local.includes(k))
export function readSpec(raw:unknown,links=0):CardSpec|undefined{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return
  const data=raw as Record<string,unknown>
  const kind=data.kind as CardKind
  if(!modelKinds.includes(kind))return
  const spec:CardSpec={kind}
  for(const key of ['due','start','end'] as const){
    const value=when(data[key])
    if(value)spec[key]=value
  }
  if(data.mode==='by'||data.mode==='at'||data.mode==='from')spec.mode=data.mode
  if(data.every==='month'||data.every==='year')spec.every=data.every
  const part=short(data.part,16)
  if(part&&spec.due)spec.part=part
  for(const key of ['place','before','note','ref'] as const){
    const value=short(data[key],120)
    if(value)spec[key]=value
  }
  for(const key of ['amount','was'] as const){
    const value=number(data[key])
    if(value)spec[key]=value
  }
  const unit=short(data.unit,16)
  if(unit)spec.unit=unit
  if(Array.isArray(data.rows)){
    const rows=data.rows.map(readRow).filter((r):r is Row=>!!r).slice(0,12)
    if(rows.length)spec.rows=rows
  }
  if(Array.isArray(data.answers)){
    const answers=data.answers.map(readAnswer).filter((a):a is Answer=>!!a).slice(0,3)
    if(answers.length)spec.answers=answers
  }
  const template=textValue(data.template,true).slice(0,2000)
  if(template.split('{choice}').length===2)spec.template=template
  const wire=textValue(data.wire,true).slice(0,2000)
  if(kind==='rsvp'&&spec.template&&wire.split('{choice}').length===2)spec.wire=wire
  const link=data.link
  if(typeof link==='number'&&Number.isSafeInteger(link)&&link>=1&&link<=links)spec.link=link
  if(spec.start&&spec.end&&momentOf(spec.end)!<=momentOf(spec.start)!)delete spec.end
  return complete(spec)?spec:undefined
}
/** Lines shown instead of a card must really be in the email. */
export function readDoubt(raw:unknown,text:string):Doubt|undefined{
  if(!raw||typeof raw!=='object')return
  const {why,say,quotes}=raw as Record<string,unknown>
  if(!doubts.includes(why as DoubtKind))return
  const flat=text.replace(/\s+/g,' ')
  const lines=Array.isArray(quotes)?quotes.map(q=>textValue(q)).filter(q=>q.length>1&&flat.includes(q)).slice(0,3):[]
  const words=short(say,80)
  return {why:why as DoubtKind,...(words?{say:words}:{}),...(lines.length?{quotes:lines}:{})}
}

/** A day's weekday that does not match its date, as written in the email. */
export function wrongWeekday(text:string,sent:number){
  const found=/(?:(\d{4})\s*年\s*)?(\d{1,2})\s*月\s*(\d{1,2})\s*[日号]\s*[（(,，\s]*(?:周|星期|礼拜)\s*([一二三四五六日天])/u.exec(text)
  if(!found)return
  const [raw,year,month,day,name]=found
  const from=new Date(sent)
  const date=new Date(year?+year:from.getFullYear(),+month-1,+day)
  // A January date in a December email belongs to the next year.
  if(!year&&+date<sent-180*86400_000)date.setFullYear(date.getFullYear()+1)
  if(date.getMonth()!==+month-1)return
  const wanted='日一二三四五六'.indexOf(name==='天'?'日':name)
  return date.getDay()===wanted?undefined:{raw,time:+date}
}
export function sumOf(rows:Row[]){return Math.round(priced(rows).reduce((n,r)=>n+r.amount!,0)*100)/100}
