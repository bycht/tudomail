import {now} from './clock.ts'
import {tr} from './i18n.ts'
import {toast} from './toast.ts'
import {useView,look,view} from './view.ts'
import {answered,finish as finishLetters,inbox,putBack as putBackLetters,saveBox,snooze as snoozeLetters,updateLetters,useData} from './store.ts'
import {bareSubject,moveLetter,type Letter,type Result} from './model.ts'
import {cancelInbox} from './inboxReminder.ts'
import {bump,change,dropBack,lift,raise,slip,stage,type Goal} from './stage.ts'
import {after,dropOld,markRead,opened,scope} from './nav.ts'
import {isDone,isPaper,isTalk,isTopicId,matterById,routeOf,talkById,within} from './lists.ts'
import {taskOf,tasksOn} from './board.ts'
import {spacedEnd} from './cards/words.ts'
import {inText,moment} from './when.ts'

// What can be done to letters, from a card, a line, the keyboard or a menu. Replied,
// paid or ticked all mean finished: the letter leaves the inbox for Done, and comes back
// by itself when the other side writes again.
const where=()=>{const s=look();return s.open?'side':s.place==='today'?'board':'rows'}
const listOf=(ids:string|readonly string[])=>typeof ids==='string'?[ids]:[...ids]
/** Lists that lose a letter as soon as it is finished. */
const sheds=()=>{const {from}=look();return ['do','wait','inbox','later','papers'].includes(from)||isTopicId(from)}

export function nameOf(id:string):string{
  const {box,now:t,view:s}=scope()
  if(isTopicId(id))return matterById(box,id)?.name||''
  if(isTalk(id))return talkById(box,id)?.name||''
  const l=box.letters.find(x=>x.id===id)
  if(!l)return ''
  if(isPaper(l)&&s.place==='papers')return l.from
  const onBoard=s.open?s.from==='do'||s.from==='wait':s.place==='today'
  return onBoard&&taskOf(l,t)?.title||bareSubject(l.subject)||tr('an email without a subject')
}
export const quote=(text:string)=>tr('“{0}”',text)

// A letter that is open gives way to the next one. Without one the list returns.
type Leave={next?:string,was?:string}
function giveWay(ids:readonly string[]):Leave{
  const s=look()
  return s.open&&ids.includes(s.open)?{next:after(ids),was:s.open}:{}
}
function moveOn({next,was}:Leave,mutate:()=>void){
  if(next!==undefined){
    change(()=>{
      mutate()
      view({...opened(next),old:was})
      markRead(scope().box.letters.filter(l=>l.id===next))
    },'step:1')
    dropOld()
  }else change(()=>{mutate();view({open:undefined,back:undefined,old:undefined,menu:undefined,popup:undefined,over:undefined})},'home:x')
}
function returnTo(was:string|undefined,mutate:()=>void,otherwise:string){
  const s=look()
  if(!was){change(mutate,otherwise);return}
  change(()=>{mutate();view({...opened(was),old:s.open!==was?s.open:undefined})},s.open===was?'':s.open?'step:-1':'open:'+was)
  if(s.open&&s.open!==was)dropOld()
}

/** A reply on its way. Only its own undo can bring the card back. */
export type Going={begin:()=>()=>void,undo:()=>void}
/** From a card. The card flies to Done, the next one moves up. Returns how it comes back. */
export function finishCard(id:string,how:string,{sent,result='Done',reply}:{sent?:boolean,result?:Result,reply?:Going}={}){
  const {box,now:t}=scope(),l=box.letters.find(x=>x.id===id)
  if(!l)return
  const task=tasksOn(box.letters,t).find(x=>x.id===id),title=task?.title||nameOf(id)
  const away=lift('card-'+id,'over')
  let undo=()=>{}
  const s=look(),leave=sheds()&&useData.getState().autoNext?giveWay([id]):{}
  const mutate=()=>{undo=reply?reply.begin():finishLetters([id],result,how)}
  if(s.open===id&&leave.next!==undefined)moveOn(leave,mutate)
  else change(()=>{mutate();view({menu:undefined,popup:undefined,...(s.open===id?{over:(s.from==='do'||s.from==='wait')&&after([id])===undefined}:{})})},'board:90')
  away()
  const back=()=>{
    const s=look(),board=!s.open&&s.place==='today'&&s.tab==='do'
    returnTo(leave.was,undo,s.place==='today'&&s.tab==='over'&&!s.open?'rows':'board')
    if(board&&!leave.was)dropBack('card-'+id,'over')
  }
  if(sent||reply)toast(tr('Replied to{0}: {1}',spacedEnd(l.folder==='sent'?l.toName||l.to||'':l.from),how),{icon:'PaperAirplane',undo:reply?.undo??back})
  else toast.success(tr('Finished {0}',quote(title)),{undo:back})
  return back
}

/** The reader knows the sender. Nothing from this address is doubted again. */
export function vouch(id:string){
  const box=inbox(),address=box.letters.find(l=>l.id===id)?.address.toLowerCase()
  if(!address)return
  change(()=>{
    updateLetters(box.letters.filter(l=>l.address.toLowerCase()===address).map(l=>l.id),{vouched:true})
    saveBox({...inbox(),trusted:[...(box.trusted||[]).filter(a=>a!==address),address],blocked:box.blocked?.filter(a=>a!==address)})
  },where())
}
/** Everything from this address goes to the trash, also what comes later. */
export function junk(id:string){
  const box=inbox(),address=box.letters.find(l=>l.id===id)?.address.toLowerCase()
  if(!address)return
  const ids=box.letters.filter(l=>l.folder==='inbox'&&l.address.toLowerCase()===address).map(l=>l.id),leave=giveWay(ids)
  let undo=()=>{}
  const mutate=()=>{
    const back=updateLetters(ids,l=>({...moveLetter(l,'trash'),trashed:now(),read:true})),before=inbox().blocked
    saveBox({...inbox(),blocked:[...(before||[]).filter(a=>a!==address),address]})
    undo=()=>{back();saveBox({...inbox(),blocked:before})}
  }
  const s=look()
  if(s.open&&ids.includes(s.open))moveOn({was:leave.was},mutate)
  else change(mutate,where())
  toast(tr('In the trash. This address goes there by itself from now on'),{icon:'ShieldExclamation',undo:()=>returnTo(leave.was,undo,where())})
}

export const canTick=(l:Letter)=>!isDone(l)&&l.folder!=='trash'&&(l.folder!=='sent'||!!l.followUp&&!l.followUp.replyId)
/** Tick off one or more lines. A person or a topic takes all of its letters along. */
export function tick(input:string|readonly string[]){
  const ids=listOf(input),s=look(),{box,now:t}=scope()
  if(!ids.length)return
  const letters=[...new Map(ids.flatMap(id=>within(box,id,t)).map(l=>[l.id,l])).values()].filter(canTick)
  if(!letters.length)return
  const [id]=ids,how=tr('ticked off by you')
  if(ids.length===1&&letters.length===1&&letters[0].id===id&&taskOf(letters[0],t)&&(s.open===id?sheds():!s.open&&s.place==='today')){
    finishCard(id,how)
    return
  }
  const all=letters.map(l=>l.id),name=nameOf(id)
  let undo=()=>{}
  const mutate=()=>{undo=finishLetters(all,'Done',how)}
  const leave=s.open&&ids.includes(s.open)&&sheds()?giveWay(ids):{}
  const say=ids.length>1?tr('Finished {0} emails',ids.length):all.length>1?tr('Finished {0}, {1} emails',quote(name),all.length):tr('Finished {0}',quote(name))
  const back=()=>returnTo(leave.was,undo,where()==='board'?'board':where()+':back')
  if(s.open&&ids.includes(s.open)){
    if(sheds())moveOn(leave,mutate)
    else change(()=>{mutate();view({menu:undefined})})
  }else if(s.place==='star'&&!s.open)change(()=>{mutate();view({picked:[],menu:undefined})})
  else{
    view({picked:[],menu:undefined})
    slip(ids,()=>{change(mutate,where());bump()},true)
  }
  if(s.open&&ids.includes(s.open)||s.place==='star'&&!s.open)setTimeout(bump,300)
  toast.success(say,{undo:back})
}
/** Out of Done. The card returns as well, unless the answer already went out. */
export function putBack(input:string|readonly string[]){
  const s=look(),{box}=scope(),ids=listOf(input)
  const letters=box.letters.filter(l=>ids.includes(l.id)&&isDone(l))
  if(!letters.length)return
  const all=letters.map(l=>l.id),here=s.from==='done'||s.from==='over'
  let undo=()=>{}
  const mutate=()=>{undo=putBackLetters(all)}
  const opens=!!s.open&&all.includes(s.open),leave=opens&&here?giveWay(all):{}
  const card=letters.length===1&&!answered(letters[0])&&!!taskOf({...letters[0],folder:'inbox',result:undefined,finished:undefined},now())
  const back=()=>returnTo(leave.was,undo,where()==='board'?'board':where()+':back')
  if(opens&&here)moveOn(leave,mutate)
  else if(opens)change(()=>{mutate();view({menu:undefined,over:undefined})})
  else{
    view({picked:[],menu:undefined})
    slip(all,()=>change(mutate,where()==='board'?'rows':where()))
  }
  const paper=letters.length===1&&isPaper(letters[0])&&routeOf(letters[0],box)==='brief'
  toast(letters.length>1?tr('Put back {0} emails',letters.length):card?tr('Back on Today'):paper?tr('Back in Subscriptions'):tr('Back in the inbox'),{icon:card?'CheckCircle':paper?'BookOpen':'Inbox',undo:back})
}

const pinnable=()=>{const s=look();return s.place==='inbox'&&(!s.open||s.from==='inbox'&&!s.back)}
export const canPin=(id:string)=>pinnable()&&within(scope().box,id,now()).some(l=>l.folder==='inbox')
export const isPinned=(id:string)=>within(scope().box,id,now()).some(l=>l.pinned!==undefined)
export function pin(id:string){
  if(!canPin(id))return
  const {box,now:t}=scope(),on=isPinned(id),name=nameOf(id)
  const ids=within(box,id,t).filter(l=>on?l.pinned!==undefined:l.folder==='inbox').map(l=>l.id)
  let undo=()=>{}
  change(()=>{undo=updateLetters(on?ids:ids.slice(0,1),{pinned:on?undefined:now()});view({menu:undefined})},where()==='board'?'rows':where())
  raise(id)
  toast(on?tr('Unpinned {0}',quote(name)):tr('Pinned {0}',quote(name)),{icon:on?'BarsArrowDown':'BarsArrowUp',undo:()=>{change(undo,where()==='board'?'rows':where());raise(id)}})
}
/** A line counts as new when anything behind it is. */
export const isNew=(id:string)=>{
  const {box,now:t}=scope()
  return within(box,id,t).some(l=>!l.read&&l.folder!=='sent')
}
export function toggleRead(input:string|readonly string[]){
  const ids=listOf(input),{box,now:t}=scope()
  const letters=ids.flatMap(id=>within(box,id,t)).filter(l=>l.folder!=='sent')
  if(!letters.length)return
  const fresh=letters.some(l=>!l.read)
  const undo=updateLetters((fresh||ids.length>1?letters:letters.slice(0,1)).map(l=>l.id),{read:fresh})
  view({picked:[],menu:undefined})
  const text=ids.length>1?fresh?tr('Marked {0} emails as read',ids.length):tr('Marked {0} emails as unread',ids.length):fresh?tr('Marked as read'):tr('Marked as unread')
  toast(text,{icon:fresh?'EnvelopeOpen':'Envelope',undo:()=>change(undo)})
}
export function readAll(ids:string[],papers=false){
  const undo=updateLetters(ids,{read:true})
  view({menu:undefined})
  toast(tr('Everything is marked as read'),{icon:papers?'BookOpen':'EnvelopeOpen',undo:()=>change(undo)})
}
export function star(id:string){
  const l=scope().box.letters.find(x=>x.id===id)
  if(!l)return
  const s=look()
  change(()=>{updateLetters([id],{star:!l.star})},s.place==='star'&&!s.open?'rows':'')
}
/** Put off until a moment. It comes back to Today by itself. */
export function later(input:string|readonly string[],when:number,words?:string){
  const ids=listOf(input),s=look(),{box,now:t}=scope()
  const letters=ids.flatMap(id=>within(box,id,t)),all=letters.map(l=>l.id)
  if(!all.length)return
  const card=ids.length===1&&!!stage()?.querySelector(`[data-f="${CSS.escape('card-'+ids[0])}"]`)
  const away=card?lift('card-'+ids[0],'later'):()=>{}
  let undo=()=>{}
  const mutate=()=>{undo=snoozeLetters(all,when)}
  const leave=giveWay(ids),at=words||inText(moment(when,t))
  const board=!s.open&&s.place==='today'
  if(leave.was)moveOn(leave,mutate)
  else if(card)change(()=>{mutate();view({menu:undefined,popup:undefined,picked:[]})},'board:90')
  else{view({menu:undefined,popup:undefined,picked:[]});slip(ids,()=>change(mutate,where()))}
  away()
  toast(ids.length>1?tr('{0} emails, back {1}',ids.length,at):tr('Back {0}',at),{icon:'Clock',undo:()=>{
    returnTo(leave.was,undo,look().open?'side:back':card?'board':'rows:back')
    if(board&&card)dropBack('card-'+ids[0],'later')
  }})
}
export function wakeNow(id:string){
  const undo0=(run:()=>void)=>change(run,look().open?'':'rows:back')
  let undo=()=>{}
  const run=()=>{undo=updateLetters([id],l=>({...cancelInbox(l),later:undefined,putOff:undefined}))}
  if(look().open)change(run)
  else slip([id],()=>change(run,'rows'))
  toast.success(tr('Back on Today'),{undo:()=>undo0(undo)})
}
/** Delete. Stays in Trash for 30 days. */
export function trash(input:string|readonly string[]){
  const ids=listOf(input),{box,now:t}=scope()
  const all=[...new Set(ids.flatMap(id=>within(box,id,t)).map(l=>l.id))]
  if(!all.length)return
  const name=nameOf(ids[0]),leave=giveWay(ids)
  let undo=()=>{}
  const mutate=()=>{undo=updateLetters(all,l=>({...moveLetter(l,'trash'),trashed:now(),pinned:undefined}))}
  if(leave.was)moveOn(leave,mutate)
  else{view({picked:[],menu:undefined});slip(ids,()=>change(mutate,where()))}
  toast(ids.length>1?tr('Deleted {0} emails',ids.length):tr('Deleted {0}',quote(name)),{icon:'Trash',undo:()=>returnTo(leave.was,undo,where()==='board'?'board':where()+':back')})
}
export function recover(id:string){
  let undo=()=>{}
  const l=scope().box.letters.find(x=>x.id===id)
  const mutate=()=>{undo=updateLetters([id],x=>({...moveLetter(x,'restore'),trashed:undefined}))}
  if(look().open===id)moveOn(giveWay([id]),mutate)
  else slip([id],()=>change(mutate,'rows'))
  toast(l?.previous==='archive'?tr('Back in Done'):tr('Back in the inbox'),{icon:'Inbox',undo:()=>change(undo,'rows:back')})
}
/** Put a letter without a card on Today, or take it off again. */
export function addToday(id:string){
  const l=scope().box.letters.find(x=>x.id===id)
  if(!l)return
  const on=l.added!==undefined
  change(()=>{updateLetters([id],{added:on?undefined:now(),...(on?{cast:undefined}:{})});view({menu:undefined})},'board')
  toast.success(on?tr('Taken off Today'):tr('Added to Today'))
}
/** Nothing of this is needed while the reader is writing. */
export const busy=()=>{const s=useView.getState();return !!(s.pen||s.settings||s.join||s.ask||s.panel)}
export type {Goal}
