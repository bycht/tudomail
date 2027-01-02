import {tr} from '../i18n.ts'
import {makeDraft,type Draft,type Inbox,type Letter} from '../model.ts'
import type {Attachment} from '../mailAccounts.ts'
import type {Task} from '../board.ts'
import {beginReply,dropDraft,inbox,saveDraft} from '../store.ts'
import {queueDelivery,takeBack} from '../delivery.ts'
import {exitFor,openInMailApp} from '../outgoing.ts'
import {finishCard} from '../done.ts'
import {setWriting} from '../view.ts'
import {toast} from '../toast.ts'
import {mailProblem} from '../sync.ts'
import {spacedEnd} from './words.ts'
import {blank,cardState,dropCard,setCard,type CardState} from './state.ts'

// Sending from a card. The card leaves at once. When the message is taken back or could
// not be sent, the card returns with every word still in it.
const ids=new Map<string,string>()
/** The same draft for one card, so a second attempt never sends twice. */
export function draftFor(task:Task,text:string,s:CardState):Draft{
  const parent=task.letter,box=inbox()
  const saved=box.drafts.find(d=>d.parent===parent.id)
  const draft=saved??makeDraft(parent)
  if(!ids.has(parent.id)||saved)ids.set(parent.id,draft.id)
  const files=(s.v.files||[]).filter((f):f is Attachment=>!!f)
  return {...draft,id:ids.get(parent.id)!,text,followDays:s.bell?3:undefined,...(files.length?{files}:{files:undefined})}
}
/** A reply that was being written before the app was closed. */
const held=new WeakMap<Draft,CardState>()
export function heldReply(box:Inbox,id:string):CardState{
  const draft=box.drafts.find(d=>d.parent===id&&d.text.trim())
  if(!draft)return blank
  let state=held.get(draft)
  if(!state)held.set(draft,state={...blank,ai:false,kept:{pick:'',text:draft.text},...(draft.failed?{bad:draft.failed}:{})})
  return state
}
/** Words the reader typed survive a restart as a draft of this letter. Nothing typed leaves nothing behind. */
export function keepReply(task:Task,text:string){
  const draft=draftFor(task,text,cardState(task.id))
  if(text.trim())saveDraft(draft)
  else if(inbox().drafts.some(d=>d.id===draft.id))dropDraft(draft.id)
}
type Outgoing={task:Task,letter:Letter,text:string,authored?:{text:string,language:string},how:string,bell:boolean,files:Attachment[],typed:string}
export function sendReply({task,letter,text,authored,how,typed}:Outgoing){
  const id=task.id,s=cardState(id)
  const parent=inbox().letters.find(l=>l.id===letter.id)||letter
  const draft={...draftFor(task,text,s),text}
  const exit=exitFor(draft,parent)
  if(exit.way==='stuck'){setCard(id,{bad:mailProblem('account')});return}
  if(exit.way==='app'){
    void openInMailApp(draft).then(ok=>{
      if(!ok)return
      saveDraft({...draft,text:typed})
      setWriting(id,false)
      setCard(id,{phase:'away',away:{host:tr('your mail program'),done:tr('I sent it'),how}})
    })
    return
  }
  const mail=exit.way==='mail'?exit:undefined
  let comeBack=()=>{}
  setWriting(id,false)
  setCard(id,{phase:'ask',bad:undefined,kept:undefined})
  void queueDelivery(draft,parent,()=>{},mail?.sender,mail?.owner,authored,{how,
    begin:()=>{
      let revert=()=>{}
      comeBack=finishCard(id,how,{reply:{begin:()=>revert=beginReply(parent.id,draft.id,how),undo:()=>{if(!takeBack(draft.id))toast(tr('Too late to take back, it has been sent'),{icon:'PaperAirplane'})}}})||comeBack
      return ()=>revert()
    },
    back:(outcome,_,problem)=>{
      setCard(id,{phase:'write',pick:s.pick,text:s.text,original:s.original,ai:s.ai,bad:problem&&mailProblem(problem)})
      setWriting(id,true)
      comeBack()
      if(outcome==='failed')toast.error(tr('The reply to{0} was not sent',spacedEnd(letter.from)),{action:{label:tr('Send again'),onClick:()=>sendReply({task,letter,text,authored,how,bell:s.bell,files:[],typed})}})
    },
  }).then(outcome=>{if(outcome==='sent')dropCard(id)})
}
