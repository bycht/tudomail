import {tr} from './i18n.ts'
import type {Inbox,Letter} from './model.ts'
import {sourceKey} from './model.ts'

// What is known about a subscription from the issues that are here.
export type Habit={rate:string,
  /** The last eight issues, oldest first. */
  opened:boolean[],read:number}
const habits=new WeakMap<Letter[],Map<string,Habit>>()
export function habitOf(box:Inbox,key:string):Habit{
  let known=habits.get(box.letters)
  if(!known)habits.set(box.letters,known=new Map())
  let habit=known.get(key)
  if(!habit){
    const all=box.letters.filter(l=>l.kind==='newsletter'&&l.folder!=='sent'&&sourceKey(l)===key).sort((a,b)=>a.time-b.time),past=all.find(l=>l.past)?.past
    const opened=past?[...past.opened]:all.slice(-8).map(l=>!!l.read)
    habit={rate:past?.rate??rateOf(all.map(l=>l.time)),opened,read:opened.filter(Boolean).length}
    known.set(key,habit)
  }
  return habit
}
/** The middle gap between issues, in words. */
function rateOf(times:number[]){
  const gaps=times.slice(1).map((t,i)=>(t-times[i])/86400_000).filter(d=>d>.2).sort((a,b)=>a-b)
  if(gaps.length<2)return tr('now and then')
  const middle=gaps[gaps.length>>1]
  return middle<1.6?tr('every day'):middle<5?tr('several a week'):middle<10?tr('every week'):middle<20?tr('every two weeks'):middle<45?tr('every month'):tr('now and then')
}
/** Hardly ever opened, as far as eight issues can tell. */
export const isIdle=(h:Habit)=>h.opened.length>=6&&h.read<2
