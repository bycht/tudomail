import {useEffect,useRef,useState,type KeyboardEvent} from 'react'
import {create} from 'zustand'
import {tr} from '../i18n.ts'
import {makeDraft,type Draft,type Letter} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib} from '../ui/parts.tsx'
import {all,rise} from '../design/motion.ts'
import {beginReply,dropDraft,inbox,saveDraft,useInbox} from '../store.ts'
import {queueDelivery,takeBack} from '../delivery.ts'
import {exitFor,openInMailApp} from '../outgoing.ts'
import {mailProblem,useMail} from '../sync.ts'
import {useReplyFlow} from '../replyFlow.ts'
import {writtenLabel} from '../translationCore.ts'
import {setWriting} from '../view.ts'
import {stage} from '../stage.ts'
import {toast} from '../toast.ts'
import {settleAnswer} from './answering.ts'

// One line to answer with, always there. Enter sends, Shift and Enter starts a new line.
type Props={parent?:Letter,to?:string,placeholder:string,answering?:{who:string,text:string,shut:()=>void},aside?:string,pick?:React.ReactNode,box:string}
/** Messages that are on their way show up as said already. */
export const usePending=create<Record<string,{id:string,text:string}|undefined>>(()=>({}))
export function Quick({parent,to,placeholder,answering,aside,pick,box:key}:Props){
  const inboxNow=useInbox(),saved=parent&&inboxNow.drafts.find(d=>d.parent===parent.id),outbox=useMail(s=>s.outbox)
  const [text,set]=useState(saved&&!outbox.includes(saved.id)?saved.text:''),[composing,compose]=useState(false)
  const own=useRef<Draft>(undefined),field=useRef<HTMLTextAreaElement>(null),latest=useRef(text)
  if(!own.current||own.current.parent!==parent?.id)own.current=saved??{...makeDraft(parent),...(to&&!parent?{to}:{})}
  const draft:Draft={...own.current,...(to?{to}:{}),text}
  const flow=useReplyFlow(draft,parent,composing)
  latest.current=text
  const change=(value:string)=>{set(value);if(parent)setWriting(parent.id,!!value.trim())}
  // Grows with the text, up to six lines.
  useEffect(()=>{
    const el=field.current
    if(!el)return
    el.style.height='32px'
    el.style.height=Math.min(el.scrollHeight,136)+'px'
  },[text])
  useEffect(()=>()=>{
    // Half a sentence is kept as a draft of this letter.
    if(!parent)return
    setWriting(parent.id,false)
    const left=latest.current.trim(),draft=own.current!
    if(left)saveDraft({...draft,text:latest.current})
    else if(inbox().drafts.some(d=>d.id===draft.id)&&!useMail.getState().outbox.includes(draft.id))dropDraft(draft.id)
  },[parent?.id])
  useEffect(()=>{if(answering)field.current?.focus({preventScroll:true})},[answering?.text])
  const off=!text.trim()||flow.blocked
  const send=()=>{
    if(off)return
    const outgoing={...flow.outgoing,text:flow.outgoing.text.trim(),...(parent?{}:{subject:text.trim().split('\n')[0].slice(0,60)})},exit=exitFor(outgoing,parent)
    if(exit.way==='stuck'){toast.error(mailProblem('account'));return}
    if(exit.way==='app'){void openInMailApp(outgoing).then(ok=>{if(ok)saveDraft({...outgoing,text})});return}
    const mail=exit.way==='mail'?exit:undefined,typed=text,said=text.trim()
    own.current=undefined
    change('')
    answering?.shut()
    usePending.setState({[key]:{id:outgoing.id,text:said}})
    const clear=()=>usePending.setState(s=>s[key]?.id===outgoing.id?{[key]:undefined}:s)
    requestAnimationFrame(()=>{
      const last=all('.tk-page:not(.is-old) .tk-turn',stage()??document).at(-1)
      last?.scrollIntoView({block:'nearest',behavior:'smooth'})
      if(last)rise(last,24)
    })
    const undo=()=>{if(!takeBack(outgoing.id))toast(tr('Too late to take back, it has been sent'),{icon:'PaperAirplane'})}
    void queueDelivery(outgoing,parent,()=>{},mail?.sender,mail?.owner,flow.authored,{how:said.replace(/\s+/g,' ').slice(0,40),
      begin:()=>{
        const revert=parent?parent.folder==='sent'?()=>{}:settleAnswer(parent,()=>beginReply(parent.id,outgoing.id,said.replace(/\s+/g,' ').slice(0,40))):()=>{}
        toast(tr('Sent out'),{icon:'PaperAirplane',undo})
        return revert
      },
      back:(outcome,revert,problem)=>{
        revert()
        clear()
        own.current=outgoing
        set(now=>now||typed)
        if(outcome==='failed')toast.error(problem?mailProblem(problem):mailProblem('uncertain'),{action:{label:tr('Send again'),onClick:send}})
      },
    }).then(clear)
  }
  const keys=(e:KeyboardEvent)=>{
    if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();send()}
    else if(e.key==='Escape'&&!e.nativeEvent.isComposing){
      e.stopPropagation()
      if(answering)answering.shut()
      else (e.target as HTMLElement).blur()
    }
  }
  const wire=writtenLabel(flow.language)
  return <>
    {aside&&<div className="tk-re"><Icon name="ArrowUturnLeft" size={14}/><span>{aside}</span></div>}
    {answering&&<div className="tk-re"><Icon name="ArrowUturnLeft" size={14}/><span>{tr('{0}: {1}',answering.who,answering.text)}</span><Ib icon="XMark" size={14} label={tr('Not this line')} tip={false} onClick={answering.shut}/></div>}
    {flow.state!=='plain'&&!!text.trim()&&<div className="tk-re"><Icon name="Language" size={14}/><span>{flow.state==='ready'?tr('Goes out in {0}: {1}',wire,flow.heard.replace(/\s+/g,' ')):flow.state==='later'?tr('Goes out in {0}',wire):
      flow.state==='busy'?tr('Translating into {0}',wire):flow.state==='bad'?tr('Not translated. What you wrote is still here'):tr('Not sure which language they read. Open the full panel to choose')}</span>
      {flow.state==='bad'&&<button className="tk-link" type="button" onClick={flow.retry}>{tr('Try again')}</button>}</div>}
    <label className="tk-quick">{pick}<textarea ref={field} rows={1} value={text} placeholder={placeholder} aria-label={placeholder} onChange={e=>change(e.target.value)} onKeyDown={keys}
      onCompositionStart={()=>compose(true)} onCompositionEnd={()=>compose(false)}/><Btn tone="pri" icon="PaperAirplane" disabled={off} onClick={send}>{tr('Send')}</Btn></label>
  </>
}
