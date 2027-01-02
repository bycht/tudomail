import {toast} from './toast.ts'
import {tr} from './i18n.ts'
import type {Draft,Letter} from './model.ts'
import {recordDelivery,type Sender} from './mailAccounts.ts'
import {beginReply,canSave,persisted,pref,profileName,saveDraft,sendDemo,useData} from './store.ts'
import {look,openPen} from './view.ts'
import {mailProblem,useMail} from './sync.ts'
import {createSendWindow} from './sendWindow.ts'
import {referencesFor} from './threadHeaders.ts'
import {holdTimes} from './prefs.ts'
import type {MailProblem} from './mailAccounts.ts'

type Outcome='sent'|'undone'|'failed'
export type Sending={
  /** What the reader picked. Shown in Done, where the answered letter goes right away. */
  how?:string
  /** Finishes the answered letter in the caller's own way and returns how to take that back. */
  begin?:()=>()=>void
  /** Brings the letter back on screen. Without it the draft opens again after an undo. */
  back?:(outcome:'undone'|'failed',revert:()=>void,problem?:MailProblem)=>void
}
const local=createSendWindow(id=>settle(id))
const undos=new Map<string,()=>void>()
const publish=()=>{
  const last=[...undos.keys()].at(-1)
  useMail.setState({undoSend:last===undefined?undefined:undos.get(last)})
}
function settle(id:string){undos.delete(id);publish()}
/** False when the message has already left. */
export function takeBack(id:string){
  const undo=undos.get(id)
  undo?.()
  return !!undo
}

// A pending message is still a draft. No sent copy or follow-up exists until
// acceptance. Closing a composer, visiting Chats or switching folders cannot
// dispatch it twice. There is never an automatic retry after restart.
export async function queueDelivery(draft:Draft,parent:Letter|undefined,end:()=>void,sender?:Sender,owner?:string,authored?:Letter['authored'],{how,begin,back}:Sending={}):Promise<Outcome>{
  const {outbox}=useMail.getState()
  if(outbox.includes(draft.id))return 'failed'
  const {box,hold}=useData.getState()
  const client=box==='local'?window.breeze?.mail:undefined
  if(box==='local'&&(!sender||!client))return 'failed'
  const outgoing={...draft,accountId:sender?.id,failed:undefined,sendAt:undefined}
  // Keep the writer's version until acceptance, including during the undo window.
  // Only the exact outgoing body is passed to the mail transport.
  saveDraft(authored?{...outgoing,text:authored.text}:outgoing)
  useMail.setState(s=>({outbox:[...s.outbox,draft.id]}))
  const delay=holdTimes[hold]
  const undo=()=>{
    if(client?.undoSend)void client.undoSend(draft.id).catch(()=>toast.error(mailProblem('uncertain')))
    else local.cancel(draft.id)
  }
  let revert:(()=>void)|undefined
  const mark=(failed?:string)=>pref(s=>({[box]:{...s[box],drafts:s[box].drafts.map(d=>d.id===draft.id?{...d,failed}:d)}}))
  function giveBack(outcome:'undone'|'failed',problem?:MailProblem):Outcome{
    if(problem)mark(mailProblem(problem))
    if(back){back(outcome,()=>revert?.(),problem);return outcome}
    revert?.()
    const current=useData.getState()[box].drafts.find(d=>d.id===draft.id)
    if(current&&outcome==='undone'&&useData.getState().box===box)openPen(current)
    return outcome
  }
  try{
    await persisted()
    if(!canSave()){toast.error(mailProblem('storage'));return giveBack('failed')}
    if(useData.getState().box!==box)return 'failed'
    revert=begin?.()??(parent?beginReply(parent.id,draft.id,how||tr('Replied')):undefined)
    end()
    undos.set(draft.id,undo)
    publish()
    // The desktop process holds the real delivery. The demo and older
    // bridges use an equivalent local timer and never bypass the grace period.
    if(!client?.undoSend&&!await local.wait(draft.id,delay))return giveBack('undone')
    if(box==='demo'){sendDemo(outgoing,authored);return 'sent'}
    const result=await client!.send({id:draft.id,accountId:sender!.id,to:draft.to,cc:draft.cc,bcc:draft.bcc,hold:delay,...(profileName()&&useMail.getState().accounts.some(a=>a.id===sender!.id)?{name:profileName()}:{}),
      subject:draft.subject,text:draft.text,inReplyTo:parent?.messageId,references:referencesFor(parent),files:draft.files},()=>settle(draft.id))
    if(result.error){
      if(result.error==='cancelled')return giveBack('undone')
      giveBack('failed',result.error)
      if(!back)toast.error(mailProblem(result.error),{action:{label:tr('Open drafts'),onClick:()=>{
        const current=useData.getState()[box].drafts.find(d=>d.id===draft.id)
        if(current)openPen(current)
      }}})
      return 'failed'
    }
    pref(s=>({local:recordDelivery(s.local,outgoing,sender!,result.data,owner,authored)}))
    if(result.data.rejected?.length){
      const retry=useData.getState().local.drafts[0]
      if(retry&&useData.getState().box==='local'&&!look().pen&&!look().settings)openPen(retry,result.data.rejected)
      else toast(tr('Some addresses were rejected. Only those remain in Drafts.'))
    }
    return 'sent'
  }catch{
    toast.error(mailProblem('uncertain'))
    return giveBack('failed','uncertain')
  }finally{
    settle(draft.id)
    useMail.setState(s=>({outbox:s.outbox.filter(id=>id!==draft.id)}))
  }
}
