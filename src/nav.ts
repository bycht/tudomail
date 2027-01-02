import {now} from './clock.ts'
import {pref,shownInbox,updateLetters,useData,useSample} from './store.ts'
import {useMail} from './sync.ts'
import {look,rememberMode,settled,view,type Origin,type Place,type Tab} from './view.ts'
import {beat} from './design/motion.ts'
import {change,forgetScroll,keepScroll} from './stage.ts'
import {deckOf,flowOf,isTalk,isTopicId,matterById,talkById,type Scope} from './lists.ts'
import {isWait,taskOf,tasksOn} from './board.ts'
import type {InboxMode} from './inboxMode.ts'
import type {Letter} from './model.ts'

// Moving between places. Every step is also a small change of scene.
export const scope=():Scope=>({box:shownInbox(),now:now(),view:look()})
export function markRead(letters:(Letter|undefined)[]){
  const ids=letters.filter((l):l is Letter=>!!l&&!l.read&&l.folder!=='sent').map(l=>l.id)
  if(ids.length)updateLetters(ids,{read:true})
}
export const lettersOf=(id:string):Letter[]=>{
  const {box}=scope()
  if(isTalk(id))return talkById(box,id)?.letters||[]
  const l=box.letters.find(x=>x.id===id)
  return l?[l]:[]
}
let leaving:ReturnType<typeof setTimeout>|undefined
/** The page on its way out is only needed while it moves. */
export function dropOld(){
  clearTimeout(leaving)
  leaving=setTimeout(()=>{if(look().old!==undefined)view({old:undefined})},beat.page.duration)
}
export const opened=(id:string)=>({open:id,menu:undefined,popup:undefined,side:undefined,tool:undefined,note:undefined,find:undefined,
  over:undefined,back:undefined,file:undefined,person:undefined})

export function open(id:string,from?:Origin){
  const s=look()
  if(isTopicId(id)){
    const {box}=scope(),matter=matterById(box,id)
    const first=matter?.letters.find(l=>l.folder==='inbox')??matter?.letters[0]
    if(!first)return
    open(first.id,id as Origin)
    return
  }
  if(s.open===id)return
  if(!s.open)keepScroll()
  const list=flowOf(scope()),step=list.indexOf(id)<list.indexOf(s.open??'')?-1:1
  change(()=>{
    view({...opened(id),from:from??s.from,old:s.open})
    markRead(lettersOf(id))
  },s.open?'step:'+step:'open:'+id)
  if(s.open)dropOld()
}
/** From one letter to its whole conversation, and back with Escape. */
export function openTalk(key:string){
  const s=look()
  change(()=>{
    view({...opened('@'+key),back:s.open,old:s.open})
    markRead(lettersOf('@'+key))
  },s.open?'step:1':'open:@'+key)
  dropOld()
}
export function home(){
  const s=look()
  if(!s.open)return
  if(s.back){
    change(()=>view({...opened(s.back!),old:s.open}),'step:-1')
    dropOld()
    return
  }
  change(()=>view({...settled,...(s.place==='today'&&(s.from==='do'||s.from==='wait')?{tab:s.from}:{})}),'home:'+s.open)
}
export function go(place:Place){
  const s=look()
  if(s.place===place&&!s.open){view({side:undefined});return}
  forgetScroll()
  change(()=>view({...settled,place,find:undefined,only:undefined,mailbox:undefined,limit:80,from:place==='today'?'do':place,
    ...(place==='today'?{tab:'do' as const}:{})}),s.place===place?'home:x':'view')
}
const tabs:Tab[]=['do','wait','over']
export function showTab(tab:Tab){
  const s=look()
  if(s.tab!==tab)change(()=>view({tab,from:tab,menu:undefined}),'tab:'+(tabs.indexOf(tab)>tabs.indexOf(s.tab)?1:-1))
}
const modes:InboxMode[]=['list','topics','people']
export function showMode(mode:InboxMode){
  const s=look()
  if(s.mode===mode)return
  change(()=>{view({mode,picked:[]});rememberMode(mode)},'tab:'+(modes.indexOf(mode)>modes.indexOf(s.mode)?1:-1))
}
export function step(d:1|-1){
  const s=look()
  if(!s.open)return
  const list=flowOf(scope()),next=list[list.indexOf(s.open)+d]
  if(next)open(next)
}
/** The letter that follows when these leave the list. */
export function after(ids:readonly string[]){
  const s=look(),list=flowOf(scope()),i=list.indexOf(s.back??s.open??'')
  return [...list.slice(i+1),...list.slice(0,Math.max(0,i))].find(id=>!ids.includes(id))
}
/** Open a letter from anywhere, in the place where it lives now. */
export function reveal(id:string){
  const {box,now:t}=scope(),l=box.letters.find(x=>x.id===id)
  if(!l)return
  const task=tasksOn(box.letters,t).find(x=>x.id===id)??taskOf(l,t)
  const onBoard=task&&l.folder==='inbox'&&!l.result&&!(l.later&&l.later>t)||l.folder==='sent'&&!!task
  const place:Place=onBoard?'today':l.folder==='sent'?'sent':l.folder==='trash'?'trash':l.folder==='archive'?'done':
    l.later&&l.later>t?'later':l.kind==='newsletter'?'papers':'inbox'
  const tab:Tab=task&&isWait(task)?'wait':'do'
  view({...settled,find:undefined,settings:undefined,place,tab,from:place==='today'?tab:place,mode:place==='inbox'?'list':look().mode,only:undefined,mailbox:undefined})
  open(id)
}
/** The demo and the connected mailbox never mix. */
export function showSample(on:boolean){
  change(()=>{
    useSample(on)
    if(on)pref({welcomed:true})
    view({...settled,place:'today',tab:'do',from:'do',welcome:!on&&!useData.getState().local.letters.length&&!useMail.getState().accounts.length,settings:undefined,now:now(),find:undefined,mailbox:undefined,only:undefined})
  },'view')
}
export const inSample=()=>useData.getState().box==='demo'
export const deck=()=>deckOf(scope())
