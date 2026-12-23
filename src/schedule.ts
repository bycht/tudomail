import { hour,minute,pad } from './model.ts'

export function calendarDay(time:number,offset=0){
  const d=new Date(time)
  return +new Date(d.getFullYear(),d.getMonth(),d.getDate()+offset)
}
export function monthOf(time:number,offset=0){
  const d=new Date(time)
  return +new Date(d.getFullYear(),d.getMonth()+offset,1)
}
export function shiftMonth(time:number,offset:number){
  const month=monthOf(time,offset)
  const max=new Date(calendarDay(monthOf(month,1),-1)).getDate()
  return calendarDay(month,Math.min(max,new Date(time).getDate())-1)
}
export function monthGrid(month:number,monday:boolean){
  const first=monthOf(month)
  const lead=(new Date(first).getDay()+(monday?6:0))%7
  return Array.from({length:42},(_,i)=>calendarDay(first,i-lead))
}
export function presets(now:number){
  const next=new Date(calendarDay(now,1))
  next.setHours(9,0,0,0)
  const monday=new Date(+next)
  monday.setDate(next.getDate()+(8-next.getDay())%7)
  if(+monday===+next)monday.setHours(14)
  return [now+hour,+next,+monday] as const
}
export function defaultReminder(now:number,existing?:number){
  if(existing&&Math.floor(existing/minute)*minute>now)return existing
  const d=new Date(now+hour)
  d.setMinutes(Math.ceil(d.getMinutes()/15)*15,0,0)
  return calendarDay(+d)===calendarDay(now)?+d:presets(now)[1]
}
export function timeFields(time:number,ampm:boolean){
  const d=new Date(time)
  return {h:pad(ampm?(d.getHours()%12||12):d.getHours()),m:pad(d.getMinutes()),pm:d.getHours()>=12}
}
export type TimeFields=ReturnType<typeof timeFields>
export function atTime(day:number,t:TimeFields,ampm:boolean){
  if(!/^\d{1,2}$/.test(t.h)||!/^\d{1,2}$/.test(t.m)||+t.m>59)return NaN
  if(ampm?(+t.h<1||+t.h>12):+t.h>23)return NaN
  const h=ampm?+t.h%12+(t.pm?12:0):+t.h
  const d=new Date(day)
  d.setHours(h,+t.m,0,0)
  // Clocks can skip part of a day at the start of daylight saving time.
  return d.getHours()===h&&d.getMinutes()===+t.m&&calendarDay(+d)===calendarDay(day)?+d:NaN
}
export function stepTime(t:TimeFields,part:'h'|'m',direction:number,ampm:boolean){
  if(part==='m')return {...t,m:pad(((+t.m||0)+60+direction*5)%60)}
  const h=ampm?(+t.h%12+(t.pm?12:0)):+t.h
  const next=(h+24+direction)%24
  return {...t,h:pad(ampm?(next%12||12):next),pm:next>=12}
}
export function parseClock(raw:string,ampm:boolean){
  const match=raw.trim().match(/^(\d{1,2})\s*[:：]\s*(\d{2})\s*(am|pm)?$/i)
  if(!match)return
  let h=+match[1]
  if(+match[2]>59||h>23||match[3]&&(!h||h>12))return
  if(match[3])h=h%12+(match[3].toLowerCase()==='pm'?12:0)
  return {h:pad(ampm?(h%12||12):h),m:match[2],pm:h>=12}
}
