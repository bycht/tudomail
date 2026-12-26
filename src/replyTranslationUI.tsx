import {useEffect,useMemo,useState,type ReactElement} from 'react'
import {tr} from './i18n.ts'
import type {Draft,Letter} from './model.ts'
import {useDemo,useInbox} from './store.ts'
import {translateText,useTranslatedLetter,useTranslationSettings} from './translation.ts'
import {languageLabel,translationLanguages} from './translationCore.ts'
import {demoReply,directReply,replyDestination,replyIssue,replyOutput,replySource,type ReplyResult} from './replyTranslation.ts'
import {Button,Options} from './ui.tsx'
import {ChevronRight,Eye} from './icons.ts'
import './replyTranslation.css'

function useDraftTranslation(draft:Draft,target:string|undefined,composing:boolean,context?:Letter){
  const [attempt,retry]=useState(0)
  const [result,save]=useState<ReplyResult>()
  // The request identity changes during render, before effect cleanup. No
  // click or Ctrl+Enter can use the previous translation during that gap.
  const request=useMemo(()=>target?{text:draft.text,target,context}:undefined,
    [draft.id,draft.to,draft.cc,draft.bcc,draft.text,target,attempt,composing,context?.id,context?.subject,context?.text])
  useEffect(()=>{
    if(!request||composing)return
    const controller=new AbortController()
    const {signal}=controller
    const timer=window.setTimeout(async()=>{
      try{
        const value=await translateText(request.text,request.target,signal,request.context)
        if(!signal.aborted)save({request,value})
      }catch(err){if(!signal.aborted)save({request,error:err instanceof Error?err.message:undefined})}
    },850)
    return ()=>{window.clearTimeout(timer);controller.abort()}
  },[request,composing])
  return {result:request?replyOutput(request,result):undefined,error:result?.request===request?result?.error||'invalid':undefined,retry:()=>retry(n=>n+1)}
}

export function useReplyTranslation(draft:Draft,parent:Letter|undefined,composing:boolean){
  const {enabled,reading,reply}=useTranslationSettings()
  const active=enabled&&!!draft.parent
  const demo=useDemo()
  const {letters}=useInbox()
  const incoming=useMemo(()=>active?replySource(parent,letters):undefined,[active,parent,letters])
  const text=draft.text
  const body=!!text.trim()
  // Don't detect a language simply because an empty chat editor was mounted.
  const identify=active&&body&&(draft.replyLanguage||reply)==='auto'&&directReply(draft,incoming)
  const view=useTranslatedLetter(incoming,identify?'replySource':'list')
  const source=view.pending||view.error?undefined:view.source
  const {target,mode,direct,follow}=replyDestination(draft,incoming,source,reply)
  const suggestions=incoming&&incoming.id===parent?.id&&view.translated?view.letter:parent
  const destination=active&&body&&target!=='raw'?target:undefined
  const sample=useMemo(()=>demo&&incoming&&destination?demoReply(view.original,text,destination):undefined,
    [demo,incoming,destination,view.original,text])
  const {result,retry,error}=useDraftTranslation(draft,demo?undefined:destination,composing,direct?view.original:undefined)
  const waiting=identify&&view.pending
  const choose=active&&body&&!target&&!waiting
  const busy=result==='pending'||waiting
  const failed=result==='error'||!!(demo&&destination&&!sample)
  const value=typeof result==='object'?result:sample
  const wire=value?.text??text
  const changed=wire!==text
  const outgoing={...draft,text:wire}
  const authored=changed&&value?{text,language:value.source}:undefined
  const options=active&&(reply!=='auto'||mode!=='auto'||!direct||!target||(body?value?.source!==target:target!==reading))
  const [expanded,expand]=useState(false)
  const label=target&&target!=='raw'?languageLabel(target):undefined
  const status=busy?<div className="reply-progress" role="status">{tr(waiting?'Translating message…':'Translating reply…')}</div>:
    failed?<div className="reply-progress danger-text" role="status">
      {tr(replyIssue(error,demo))}
      {!demo&&error!=='sensitive'&&<button type="button" onClick={retry}>{tr('Retry translation')}</button>}
    </div>:choose?<div className="reply-progress" role="status">
      {tr(!direct?'Choose a reply language for these recipients.':view.error?
        'AI couldn’t detect the incoming language. Check the connection or choose a reply language.':
        'We couldn’t identify one language. Choose a reply language.')}
      {direct&&view.error&&<button type="button" onClick={view.retry}>{tr('Retry translation')}</button>}
    </div>:changed&&expanded?<div className="reply-preview">
      <small>{tr('Your recipient will see · {0}',label||'')}</small><p dir="auto" lang={target}>{wire}</p>
    </div>:null
  const preview=changed?<Button tone="quiet" className="reply-preview-toggle" aria-expanded={expanded}
    aria-label={tr(expanded?'Hide translation':'Preview translation')} onClick={()=>expand(!expanded)}>
    <Eye size={16} trigger="parent"/><span>{tr(expanded?'Hide translation':'Preview translation')}</span>
  </Button>:null
  const menu=(select:(language:string)=>void,locked:boolean)=>{
    const values=[...(direct?['auto']:[]),'raw',...new Set([...translationLanguages,...(source&&source!=='und'?[source]:[])])]
    return <Options label={tr('Choose the language for this reply')} className="reply-language-menu"
      items={values.map(language=>({
        name:language==='auto'?tr('Match incoming message'):language==='raw'?tr('Use my exact wording'):languageLabel(language),
        hint:language==='auto'&&follow?languageLabel(follow):undefined,checked:mode===language&&!choose,
        divider:language===translationLanguages[0],run:()=>select(language)
      }))}
      trigger={<button type="button" className={'btn main'+(choose?'':' reply-target')} disabled={locked}>
        {choose&&<span>{tr('Choose language')}</span>}<ChevronRight size={14}/>
      </button>}/>
  }
  function controls(submit:ReactElement,select:(language:string)=>void,locked:boolean){
    if(!options)return submit
    return <div className="reply-submit">{preview}<div className="reply-send">
      {!choose&&submit}{menu(select,locked)}
    </div></div>
  }
  return {outgoing,authored,status,controls,suggestions,text,blocked:busy||choose||failed||composing,
    label:options?label:undefined}
}
