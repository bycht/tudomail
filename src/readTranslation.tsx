import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {tr} from './i18n.ts'
import type {Letter} from './model.ts'
import {subjectOf,type Topic} from './topics.ts'
import {latestText,summaryOf} from './brief.ts'
import {show,useData} from './store.ts'
import {languageLabel,readingPlan,sensitiveLetter} from './translationCore.ts'
import {translateOne,translationConnected,useTranslatedLetter} from './translation.ts'
import {plainPreview} from './plainLinks.ts'
import {IssueSender} from './profiles/MailIdentity.tsx'
import {bodyDictionary} from './bodyTranslation.ts'
import './readTranslation.css'

type SingleRead={request:object,phase:'confirm'|'busy'|'done'|'error'}

// The view model never becomes the input to a reply, an action or a mailbox update.
export function useReadingView(l:Letter,priority:'reader'|'chat'|'list'='reader',originals=false){
  const [raw,setRaw]=useState<string>()
  const [parts,setParts]=useState<{source:Letter['bodyHtml'],id:string,fields:string[]}>()
  const collect=useCallback((fields:string[])=>{
    setParts(last=>last&&last.id===l.id&&last.source===l.bodyHtml&&fields.length===last.fields.length&&
      fields.every((v,i)=>v===last.fields[i])?last:{source:l.bodyHtml,id:l.id,fields})
  },[l.id,l.bodyHtml])
  const fields=parts&&parts.id===l.id&&parts.source===l.bodyHtml?parts.fields:undefined
  const auto=useTranslatedLetter(l,priority,raw===l.id||originals?undefined:fields)
  const settings=useData(s=>s.translation)
  const lang=useData(s=>s.lang)
  const local=useData(s=>s.box==='local')
  const target=settings.reading&&settings.reading!=='raw'?settings.reading:lang
  const automatic=settings.enabled&&settings.cloud&&settings.reading!=='raw'
  const single=priority==='reader'&&local&&!!window.breeze?.ai?.translate&&l.folder!=='trash'&&
    !!(l.subject.trim()||l.text.trim())&&!sensitiveLetter(l)
  const request=useMemo(()=>({}),[l.id,l.subject,l.text,target,auto.version,single])
  const controller=useRef<AbortController|undefined>(undefined)
  const [manual,setManual]=useState<SingleRead>()
  useEffect(()=>()=>controller.current?.abort(),[request])
  const phase=manual?.request===request?manual.phase:undefined
  const cached=single&&l.translation?.target===target?readingPlan(l,target,fields):undefined
  const ready=cached&&!cached.missing.length
  const state=phase==='done'&&cached?{...auto,...cached}:auto
  async function run(){
    if(!translationConnected()){show({type:'ai'});return}
    if(!(settings.enabled&&settings.cloud)&&phase!=='confirm'){
      setManual({request,phase:'confirm'})
      return
    }
    const current=controller.current=new AbortController()
    setManual({request,phase:'busy'})
    try{
      await translateOne(l,current.signal,fields)
      if(current.signal.aborted)return
      setRaw(undefined)
      setManual({request,phase:'done'})
    }catch{if(!current.signal.aborted)setManual({request,phase:'error'})}
  }
  const original=state.translated&&(originals||raw===l.id)
  const display=original?state.original:state.letter
  const mine=l.folder==='sent'||l.previous==='sent'
  const myWording=mine&&l.authored?.text===state.letter.text
  const reason=tr(state.error==='disabled'?'Check your translation settings':'Translation unavailable')
  // The stored wording of a sent reply remains available even when a
  // separate translation of its subject is pending or unavailable.
  const toggle=state.translated&&<button type="button" className="read-switch" onClick={()=>setRaw(original?undefined:l.id)}>
    {original?tr(myWording?'View my wording':'Show translation'):tr(mine?'View what was sent':'Show original')}
  </button>
  let control=!original&&state.error&&(!toggle||priority==='reader')?<span className="read-language" role="status">
    {toggle}{priority!=='chat'&&reason}
    <button type="button" title={reason} onClick={state.retry}>{tr('Retry translation')}</button>
  </span>:toggle||(state.pending&&priority!=='chat'?<span className="read-language" role="status">{tr('Translating message…')}</span>:null)
  if(single){
    if(phase==='confirm')control=<span className="read-language">
      {tr('Send only this message to OpenAI for translation?')}
      <button type="button" onClick={run}>{tr('Translate this message')}</button>
      <button type="button" onClick={()=>setManual(undefined)}>{tr('Cancel')}</button>
    </span>
    else if(phase==='busy')control=<span className="read-language" role="status">{tr('Translating message…')}</span>
    else if(phase==='error')control=<span className="read-language" role="status">{toggle}{tr('Translation unavailable')}
      <button type="button" onClick={run}>{tr('Retry translation')}</button>
    </span>
    else if(phase==='done')control=toggle||<span className="read-language" role="status">{tr('No translation needed')}</span>
    else if(!automatic&&!toggle){
      control=ready&&cached.translated?<button type="button" className="read-switch"
        onClick={()=>{setRaw(undefined);setManual({request,phase:'done'})}}>{tr('Show translation')}</button>:
        <button type="button" className="read-switch" onClick={run}>{tr('Translate to {0}',languageLabel(target))}</button>
    }
  }
  const again=single&&ready&&phase!=='confirm'&&phase!=='busy'?{name:tr('Translate again'),run}:undefined
  const translating=priority==='reader'&&!original&&state.translated&&l.translation?.target===target
  const words=useMemo(()=>translating?bodyDictionary(l.translation):undefined,[translating,l.translation])
  return {display,original,control,translated:state.translated,ref:state.ref,again,
    bodyView:{words,collect,authored:!original&&myWording}}
}

export function ReadSubject({l}:{l:Letter}){
  const {letter,ref}=useTranslatedLetter(l)
  return <span ref={ref}>{letter.subject}</span>
}

// Match the topic builder's first named message. A later reply can have an
// unrelated subject, even though its References keep it in this discussion.
export function ReadTopic({topic,originals=false}:{topic:Topic,originals?:boolean}){
  const source=topic.letters.find(l=>subjectOf(l.subject)===topic.name)||topic.letters[0]
  const {letter,original,ref,translated}=useTranslatedLetter(source)
  const name=translated?subjectOf((originals?original:letter).subject):topic.name
  const title=name||tr('(No subject)')
  return <b ref={ref} title={title}>{title}</b>
}

export function ReadExcerpt({l,reply=false,originals=false}:{l:Letter,reply?:boolean,originals?:boolean}){
  const {letter,original,ref}=useTranslatedLetter(l)
  const display=originals?original:letter
  return <span ref={ref}>{reply?plainPreview(latestText(display.text)).slice(0,100)||display.subject:plainPreview(summaryOf(display))}</span>
}

export function IssuePreview({l,showSender}:{l:Letter,showSender:boolean}){
  const {letter,ref}=useTranslatedLetter(l)
  return <div ref={ref}>{showSender&&<IssueSender mail={l}/>}<b>{letter.subject}</b><p>{plainPreview(summaryOf(letter))}</p></div>
}
