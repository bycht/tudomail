import {tr} from './i18n.ts'
import {bareSubject,hour,minute,type Letter} from './model.ts'
import {calendarDay} from './schedule.ts'
import {hasClock,momentOf,replyKinds,type CardKind} from './cards/spec.ts'
import {isWait,tasksOn,type Task} from './board.ts'
import {span} from './cards/words.ts'
import {dueWords,endOf} from './when.ts'
import {talkFor} from './lists.ts'
import type {Ahead} from './prefs.ts'

// What deserves a system notification, and when. Everything here is worked out from the
// letters, so a reminder can never outlive the thing it is about.
export type Ring={id:string,at:number,why:'due'|'asked'|'later',title:string,body:string,act:string}
const aheadBy:Record<Exclude<Ahead,'off'>,number>={hour:hour,three:3*hour,day:24*hour}
const morning=9*hour
/** Nothing older than this rings when the app is opened again. */
const fresh=12*hour

/** The moment to remind about a deadline. A date without a clock time rings in the morning. */
export function bellBefore(due:string,ahead:Ahead){
  const t=momentOf(due)
  if(ahead==='off'||t===undefined)return
  return hasClock(due)?t-aheadBy[ahead]:calendarDay(t,ahead==='day'?-1:0)+morning
}
const picks:readonly CardKind[]=['seats','choose','slots','quote']
export function verbOf(kind:CardKind){
  return picks.includes(kind)?tr('Choose'):kind==='bill'?tr('Go and pay'):kind==='sign'?tr('Go and sign'):(replyKinds as readonly string[]).includes(kind)?tr('Go and answer'):tr('Have a look')
}
export function ringsAt(letters:Letter[],now:number,{ahead,follow}:{ahead:Ahead,follow:boolean}):Ring[]{
  const out:Ring[]=[],tasks=new Map(tasksOn(letters,now).map(t=>[t.id,t]))
  const box={letters,drafts:[]},nameOf=(l:Letter)=>talkFor(box,l)?.name||l.from
  for(const l of letters){
    if(l.folder!=='inbox'||l.result||l.history)continue
    const task=tasks.get(l.id),due=task&&!isWait(task)&&!task.dead&&l.kind!=='otp'?task.spec.due??task.spec.start:undefined,end=endOf(due)
    const moments:[number|undefined,Ring['why']][]=[[l.remindAt,'asked'],[follow?l.later:undefined,'later'],
      // Once the time has passed, a reminder about it is only noise.
      [due&&end!==undefined&&end>now&&task!.spec.mode!=='from'?bellBefore(due,ahead):undefined,'due']]
    const [at,why]=moments.filter((m):m is [number,Ring['why']]=>m[0]!==undefined&&m[0]<=now&&m[0]>now-fresh&&m[0]>(l.rang||0)).sort((a,b)=>b[0]-a[0])[0]||[]
    if(at===undefined||!why)continue
    out.push({id:l.id,at,why,title:task?.title||bareSubject(l.subject)||tr('(no subject)'),body:bodyOf(nameOf(l),task,why,now),act:task?verbOf(task.kind):tr('Have a look')})
  }
  return out.sort((a,b)=>a.at-b.at)
}
function bodyOf(name:string,task:Task|undefined,why:Ring['why'],now:number){
  const due=task?.spec.due??task?.spec.start,t=momentOf(due)
  if(why==='later'&&!due)return tr('{0}, you put it off until now',name)
  if(!due||t===undefined)return tr('{0}, you asked to be reminded',name)
  const words=dueWords(due,task!.spec.mode,now,task!.spec.part)
  return hasClock(due)&&t>now&&t-now<24*hour?tr('{0}, {1}, {2} left',name,words,span(Math.ceil((t-now)/minute)*minute)):tr('{0}, {1}',name,words)
}
/** What is on for today, in one line. Nothing when the day is free. */
export function digestOf(letters:Letter[],now:number){
  const today=tasksOn(letters,now).filter(t=>!isWait(t)&&t.column==='today'&&!t.dead)
  if(!today.length)return
  const names=today.slice(0,3).map(t=>t.title).join(tr(', '))
  return {title:today.length===1?tr('1 thing to do today'):tr('{0} things to do today',today.length),body:today.length>3?tr('{0} and more',names):names}
}
/** A parcel that has arrived according to the newest email about it. */
export function arrived(l:Letter){
  const spec=l.plan?.spec,last=spec?.rows?.at(-1)
  return spec?.kind==='track'&&last?.state==='done'
}
