import {useCallback,useEffect,useMemo,useState} from 'react'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {bodyDictionary} from '../bodyTranslation.ts'
import {foreignTo,languageLabel,readingPlan,sensitiveLetter,writtenLabel} from '../translationCore.ts'
import {automaticTranslationAllowed,translateOne,translationConnected,useTranslatedLetter,useTranslationSettings} from '../translation.ts'
import {useData} from '../store.ts'
import {view} from '../view.ts'
import {spacedEnd} from '../cards/words.ts'
import {flipRaw,patchShown,useShown} from './state.ts'

// Which version of a letter is on screen. This view never becomes the input of a reply,
// an action or an update.
export type Strip={bad?:boolean,busy?:boolean,text:string,act?:string,go?:()=>void}
export function useDisplay(l:Letter,priority:'reader'|'chat'|'list'='reader',originals=false){
  const shown=useShown(s=>s[l.id]),raw=originals||!!shown?.raw
  const [parts,setParts]=useState<{source:Letter['bodyHtml'],id:string,fields:string[]}>()
  const collect=useCallback((fields:string[])=>{
    setParts(last=>last&&last.id===l.id&&last.source===l.bodyHtml&&fields.length===last.fields.length&&
      fields.every((v,i)=>v===last.fields[i])?last:{source:l.bodyHtml,id:l.id,fields})
  },[l.id,l.bodyHtml])
  const fields=parts&&parts.id===l.id&&parts.source===l.bodyHtml?parts.fields:undefined
  const auto=useTranslatedLetter(l,priority,raw?undefined:fields)
  const {reading}=useTranslationSettings(),lang=useData(s=>s.lang),demo=useData(s=>s.box==='demo')
  const target=reading==='raw'?lang:reading
  const once=useMemo(()=>shown?.once==='done'&&l.translation?.target===target?readingPlan(l,target,fields):undefined,[shown?.once,l,target,fields])
  const state=once?{...auto,...once}:auto
  const busy=state.pending||shown?.busy||shown?.once==='busy'
  const letter=raw&&state.translated?l:state.letter
  const words=useMemo(()=>state.translated&&!raw?bodyDictionary(l.translation):undefined,[state.translated,raw,l.translation])
  useEffect(()=>{if(shown?.once==='bad')patchShown(l.id,{once:undefined})},[l.text])
  return {letter,translated:state.translated,raw:raw&&state.translated,words,collect,busy:!!busy,strip:strip()}
  function strip():Strip|undefined{
    const mine=l.folder==='sent'||l.previous==='sent',from=writtenLabel(state.source)
    if(busy)return {busy:true,text:tr('Translating into {0}',writtenLabel(target))}
    if(shown?.once==='bad')return {bad:true,text:tr('Not translated. Here is the original'),act:tr('Try again'),go:()=>void translateOnce(l)}
    if(state.error&&!state.translated)return {bad:true,text:tr('Not translated. Here is the original'),act:tr('Try again'),go:state.retry}
    if(mine&&l.authored){
      const wire=writtenLabel(foreignTo(l.text)||'en'),own=writtenLabel(l.authored.language)
      return raw?{text:tr('What {0} got, in {1}',spacedEnd(l.toName?.split(' ')[0]||l.to?.split('@')[0]||''),wire),act:tr('What I wrote'),go:()=>flipRaw(l.id)}:
        {text:tr('You wrote in {0}, it went out in {1}',own,wire),act:tr('See the {0}',wire),go:()=>flipRaw(l.id)}
    }
    if(state.translated)return {text:raw?tr('{0} original',from):tr('Translated from {0}',state.source?languageLabel(state.source):from),act:raw?tr('Show translation'):tr('Show original'),go:()=>flipRaw(l.id)}
    if(!demo&&!mine&&l.kind!=='otp'&&!l.code&&sensitiveLetter(l)&&automaticTranslationAllowed()&&foreignTo(l.text,target))
      return {text:tr('This looks like it holds a password, so it was not translated')}
  }
}
/** Translate one letter on request. Without a connection this leads to it. */
export async function translateOnce(l:Letter){
  if(!translationConnected()){view({ai:true});return}
  patchShown(l.id,{once:'busy',raw:false})
  try{
    await translateOne(l,new AbortController().signal)
    patchShown(l.id,{once:'done'})
  }catch{patchShown(l.id,{once:'bad'})}
}
