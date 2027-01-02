import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import type {Letter} from './model.ts'
import {bareSubject} from './model.ts'
import {canSave,pref,useAI,useData,useDemo,useStorage} from './store.ts'
import {normalizeLanguage,pieces,readingPlan,sensitiveLetter,translateParts,type SavedTranslation} from './translationCore.ts'
import {translationSensitive,type TranslationRequest} from './translationApi.ts'
import {createTranslationQueue,type Priority} from './translationQueue.ts'

const enqueue=createTranslationQueue()
let generation=0
function invalidate(){
  generation++
  if(typeof window==='undefined')return
  window.breeze?.ai?.cancelTranslation?.()
}
useData.subscribe((next,prev)=>{
  if(prev.translation!==next.translation||next.box!==prev.box||
    next.lang!==prev.lang&&(!next.translation.reading||next.translation.reading==='raw'))invalidate()
})
useAI.subscribe(({account},{account:prior})=>{
  if(!prior.provider||prior.provider===account.provider&&prior.account===account.account&&prior.base===account.base)return
  invalidate()
})
export function useTranslationSettings(){
  const settings=useData(s=>s.translation)
  const lang=useData(s=>s.lang)
  return useMemo(()=>({...settings,reading:settings.reading||lang}),[settings,lang])
}

export function translationConnected(){
  const {account,busy}=useAI.getState()
  return useData.getState().box==='local'&&typeof window!=='undefined'&&!!window.breeze?.ai?.translate&&
    !!account.provider&&!account.error&&!busy&&canSave()
}
export function automaticTranslationAllowed(){
  const {translation}=useData.getState()
  return translation.enabled&&translation.cloud&&translationConnected()
}
async function request(input:TranslationRequest,version:number,signal?:AbortSignal,single=false){
  const ai=window.breeze?.ai
  const check=()=>{
    signal?.throwIfAborted()
    if(version!==generation)throw Error('cancelled')
    if(!automaticTranslationAllowed()&&!(single&&(input.purpose==='read'||input.purpose==='rewrite')&&translationConnected()))throw Error('disabled')
  }
  for(let attempt=0;attempt<4;attempt++){
    check()
    const {account}=useAI.getState()
    const response=await ai!.translate(input)
    check()
    if(response.texts)return response
    if(response.error==='busy'){
      await new Promise(resolve=>setTimeout(resolve,750))
      continue
    }
    if(['login','limit','unavailable'].includes(response.error)){
      const current=await ai!.status()
      if(current.error&&useAI.getState().account===account)useAI.setState({account:current})
    }
    throw Error(response.error)
  }
  throw Error('busy')
}

// Every real reply, including a short or apparently same-language draft,
// goes to the model. The desktop service owns a separate interactive slot.
export async function translateText(text:string,target:string,signal=new AbortController().signal,parent?:Letter){
  signal.throwIfAborted()
  if(translationSensitive(text))throw Error('sensitive')
  const version=generation
  let context:string|undefined
  if(parent&&!sensitiveLetter(parent)){
    // If the optional context starts with an oversized protected span, omit
    // it entirely. A partial URL must never be forwarded as plain text.
    try{context=pieces(parent.text,6000)[0]}catch{context=undefined}
  }
  const cancel=()=>window.breeze?.ai?.cancelReplyTranslation?.()
  signal.addEventListener('abort',cancel,{once:true})
  try{
    const sources=new Set<string>()
    const result=await translateParts([text],async texts=>{
      const reply=await request({purpose:'reply',texts,target,context},version,signal)
      sources.add(reply.source)
      return reply
    })
    signal.throwIfAborted()
    if(version!==generation)throw Error('cancelled')
    return {text:result.texts[0],source:sources.size===1?result.source||'und':'und'}
  }finally{signal.removeEventListener('abort',cancel)}
}

const samples:Record<'short'|'kind'|'en',[string,string]>={short:['麻烦今天把终稿发给青岚印务','海报定 B 版，麻烦今天把终稿发给青岚印务，周三开印。'],
  kind:['麻烦今天把终稿发给青岚印务','海报我选 B 版，斜光这版远看最清楚，辛苦你们了。\n\n方便的话，今天能把终稿发给青岚印务吗？我跟他们约好周三开印，样书也会一起送过来。'],
  en:['麻烦今天把终稿发给青岚印务','Let’s go with poster B. The slanted light reads best from a distance.\n\nCould you send the final file to Qinglan Print today? We agreed to print on Wednesday.']}
/** The writer's own text, shorter, kinder or in English. Names and numbers stay as they are. */
export async function rewriteText(text:string,style:'short'|'kind'|'en'){
  if(useData.getState().box==='demo'){
    await new Promise(resolve=>setTimeout(resolve,700))
    const [known,result]=samples[style]
    if(text.includes(known))return result
    throw Error('sample')
  }
  if(style==='en')return (await translateText(text,'en')).text
  if(translationSensitive(text))throw Error('sensitive')
  const result=await request({purpose:'rewrite',texts:[text],target:'auto',style},generation,undefined,true)
  return result.texts[0]
}

function currentLetter(l:Letter){
  const current=useData.getState().local.letters.find(m=>m.id===l.id)
  return current&&current.text===l.text&&current.subject===l.subject&&!sensitiveLetter(current)?current:undefined
}
// Only patch translated strings on the latest version of the mail. Changing
// a checklist, archiving or typing while inference runs must survive it.
function cacheLetter(l:Letter,target:string,input:string[],output:string[],source:string){
  const {local}=useData.getState()
  const current=currentLetter(l)
  if(!current)return
  const previous=current.translation
  const detect=target==='raw'
  const pairs=new Map(previous?.target===target||detect?previous?.pairs:undefined)
  input.forEach((text,i)=>pairs.set(text,output[i]))
  const translation:SavedTranslation={target:detect?previous?.target||'raw':target,source,pairs:[...pairs]}
  const letters=local.letters.slice()
  letters[letters.indexOf(current)]={...current,translation}
  pref({local:{...local,letters}})
}
function schedule(l:Letter,target:string,priority:Priority,signal:AbortSignal,fields?:string[]){
  const version=generation
  const single=priority==='single'
  // Explicit one-message consent cannot authorize an automatic reader or a draft.
  const key=single?undefined:JSON.stringify([version,l.id,target,fields?.length?fields:undefined])
  return enqueue(key,priority,signal,async()=>{
    const current=currentLetter(l)
    if(version!==generation||!current)throw Error('cancelled')
    if((single||priority==='history')&&current.folder==='trash')throw Error('cancelled')
    if(target==='raw'){
      if(current.translation?.source)return
      const texts=[pieces(current.text,10800)[0],pieces(current.subject,1000)[0]].filter(s=>s.trim())
      if(!texts.length)return
      const response=await request({purpose:'detect',target:'auto',texts},version)
      cacheLetter(l,target,[],[],normalizeLanguage(response.source)||'und')
      return
    }
    if(fields?.length&&l.bodyHtml!==current.bodyHtml)throw Error('cancelled')
    const {missing}=readingPlan(single?{...current,translation:undefined}:current,target,fields)
    if(!missing.length)return
    if(translationSensitive(missing.join('\n')))throw Error('sensitive')
    const result=await translateParts(missing,texts=>request({purpose:'read',texts,target},version,single?signal:undefined,single))
    const latest=currentLetter(l)
    if(generation!==version||!latest||fields?.length&&latest.bodyHtml!==current.bodyHtml)throw Error('cancelled')
    // Additional card fields alone can never redefine the sender's language.
    const primary=current.text.trim()?current.text:current.subject
    const source=missing[0]===primary?result.source:current.translation?.source
    cacheLetter(current,target,missing,result.texts,source||'und')
  })
}

export function translateHistoryLetter(l:Letter,target:string,signal:AbortSignal){
  return schedule(l,target,'history',signal)
}
export function translateOne(l:Letter,signal:AbortSignal,fields?:string[]){
  const {translation,lang}=useData.getState()
  const target=translation.reading&&translation.reading!=='raw'?translation.reading:lang
  if(!translationConnected())return Promise.reject(Error('disabled'))
  return schedule(l,target,'single',signal,fields)
}

// Warm recent conversations and all newly delivered mail. Older items
// become eligible as they scroll into view. Readers jump ahead of this queue.
export function startTranslation(){
  let timer:number|undefined
  let observed=-1
  let started=Date.now()
  let controller=new AbortController()
  let seen=new WeakSet<Letter>()
  function sync(){
    if(observed!==generation||!automaticTranslationAllowed()){
      controller.abort()
      controller=new AbortController()
      observed=generation
      started=Date.now()
      seen=new WeakSet()
    }
    if(!automaticTranslationAllowed())return
    window.clearTimeout(timer)
    timer=window.setTimeout(()=>{
      if(!automaticTranslationAllowed())return
      const {local,translation,lang}=useData.getState()
      const target=translation.reading||lang
      if(target==='raw')return
      const progress=useAI.getState().progress
      const recent=local.letters.filter(l=>l.folder!=='trash'&&l.folder!=='archive').sort((a,b)=>b.time-a.time)
      for(const [i,l] of recent.entries()){
        if(i>=50&&(l.arrived??0)<started||seen.has(l)||progress.has(l.id))continue
        seen.add(l)
        if(sensitiveLetter(l)||!readingPlan(l,target).missing.length)continue
        void schedule(l,target,'background',controller.signal).catch(()=>{})
      }
    },450)
  }
  const stopData=useData.subscribe((next,prev)=>{
    if(next.local.letters!==prev.local.letters||next.translation!==prev.translation||next.box!==prev.box||next.lang!==prev.lang)sync()
  })
  const stopAI=useAI.subscribe((next,prev)=>{
    if(next.account!==prev.account||next.busy!==prev.busy||next.progress!==prev.progress)sync()
  })
  const stopView=useStorage.subscribe((next,prev)=>{if(next.failed!==prev.failed)sync()})
  sync()
  return ()=>{
    stopData();stopAI();stopView()
    window.clearTimeout(timer)
    controller.abort()
  }
}

/** The subject as lists show it: translated when that was done already, never a reason to start. */
export function shownSubject(l:Letter){
  const {translation:{enabled,reading},box,lang}=useData.getState(),target=reading&&reading!=='raw'?reading:lang
  if(!l.translation||l.translation.target!==target||box!=='demo'&&(!enabled||reading==='raw'))return bareSubject(l.subject)
  return l.translation.pairs.find(([from])=>from===l.subject)?.[1]||bareSubject(l.subject)
}
// The sample carries its own translations. It never reaches a service.
function samplePlan(l:Letter,target:string){
  return l.translation?.target===target||l.authored?.language===target?{...readingPlan(l,target),missing:[]}:{letter:l,translated:false,missing:[]}
}
const noop=()=>{}
export function useTranslatedLetter(l:Letter|undefined,priority:Exclude<Priority,'background'|'history'|'single'>='list',fields?:string[]){
  const {enabled:on,reading,cloud}=useTranslationSettings()
  const demo=useDemo()
  const enabled=on||demo
  const account=useAI(s=>s.account)
  const [visible,see]=useState(false)
  const [attempt,retry]=useState(0)
  const [failure,failed]=useState<{key:string,error:string}>()
  const observer=useRef<IntersectionObserver|undefined>(undefined)
  const immediate=priority==='reader'||priority==='replySource'
  const watching=enabled&&!!l&&!immediate&&reading!=='raw'&&!demo
  const observe=useCallback((node:Element|null)=>{
    observer.current?.disconnect()
    if(!node)return
    if(!window.IntersectionObserver){see(true);return}
    observer.current=new IntersectionObserver(([row])=>see(row.isIntersecting))
    observer.current.observe(node)
  },[])
  const active=enabled&&!!l&&reading!=='raw'&&(!watching||visible||l.translation?.target===reading)
  const plan=useMemo(()=>{
    if(!active||!l)return
    if(demo)return samplePlan(l,reading)
    if(sensitiveLetter(l))return
    return readingPlan(l,reading,fields)
  },[active,demo,l,reading,fields])
  const detect=enabled&&!demo&&priority==='replySource'&&reading==='raw'&&
    !!l&&!l.translation?.source&&!sensitiveLetter(l)&&!!(l.subject.trim()||l.text.trim())
  const key=l&&(plan?.missing.length||detect)?JSON.stringify([generation,l.id,reading,plan?.missing]):''
  const live=!!key&&(!watching||visible)
  const version=generation
  useEffect(()=>{
    if(!live||!l)return
    const controller=new AbortController()
    const timer=window.setTimeout(()=>{
      failed(undefined)
      void schedule(l,reading,priority,controller.signal,fields).catch(err=>{
        if(!controller.signal.aborted)failed({key,error:err instanceof Error?err.message:'offline'})
      })
    },immediate?0:200)
    return ()=>{window.clearTimeout(timer);controller.abort()}
  },[live,key,priority,account,attempt,cloud,reading,version,immediate,fields])
  const error=key&&failure?.key===key?failure.error:undefined
  const source=enabled&&l?normalizeLanguage(l.translation?.source):undefined
  return {letter:plan?.letter||l!,original:l!,source,translated:plan?.translated||false,version,
    pending:live&&!error,error,retry:()=>retry(n=>n+1),ref:watching?observe:noop}
}
