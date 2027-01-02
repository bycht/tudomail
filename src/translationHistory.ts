import {create} from 'zustand'
import type {Letter} from './model.ts'
import {useAI,useData,useStorage} from './store.ts'
import {automaticTranslationAllowed,translateHistoryLetter} from './translation.ts'
import {readingPlan,sensitiveLetter} from './translationCore.ts'
import {translationSensitive} from './translationApi.ts'

type Progress={status:'idle'|'running'|'paused'|'done',total:number,completed:number,failed:number}
const initial:Progress={status:'idle',total:0,completed:0,failed:0}
export const useTranslationHistory=create<Progress>(()=>initial)
const update=useTranslationHistory.setState
let active:AbortController|undefined

// Immutable letters keep the settings counter cheap while other views translate mail.
const pending=new WeakMap<Letter,{target:string,needed:boolean}>()
function needsTranslation(l:Letter,target:string){
  if(l.folder==='trash'||target==='raw')return false
  const cached=pending.get(l)
  if(cached?.target===target)return cached.needed
  const missing=sensitiveLetter(l)?[]:readingPlan(l,target).missing
  const needed=missing.length>0&&!translationSensitive(missing.join('\n'))
  pending.set(l,{target,needed})
  return needed
}
export function countHistory(letters:Letter[],target:string){
  return letters.reduce((n,l)=>n+Number(needsTranslation(l,target)),0)
}
export function pauseHistoryTranslation(){
  if(!active)return
  active.abort()
  active=undefined
  update({status:'paused'})
}
function reset(){
  active?.abort()
  active=undefined
  if(useTranslationHistory.getState().status!=='idle')update(initial)
}
useData.subscribe((next,prev)=>{
  if(next.box!==prev.box||next.translation!==prev.translation||
    !next.translation.reading&&next.lang!==prev.lang)reset()
})
useAI.subscribe(({account,busy},{account:prior})=>{
  if(account.provider!==prior.provider||account.account!==prior.account||account.base!==prior.base)reset()
  else if(busy||account.error)pauseHistoryTranslation()
})
useStorage.subscribe(({failed})=>{if(failed)pauseHistoryTranslation()})

// Snapshot only the requested batch. The ordinary reader, new arrivals and
// replies can take priority between letters. A restart scans for missing work.
export async function startHistoryTranslation(){
  const {translation,local,lang}=useData.getState()
  const target=translation.reading||lang
  if(active||target==='raw'||!automaticTranslationAllowed())return
  const batch=local.letters.filter(l=>needsTranslation(l,target)).sort((a,b)=>b.time-a.time)
  const controller=active=new AbortController()
  const {signal}=controller
  update({status:'running',total:batch.length,completed:0,failed:0})
  for(const original of batch){
    if(signal.aborted)return
    if(!automaticTranslationAllowed()){pauseHistoryTranslation();return}
    const letter=useData.getState().local.letters.find(l=>l.id===original.id)
    if(!letter||letter.text!==original.text||letter.subject!==original.subject||letter.folder==='trash'||sensitiveLetter(letter)){
      update(s=>({total:s.total-1}))
      continue
    }
    try{
      await translateHistoryLetter(letter,target,signal)
      if(signal.aborted)return
      update(s=>({completed:s.completed+1}))
    }catch(error){
      if(signal.aborted)return
      const reason=error instanceof Error?error.message:'connection'
      if(reason==='cancelled'||reason==='sensitive'){
        update(s=>({total:s.total-1}))
        continue
      }
      update(s=>({failed:s.failed+1}))
      if(['disabled','connection','offline','login','limit','unavailable','busy'].includes(reason)){
        pauseHistoryTranslation()
        return
      }
    }
  }
  if(signal.aborted)return
  active=undefined
  update({status:'done'})
}
