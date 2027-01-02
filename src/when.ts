import {formatTime,language,tr} from './i18n.ts'
import {calendarDay} from './schedule.ts'
import {hasClock,momentOf,type DueMode} from './cards/spec.ts'

// How the app says a day or a time. Near days by name, later ones by date, 24-hour
// clocks in Chinese and Japanese. Anything shown next to a list keeps two digits.
const days=(t:number,now:number)=>Math.round((calendarDay(t)-calendarDay(now))/86400_000)
// Weeks start on Monday.
const weekOf=(t:number)=>calendarDay(t,-((new Date(t).getDay()+6)%7))
export function clockOf(t:number,list=false){
  if(language()==='en')return formatTime(t,{hour:'numeric',minute:'2-digit'})
  const d=new Date(t),h=d.getHours()
  return (list?String(h).padStart(2,'0'):h)+':'+String(d.getMinutes()).padStart(2,'0')
}
export const weekdayOf=(t:number)=>formatTime(t,{weekday:'short'})+(language()==='ja'?'曜':'')
export function dateOf(t:number,now=Date.now()){
  // Around New Year nobody needs to be told which December it was.
  return new Date(t).getFullYear()===new Date(now).getFullYear()||Math.abs(t-now)<180*86400_000?formatTime(t,{month:'short',day:'numeric'}):
    formatTime(t,{year:'numeric',month:'short',day:'numeric'})
}
export function dayWord(t:number,now=Date.now()){
  const n=days(t,now)
  if(n===0)return tr('Today')
  if(n===1)return tr('Tomorrow')
  if(n===-1)return tr('Yesterday')
  if(n>1&&n<=7)return weekOf(t)===weekOf(now)?weekdayOf(t):tr('next {0}',weekdayOf(t))
  return dateOf(t,now)
}
/** 1月, January or 1月2027 style headings. The year only when it is another one. */
export const monthWords=(t:number,now=Date.now())=>formatTime(t,{month:language()==='en'?'long':'short',...(new Date(t).getFullYear()===new Date(now).getFullYear()?{}:{year:'numeric'})})
/** The line between two days of a talk. The last few days go by their weekday. */
export function dayHead(t:number,now=Date.now()){
  const n=days(t,now)
  return n<-1&&n>=-6?weekdayOf(t):dayWord(t,now)
}
/** The time on the right of a row. */
export function rowTime(t:number,now=Date.now()){
  const n=days(t,now)
  return n===0?clockOf(t,true):n===-1?tr('Yesterday'):dateOf(t,now)
}
export function moment(t:number,now=Date.now()){return dayWord(t,now)+' '+clockOf(t)}
/** The same words after others. In English that is "6:00 PM today", not "Today 6:00 PM". */
/** A time in front of Chinese or Japanese words keeps its distance: "14:00 起", "周五起". */
export const ahead=(words:string)=>language()==='en'?words:words+(/[\x21-\x7e]$/.test(words)?' ':'')
export const inText=(words:string)=>language()!=='en'?words:words.replace(/^(Today|Tomorrow|Yesterday|Tonight)(?: (.+))?$/,(_,day:string,clock?:string)=>(clock?clock+' ':'')+day.toLowerCase())
const midnight=(t:number)=>new Date(t).getHours()+new Date(t).getMinutes()===0
/** A moment that is over. The last few days go by their weekday, and midnight closes the day before it. */
export function pastWords(due:string|undefined,now=Date.now()){
  const t=momentOf(due)
  if(t===undefined)return ''
  if(!hasClock(due))return dayHead(t,now)
  return midnight(t)?dayHead(t-1,now)+' '+(language()==='en'?clockOf(t-60_000):'24:00'):dayHead(t,now)+' '+clockOf(t)
}
/** part is the email's own word for the time of day and replaces the clock. */
export function dueWords(due:string|undefined,mode:DueMode='at',now=Date.now(),part?:string){
  const t=momentOf(due)
  if(t===undefined)return ''
  const day=dayWord(t,now),clock=hasClock(due)
  if(mode!=='from'&&endOf(due)!<now&&days(clock&&midnight(t)?t-1:t,now)<0)return pastWords(due,now)
  if(part)return language()==='en'?day+', '+part:day+part
  // Midnight closes the day before it, and "by today" is today.
  if(mode==='by'&&clock&&midnight(t))return tr('before {0}',inText(dayWord(t-1,now)+' '+(language()==='en'?clockOf(t-60_000):'24:00')))
  if(mode==='by'&&!clock&&days(t,now)===0)return day
  const text=clock?day+' '+clockOf(t):day
  return mode==='from'?tr('from {0}',ahead(inText(text))):mode==='by'?clock?tr('before {0}',inText(text)):tr('by {0}',inText(text)):text
}
/** When a date without a clock time is over. */
export function endOf(due:string|undefined){
  const t=momentOf(due)
  return t===undefined?undefined:hasClock(due)?t:calendarDay(t,1)-1
}
export function dayAndWeek(t:number){
  return formatTime(t,{month:'short',day:'numeric'})+(language()==='en'?', ':' ')+weekdayOf(t)
}
export const isToday=(t:number,now=Date.now())=>days(t,now)===0
/** Which column a dated task belongs to. Overdue work stays in Today. */
export function bucketOf(t:number|undefined,now:number):'today'|'week'|'later'|undefined{
  if(t===undefined)return
  return days(t,now)<=0?'today':weekOf(t)===weekOf(now)?'week':'later'
}
export const daysSince=(t:number,now=Date.now())=>Math.max(0,-days(t,now))
export const daysUntil=(t:number,now=Date.now())=>days(t,now)
/** Groups of a list: today, yesterday and everything before. */
export function ageOf(t:number,now:number):'today'|'yesterday'|'earlier'{
  const n=days(t,now)
  return n>=0?'today':n===-1?'yesterday':'earlier'
}
