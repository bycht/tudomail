import {useEffect,useMemo,useState} from 'react'
import type {Draft,Letter} from './model.ts'
import {useDemo,useInbox} from './store.ts'
import {translateText,useTranslatedLetter,useTranslationSettings} from './translation.ts'
import {directReply,replyDestination,replyOutput,replySource,type ReplyResult} from './replyTranslation.ts'

// A reply is written in the reader's language and leaves in the language of the other side.
// Both versions are visible before it goes, and the writer's own words stay in the draft.
export type Given={text:string,original?:string}
/** ready: what goes out is known. later: it will be translated before sending. */
export type FlowState='plain'|'ready'|'later'|'busy'|'bad'|'choose'
function useDraftTranslation(draft:Draft,target:string|undefined,composing:boolean,context?:Letter){
  const [attempt,retry]=useState(0)
  const [result,save]=useState<ReplyResult>()
  // The request identity changes during render, before effect cleanup. No
  // click or Ctrl+Enter can use the previous translation during that gap.
  const request=useMemo(()=>target?{text:draft.text,target,context}:undefined,
    [draft.id,draft.to,draft.cc,draft.bcc,draft.text,target,attempt,composing,context?.id,context?.subject,context?.text])
  useEffect(()=>{
    if(!request||composing)return
    const controller=new AbortController(),{signal}=controller
    const timer=setTimeout(async()=>{
      try{
        const value=await translateText(request.text,request.target,signal,request.context)
        if(!signal.aborted)save({request,value})
      }catch(err){if(!signal.aborted)save({request,error:err instanceof Error?err.message:undefined})}
    },500)
    return ()=>{clearTimeout(timer);controller.abort()}
  },[request,composing])
  return {result:request?replyOutput(request,result):undefined,error:result?.request===request?result?.error||'invalid':undefined,retry:()=>retry(n=>n+1)}
}

export function useReplyFlow(draft:Draft,parent:Letter|undefined,composing=false,given?:Given){
  const {enabled,reading,reply}=useTranslationSettings()
  const demo=useDemo()
  const {letters}=useInbox()
  const text=draft.text,body=!!text.trim()
  // The assistant already wrote this answer in both languages.
  const ready=given?.original&&text===given.text&&draft.replyLanguage!=='raw'&&reply!=='raw'?given.original:undefined
  const active=(enabled||demo)&&!!draft.parent&&!ready
  const incoming=useMemo(()=>active?replySource(parent,letters):undefined,[active,parent,letters])
  // Don't detect a language simply because an empty chat editor was mounted.
  const identify=active&&body&&(draft.replyLanguage||reply)==='auto'&&directReply(draft,incoming)
  const view=useTranslatedLetter(incoming,identify?'replySource':'list')
  const source=view.pending||view.error?undefined:view.source
  const {target,mode,direct,follow}=replyDestination(draft,incoming,source,reply)
  const destination=active&&body&&target!=='raw'&&target!==reading?target:undefined
  const {result,retry,error}=useDraftTranslation(draft,demo?undefined:destination,composing,direct?view.original:undefined)
  const waiting=identify&&!!view.pending&&!demo
  const value=ready?{text:ready,source:reading}:typeof result==='object'?result:undefined
  const wire=value?.text??text,changed=wire!==text
  const state:FlowState=ready?'ready':!active||!body?'plain':waiting||result==='pending'?'busy':result==='error'?'bad':
    demo&&destination?'later':!target&&!demo?'choose':changed?'ready':'plain'
  return {
    outgoing:{...draft,text:wire},authored:changed&&value?{text,language:value.source}:undefined,
    state,heard:changed?wire:'',language:target&&target!=='raw'?target:source,mode,follow,direct,error,
    blocked:composing||state==='busy'||state==='bad'||state==='choose',
    retry:view.error?view.retry:retry,
  }
}
