import type {ChangeEvent,MouseEvent as MouseDown} from 'react'
import {look,view} from './view.ts'
import {scope} from './nav.ts'
import {groupsOf,subscriptions,type Subscription} from './lists.ts'
import {hasQuit} from './quit.ts'

/** Subscriptions that still come. There is nothing left to do for the others. */
export const openSubs=(subs:Subscription[])=>subs.filter(s=>!hasQuit(s.letters)).map(s=>s.key)
/** Everything on this page that can be selected: the emails of a list, or the subscriptions. */
export function selectable():string[]{
  const {open,place,sub,mode}=look(),at=scope()
  if(open)return []
  if(place==='papers')return sub==='manage'?openSubs(subscriptions(at.box)):[]
  return place==='inbox'&&mode==='list'||place==='star'||place==='done'?groupsOf(at).flatMap(g=>g.ids):[]
}
export function selectAll(){
  const ids=selectable()
  if(ids.length)view({[look().place==='papers'?'chosen':'picked']:ids,menu:undefined})
  return ids.length>0
}
let last=''
/** One line on or off. With Shift, everything between it and the one before. */
export function pick(id:string,range=false){
  const {place,picked,chosen}=look(),papers=place==='papers',now=papers?chosen:picked,all=selectable(),a=all.indexOf(last),b=all.indexOf(id)
  const ids=range&&a>=0&&b>=0?[...new Set([...now,...all.slice(Math.min(a,b),Math.max(a,b)+1)])]:now.includes(id)?now.filter(x=>x!==id):[...now,id]
  last=id
  view(papers?{chosen:ids}:{picked:ids})
}
/** For the checkboxes of a list. Shift would otherwise select the text in between. */
export const pickable=(id:string)=>({
  onChange:(e:ChangeEvent<HTMLInputElement>)=>pick(id,(e.nativeEvent as MouseEvent).shiftKey),
  onMouseDown:(e:MouseDown)=>{if(e.shiftKey)e.preventDefault()},
})
