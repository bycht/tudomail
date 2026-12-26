import {toast} from 'sonner'
import {tr} from './i18n.ts'
import type {Draft,Letter} from './model.ts'
import {recordDelivery,type Sender} from './mailAccounts.ts'
import {persisted,pref,saveDraft,sendDemo,show,switchBox,useData,useView,view} from './store.ts'
import {mailProblem,useMail} from './sync.ts'
import {createSendWindow} from './sendWindow.ts'
import {referencesFor} from './threadHeaders.ts'

// A pending message is still a draft. No sent copy or follow-up exists until
// acceptance. Closing a composer, visiting Chats or switching folders cannot
// dispatch it twice. There is never an automatic retry after restart.
export async function queueDelivery(draft:Draft,parent:Letter|undefined,end:()=>void,sender?:Sender,owner?:string,authored?:Letter['authored']){
  if(useMail.getState().sending)return
  const box=useData.getState().box
  const client=box==='local'?window.breeze?.mail:undefined
  if(box==='local'&&(!sender||!client))return
  const outgoing={...draft,accountId:sender?.id}
  // Keep the writer's version until acceptance, including during the undo window.
  // Only the exact outgoing body is passed to the mail transport.
  saveDraft(authored?{...outgoing,text:authored.text}:outgoing)
  useMail.setState({sending:draft.id})
  const committed=()=>useMail.setState({undoSend:undefined})
  const local=createSendWindow(committed)
  const undo=()=>{
    if(client?.undoSend)void client.undoSend(draft.id).catch(()=>toast.error(mailProblem('uncertain')))
    else local.cancel(draft.id)
  }
  function reopen(){
    const current=useData.getState()[box].drafts.find(d=>d.id===draft.id)
    if(!current)return
    if(useData.getState().box!==box)switchBox(box)
    view({editing:undefined})
    show({type:'compose',draft:current})
  }
  try{
    await persisted()
    if(!useView.getState().saved){toast.error(mailProblem('storage'));return}
    if(useData.getState().box!==box)return
    end()
    useMail.setState({undoSend:undo})
    // The desktop process holds the real delivery. The demo and older
    // bridges use an equivalent local timer and never bypass the grace period.
    if(!client?.undoSend&&!await local.wait(draft.id)){reopen();return}
    if(box==='demo'){sendDemo(outgoing,authored);return}
    const result=await client!.send({id:draft.id,accountId:sender!.id,to:draft.to,cc:draft.cc,bcc:draft.bcc,
      subject:draft.subject,text:draft.text,inReplyTo:parent?.messageId,references:referencesFor(parent),files:draft.files},committed)
    if(result.error){
      if(result.error==='cancelled')reopen()
      else toast.error(mailProblem(result.error),{action:{label:tr('Open drafts'),onClick:reopen}})
      return
    }
    pref(s=>({local:recordDelivery(s.local,outgoing,sender!,result.data,owner,authored)}))
    if(result.data.rejected?.length){
      const retry=useData.getState().local.drafts[0]
      if(retry&&useData.getState().box==='local'&&!useView.getState().overlay&&!useView.getState().editing)
        show({type:'compose',draft:retry,partial:true})
      else toast(tr('Some addresses were rejected. Only those remain in Drafts.'))
    }else toast.success(tr('Message sent'))
  }catch{toast.error(mailProblem('uncertain'))}
  finally{useMail.setState({sending:undefined,undoSend:undefined})}
}
