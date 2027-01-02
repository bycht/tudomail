import {tr} from './i18n.ts'
import {bareSubject,minute,type Letter} from './model.ts'
import {waiting} from './followUp.ts'
import {expiredCode,versions} from './versions.ts'
import {hasClock,momentOf,replyKinds,sumOf,wrongWeekday,type CardKind,type CardSpec,type Doubt} from './cards/spec.ts'
import {bucketOf,clockOf,dateOf,dayAndWeek,dayWord,daysSince,dueWords,endOf,inText,isToday,rowTime} from './when.ts'
import {money} from './cards/words.ts'
import {cardSpec} from './cards/older.ts'
import {impostorOf} from './impostor.ts'
import {aboutCode,codeText,durationMs} from './localCodes.ts'

// One thing to do or to wait for, derived from a letter. Nothing here is stored.
export type Column='today'|'week'|'later'|'person'|'parcel'|'money'
export type Task={
  /** The letter it belongs to. */
  id:string
  letter:Letter
  kind:CardKind
  /** The name on the badge when the reader chose another one. */
  cast?:CardKind
  spec:CardSpec
  title:string
  when:string
  /** Due today or overdue. The time turns red. */
  soon:boolean
  order:number
  column:Column
  doubt?:Doubt
  /** A line that explains why the card is here again. */
  since?:string
  tint?:'is-bad'|'is-main'
  /** It was called off. Only an acknowledgement remains. */
  dead?:string
  /** The answer to a message that was being waited for. */
  reply?:Letter
}
const waits:Partial<Record<CardKind,Column>>={waiting:'person',stages:'person',track:'parcel',refund:'money'}
export const doColumns=['today','week','later'] as const
export const waitColumns=['person','parcel','money'] as const

// A code stays for a while after it has expired, so a new one can be requested.
const lingering=30*minute
function titleOf(l:Letter){return l.plan?.title||bareSubject(l.subject)||tr('(no subject)')}
export function firstLine(l:Letter){
  const lines=l.text.split('\n').map(s=>s.trim()).filter(Boolean)
  // Greetings are short and end with a comma.
  return lines.find((s,i)=>!(i===0&&lines.length>1&&s.length<16&&/[,，:：、]$/.test(s)))||''
}

const closing=/^(?:thanks?(?: again| you| so much)?|many thanks|cheers|best(?: wishes| regards)?|(?:kind |warm )?regards|sincerely|yours|谢谢(?:你|您|大家)?|多谢|感谢|祝好|祝顺利|此致|敬礼|よろしく(?:お願い(?:します|いたします))?|以上|ありがとう(?:ございます)?)[!！,，.。~\s]*$/i
/** What was said, without the greeting above and the name below. */
export function spoken(text:string,from=''){
  const lines=text.split('\n').map(s=>s.trim())
  const first=lines.findIndex(Boolean),rest=lines.filter(Boolean).length
  if(rest>1&&lines[first].length<16&&/[,，:：、]$/.test(lines[first]))lines.splice(0,first+1)
  const named=(s:string)=>!!from&&s.length<24&&(s===from||from.startsWith(s)||s===shortName(from))
  for(let n=lines.length-1,left=3;n>0&&left;n--){
    if(!lines[n])lines.pop()
    else if(lines.some((s,i)=>s&&i<n)&&(named(lines[n])||closing.test(lines[n]))){lines.pop();left--}
    else break
  }
  return lines.join('\n').replace(/\n{2,}/g,'\n').trim()||text.trim()
}

function whenOf(kind:CardKind,spec:CardSpec,l:Letter,now:number):string{
  const t=momentOf(spec.due)
  const day=t===undefined?'':dayWord(t,now)
  switch(kind){
    case 'code':return !l.expires?clockOf(l.time):l.expires<=now?tr('expired'):tr('until {0}',clockOf(l.expires))
    case 'login':return clockOf(l.time)
    case 'waiting':{
      const n=daysSince(l.time,now)
      return n?tr(n===1?'waiting for a day':'waiting for {0} days',n):tr('sent today')
    }
    case 'bill':return day&&tr('due {0}',inText(day))
    case 'renew':return day&&tr('renews {0}',inText(day))
    case 'track':return day&&tr('arrives {0}',inText(day))
    case 'backup':return day&&tr('closes {0}',inText(day))
    case 'place':return t===undefined?tr('before you go'):dueWords(spec.due,spec.mode,now,spec.part)
    case 'news':return spec.note||''
    case 'flight':return t===undefined?'':day+' '+clockOf(t,true)
    case 'note':return t===undefined?l.added?tr('up to you'):'':dueWords(spec.due,spec.mode,now,spec.part)
    default:return dueWords(spec.due??spec.start,spec.mode,now,spec.part)
  }
}

// Facts that can be checked without a model. A card that fails shows the email instead.
function checked(kind:CardKind,spec:CardSpec,l:Letter,now:number):Doubt|undefined{
  if(l.plan?.doubt)return l.plan.doubt
  if(l.sure)return
  const end=endOf(spec.due)
  if((replyKinds as readonly string[]).includes(kind)&&kind!=='note'&&end!==undefined&&end<now&&spec.mode!=='from')return {why:'late'}
  if((kind==='approve'||kind==='bill')&&spec.amount&&(spec.rows?.filter(r=>r.amount!==undefined).length||0)>1&&
    Math.abs(sumOf(spec.rows!)-spec.amount)>.005)return {why:'sum',say:tr('The items add up to {0}, the email says {1}',money(sumOf(spec.rows!),spec.unit),money(spec.amount,spec.unit))}
  if(spec.start&&hasClock(spec.start)){
    const wrong=wrongWeekday(l.text,l.time)
    if(wrong)return {why:'mismatch',say:tr('The date does not match, {0}',dayAndWeek(wrong.time)),quotes:[wrong.raw]}
  }
}

/** It brings a code that could not be found, for example because it is a picture. */
function lostCode(l:Letter,now:number):number|undefined{
  if(l.code||l.plan||l.result||l.folder!=='inbox'||l.kind==='newsletter'||l.text.length>900||now-l.time>lingering||!aboutCode(l.subject))return
  return l.time+(durationMs(codeText(l.text))??0)
}
export function taskOf(l:Letter,now:number):Task|undefined{
  if(impostorOf(l))return
  const code=l.kind==='otp'&&!!l.code
  const until=code?undefined:lostCode(l,now)
  if(until!==undefined)return {id:l.id,letter:l,kind:'code',spec:{kind:'code'},title:tr('Sign-in code'),when:until>l.time?until<=now?tr('expired'):tr('until {0}',clockOf(until)):clockOf(l.time),
    soon:true,order:0,column:'today',doubt:{why:'unsure',say:tr('No code was recognised')}}
  const spec:CardSpec|undefined=code?{kind:'code',ref:l.code}:cardSpec(l)
  if(!spec&&!l.plan?.doubt)return
  const use=spec||{kind:'note' as const}
  const kind=use.kind
  const due=code?l.expires:kind==='login'&&!use.due?l.time:endOf(use.due??use.start)
  const column=waits[kind]??(code||kind==='login'||l.added&&!use.due?'today':
    bucketOf(use.mode==='from'?Math.max(now,momentOf(use.due)??now):due,now)??(isToday(l.arrived||l.time,now)?'today':'week'))
  const overdue=due!==undefined&&due<now&&!code&&kind!=='login'&&use.mode!=='from'
  const doubt=checked(kind,use,l,now)
  // Coming back from Later puts a card in front, with the reason on it.
  const back=l.later!==undefined&&l.later<=now
  const since=back?l.putOff?tr('Time is up, you put this off {0}',whenPut(l.putOff,now)):tr('Time is up'):
    overdue&&!doubt?tr('Overdue, {0}',inText(dueWords(use.due,use.mode,now,use.part)||dateOf(due!,now))):undefined
  return {id:l.id,letter:l,kind,cast:l.cast&&l.cast!==kind?l.cast:undefined,spec:use,
    title:code?tr('Sign-in code'):titleOf(l),when:doubt?.why==='missing'?tr('no day given'):doubt?.why==='mismatch'&&due!==undefined?tr('{0}?',dateOf(due,now)):whenOf(kind,use,l,now)||(doubt?rowTime(l.time,now):''),
    soon:!waits[kind]&&(code||kind==='login'||overdue||due!==undefined&&use.mode!=='from'&&isToday(due,now)),
    order:back?-1:code?0:kind==='login'?1:due??(isToday(l.arrived||l.time,now)?now:Infinity),
    column:back?'today':column,doubt,since,tint:overdue&&!back?'is-bad':undefined}
}
function whenPut(t:number,now:number){
  const n=daysSince(t,now),evening=new Date(t).getHours()>=18
  return n===0?tr('earlier today'):n===1?evening?tr('last night'):tr('yesterday'):dateOf(t,now)
}

/** Sent mail the reader wants an answer to. The answer itself moves it to Today. */
function waitingTask(l:Letter,letters:Map<string,Letter>,now:number):Task|undefined{
  const answer=l.followUp?.replyId?letters.get(l.followUp.replyId):undefined
  if(answer){
    if(answer.folder!=='inbox'||answer.result||answer.later&&answer.later>now||taskOf(answer,now))return
    return {id:answer.id,letter:answer,kind:'waiting',spec:{kind:'waiting'},reply:answer,title:tr('{0} replied',shortName(answer.from)),
      when:now-answer.time<minute*10?tr('Just now'):clockOf(answer.time),soon:false,order:-1,column:'today'}
  }
  if(!waiting(l))return
  const spec=cardSpec(l)||{kind:'waiting' as const}
  return {id:l.id,letter:l,kind:'waiting',spec:{...spec,kind:'waiting'},title:l.plan?.title||tr('No reply yet: {0}',l.subject),
    when:whenOf('waiting',spec,l,now),soon:false,order:l.followUp.due,column:'person'}
}
/** One of several senders behind one name. The common part is not said again. */
export function partName(from:string,group:string){
  const rest=group&&from.toLowerCase().startsWith(group.toLowerCase())?from.slice(group.length).replace(/^[\s·,，、\-–—|:：]+/,'').trim():''
  return rest||from
}
export const shortName=(name:string)=>/^[\x20-\x7e]+$/.test(name)?name.split(' ')[0]:name

const boards=new WeakMap<Letter[],{now:number,tasks:Task[]}>()
/** Everything for Today and On hold. Ordered the way the columns show it. */
export function tasksOn(letters:Letter[],now:number):Task[]{
  const at=Math.floor(now/1000)
  const known=boards.get(letters)
  if(known?.now===at)return known.tasks
  const {newer}=versions(letters)
  const byId=new Map(letters.map(l=>[l.id,l]))
  const tasks:Task[]=[]
  for(const l of letters){
    if(l.followUp){
      const task=waitingTask(l,byId,now)
      if(task)tasks.push(task)
      continue
    }
    if(l.folder!=='inbox'||l.result&&l.result!=='Confirmation needed'||l.later&&l.later>now||newer.has(l.id))continue
    if(expiredCode(l,now-lingering))continue
    if(l.kind==='newsletter'&&!l.added&&!l.plan?.spec)continue
    const task=taskOf(l,now)
    if(!task)continue
    if(l.invitation?.cancelled)task.dead=tr('Called off, no need to go')
    tasks.push(task)
  }
  tasks.sort((a,b)=>a.order-b.order||b.letter.time-a.letter.time)
  boards.set(letters,{now:at,tasks})
  return tasks
}
export const isWait=(task:Task)=>(waitColumns as readonly string[]).includes(task.column)
export const inColumn=(tasks:Task[],column:Column)=>tasks.filter(t=>t.column===column)
/** The card of an open letter, also while it is put off. */
export function deskOf(letters:Letter[],id:string,now:number):Task|undefined{
  const task=tasksOn(letters,now).find(t=>t.id===id)
  if(task)return task
  const l=letters.find(x=>x.id===id)
  return l?.folder==='inbox'&&!l.result&&l.later!==undefined&&l.later>now?taskOf({...l,later:undefined},now):undefined
}
