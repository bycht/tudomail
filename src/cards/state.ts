import {create} from 'zustand'
import type {Attachment} from '../mailAccounts.ts'

// What the reader is in the middle of on a card. It survives a change of place, so a card
// looks the same on Today and next to its letter. Words typed here are saved as a draft too.
export type Phase='ask'|'write'|'away'|'sure'|'busy'|'stuck'
export type Sure={text:string,ok:string,bad?:boolean}
export type Away={host:string,done:string,how?:string,then?:Partial<Choices>}
/** Nothing outside answered: the browser did not open, or the calendar did not take the days. */
export type Stuck={what:'web',url:string,away:Away}|{what:'calendar',days?:number}
export type Choices={
  hour?:number
  n?:number
  picked?:string
  values?:Record<number,string>
  ticks?:boolean[]
  order?:number[]
  evening?:number
  plan?:boolean
  alarm?:boolean
  zoom?:boolean
  copied?:string
  /** Entries that were saved to the calendar. */
  saved?:boolean[]
  files?:(Attachment|undefined)[]
}
export type CardState={
  phase:Phase
  pick:string
  text:string
  original?:string
  /** The words are still the assistant's. */
  ai:boolean
  bell:boolean
  kept?:{pick:string,text:string}
  bad?:string
  sure?:Sure
  away?:Away
  busy?:string
  stuck?:Stuck
  v:Choices
}
export const blank:CardState={phase:'ask',pick:'',text:'',ai:true,bell:false,v:{}}
export const useCards=create<Record<string,CardState>>(()=>({}))
export const cardState=(id:string)=>useCards.getState()[id]??blank
export function setCard(id:string,patch:Partial<CardState>){
  useCards.setState(s=>({[id]:{...(s[id]??blank),...patch}}))
}
export function dropCard(id:string){
  const {[id]:_,...rest}=useCards.getState()
  useCards.setState(rest,true)
}
