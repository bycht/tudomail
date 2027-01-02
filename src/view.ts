import {create} from 'zustand'
import {inbox,pref,useData} from './store.ts'
import type {Draft} from './model.ts'
import type {InboxMode} from './inboxMode.ts'

// Where the reader is. Every place has two levels only: a list, and one thing opened from it.
export const places=['today','inbox','papers','later','star','done','sent','drafts','trash'] as const
export type Place=typeof places[number]
export type Tab='do'|'wait'|'over'
/** The list a letter was opened from. It fills the left column while reading. */
export type Origin=Tab|Exclude<Place,'today'>|`topic:${string}`
export type Only='unread'|'task'|'file'
export type SettingsPart='box'|'look'|'read'|'reply'|'ai'|'bell'|'keys'|'about'
export type MenuItem={label:string,sub?:string,icon?:import('./design/icons.tsx').IconName,kbd?:string,on?:boolean,bad?:boolean,stay?:boolean,go:()=>void}|{rule:true}|{head:string}
export type Anchor={x:number,y:number,w:number,h:number}
export type Menu={items:MenuItem[],at:Anchor,width:number,name:string,owner?:string,leaving?:boolean}
export type Ask={title:string,text:string,yes:string,no?:string,go:()=>void}
/** partial: addresses the server sent back. behind: the message that was open before this one. */
export type Pen={draft:Draft,partial?:string[],behind?:Draft}
/** Small panels that grow out of a button. */
export type Popup={kind:'when',at:Anchor,title:string,ok?:string,value?:number,go:(time:number)=>void}|
  {kind:'kind',at:Anchor,id:string}|{kind:'link',at:Anchor,url:string,text:string}|{kind:'calendar',at:Anchor,id:string}
export type Panel={kind:'name'|'merge'|'split',key:string}|{kind:'face',key:string,name:string}
export type Join={id?:string,service?:string,address?:string,alias?:string,why?:'login'|'outgoing'}

export type View={
  now:number
  ready:boolean
  place:Place
  tab:Tab
  mode:InboxMode
  sub:'brief'|'manage'
  /** A letter id, or '@' and the key of a conversation. */
  open?:string
  from:Origin
  /** The letter a conversation was opened from. */
  back?:string
  /** The page on its way out. */
  old?:string
  /** Nothing is left of the list the open letter came from. */
  over?:boolean
  talkTopic?:string
  picked:string[]
  chosen:string[]
  mailbox?:string
  only?:Only
  limit:number
  welcome:boolean
  menu?:Menu
  popup?:Popup
  panel?:Panel
  person?:boolean
  ask?:Ask
  pen?:Pen
  /** Replies being written on a card or in the quick field. The assistant leaves these letters alone. */
  writing:readonly string[]
  find?:{query:string,hit:number}
  file?:{id:string,index:number}
  settings?:SettingsPart
  /** The mailbox that is open inside the settings. */
  mailboxOpen?:string
  /** An address to send from: a new one for a mailbox, or an existing one. */
  alias?:{account:string,id?:string}
  join?:Join
  ai?:boolean
  /** Where the connection starts when the way was already picked. */
  aiStep?:'plan'|'key'
  drop?:File[]
  /** A file is being dragged over the window. */
  dragging?:boolean
  /** The window wants to close while mail is on its way. */
  halt?:boolean
  tool?:string
  note?:string
  side?:boolean
  dock:boolean
  rescue?:string
  /** Notices that were read, and a draft that survived a crash as back:id. */
  notes:readonly string[]
  /** Show every card of a full column. */
  crowded?:boolean
}
export const useView=create<View>(()=>({now:Date.now(),ready:false,place:'today',tab:'do',mode:'list',sub:'brief',from:'do',
  picked:[],chosen:[],limit:80,welcome:false,writing:[],dock:true,notes:[]}))
export const view=useView.setState
export const look=useView.getState

/** Everything a change of place puts away. */
export const settled={open:undefined,back:undefined,old:undefined,over:undefined,talkTopic:undefined,picked:[] as string[],chosen:[] as string[],
  menu:undefined,popup:undefined,panel:undefined,person:undefined,tool:undefined,note:undefined,file:undefined,side:undefined} satisfies Partial<View>
export function start(welcome:boolean){
  view({ready:true,welcome,mode:useData.getState().inboxMode})
}
// Only the switcher changes the saved preference. Following a letter into its
// conversation is a detour.
export function rememberMode(mode:InboxMode){
  if(useData.getState().inboxMode!==mode)pref({inboxMode:mode})
}
export function setWriting(id:string,on:boolean){
  const {writing}=look()
  if(writing.includes(id)===on)return
  view({writing:on?[...writing,id]:writing.filter(x=>x!==id)})
}
export const isWriting=(id:string)=>{
  const {writing,pen}=look()
  return writing.includes(id)||pen?.draft.parent===id
}
// Undo can arrive while the next message is being written. The cancelled one comes first,
// the other waits behind it with its latest words.
export function openPen(draft:Draft,partial?:string[]){
  const {pen}=look(),behind=pen&&pen.draft.id!==draft.id?latest(pen.draft):pen?.behind
  view({pen:{draft:latest(draft),partial,behind},find:undefined,menu:undefined,side:undefined})
}
export function closePen(){
  const behind=look().pen?.behind
  view({pen:behind&&inbox().drafts.some(d=>d.id===behind.id)?{draft:latest(behind)}:undefined})
}
const latest=(draft:Draft)=>{
  const saved=inbox().drafts.find(d=>d.id===draft.id)
  return saved&&saved.time>draft.time?saved:draft
}
