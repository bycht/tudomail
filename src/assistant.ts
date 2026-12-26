import { tr } from './i18n.ts'
import { toast } from 'sonner'
import { eligible } from './prepared.ts'
import type { AccountState } from './prepared.ts'
import type { DesktopBridge } from '../desktop/bridge.ts'
import { createPreparationQueue } from './prepareQueue.ts'
import type { Letter } from './model.ts'
import type { MailExcerpt,Preparation } from './prepared.ts'
import { pref, show, useAI, useData, useView } from './store.ts'

type Connection=Parameters<DesktopBridge['ai']['connect']>[0]
const update=useAI.setState
let queue:ReturnType<typeof createPreparationQueue>|undefined
let retry:number|undefined
let failures=0
let attempt=0

export async function designView(letter:Letter,goal:string,signal:AbortSignal,retry?:MailExcerpt['retryView']):Promise<Preparation>{
  const {account,busy,designing}=useAI.getState()
  if(!queue||busy||designing||account.error||!account.provider||useData.getState().box!=='local'||
    !useView.getState().saved)return {error:'disabled'}
  update({designing:letter.id})
  try{return await queue.createView(letter,goal,signal,retry)}
  finally{update({designing:undefined})}
}

function apply(account:AccountState){
  update({account,busy:undefined,previous:undefined})
  if(account.revokeWarning)toast(tr('Your new connection is active. Review your previous connection in ChatGPT settings.'))
  if(account.provider && !account.error)queue?.start(account.since)
}
export async function startAssistant(){
  const ai=window.breeze?.ai
  if(!ai||queue)return
  queue=createPreparationQueue({
    read:()=>useData.getState().local,
    editing:id=>{
      const {editing,overlay}=useView.getState()
      return editing===id||overlay?.type==='compose'&&overlay.draft.parent===id
    },
    write:local=>{failures=0;pref({local})},
    prepare:mail=>{
      const {lang,translation:{enabled,reading}}=useData.getState()
      return ai.prepare({...mail,lang:enabled&&(reading==='en'||reading==='zh-CN'||reading==='ja')?reading:lang})
    },
    cancel:()=>ai.cancel(),
    progress:progress=>update({progress}),
    pause:error=>{
      update(s=>({account:{...s.account,error}}))
      if(error!=='offline'&&useView.getState().overlay?.type!=='ai'){
        const message=error==='limit'?tr('AI usage limit reached. New requests are paused.'):
          error==='login'?tr('Reconnect your AI account in Settings.'):tr('AI actions are paused. Check your model or account.')
        toast(message,{id:'ai-paused',action:{label:tr('Settings'),onClick:()=>show({type:'ai'})}})
      }
      if(error==='offline'&&failures<3){
        retry=window.setTimeout(recover,30_000*2**failures++)
      }
    },
  })
  useData.subscribe((next,previous)=>{
    if(next.local!==previous.local)queue?.sync()
  })
  // An edited draft always wins. Never start a new job while storage is unavailable.
  useView.subscribe((next,previous)=>{
    if(previous.saved&&!next.saved){queue?.stop();update({account:{error:'storage'}})}
    if(next.editing!==previous.editing||next.overlay!==previous.overlay&&(next.overlay?.type==='compose'||previous.overlay?.type==='compose'))queue?.sync()
  })
  window.addEventListener('online',recover)
  if(!useView.getState().saved){update({account:{error:'storage'}});return}
  try {apply(await ai.status())}catch{update({account:{error:'connection'}})}
}
function recover(){
  window.clearTimeout(retry)
  const {account,busy}=useAI.getState()
  if(!busy&&account.provider&&account.error==='offline'&&useView.getState().saved)
    apply({...account,error:undefined})
}
export function startChange(){
  const {account,busy}=useAI.getState()
  if(!account.provider||busy)return
  window.clearTimeout(retry)
  queue?.stop()
  update({previous:account,account:{returning:account.returning}})
}
export function cancelChange(){
  const {previous}=useAI.getState()
  if(!previous)return
  window.breeze?.ai.clearKey()
  apply(previous)
  if(previous.error==='offline')recover()
}
export async function connectAI(input:Connection){
  const ai=window.breeze?.ai
  if(!ai||useAI.getState().busy||!useView.getState().saved)return
  const id=++attempt
  const snapshot=useData.getState().local
  const approved=new Set(input.includeExisting&&!useAI.getState().account.provider?snapshot.letters.filter(l=>l.history&&eligible(l,snapshot)).map(l=>l.id):[])
  window.clearTimeout(retry)
  queue?.stop()
  update({busy:'connecting'})
  try {
    const previous=useAI.getState().previous
    const result=await ai.connect({...input,lang:useData.getState().lang,replace:!!previous})
    if(id!==attempt)return
    if(previous&&(result.error||!result.provider)){
      update({account:{returning:previous.returning,error:result.error||'connection'},busy:undefined})
      return
    }
    if(result.provider&&!result.error&&approved.size){
      pref(({local})=>({local:{...local,letters:local.letters.map(l=>approved.has(l.id)?{...l,history:undefined}:l)}}))
    }
    if(previous&&result.provider&&!result.error)pref(s=>({translation:{...s.translation,cloud:false}}))
    failures=0
    apply(result)
  }catch{if(id===attempt)update(s=>({account:{...s.account,error:'connection'},busy:undefined}))}
}
export function cancelConnection(){
  if(useAI.getState().busy!=='connecting')return
  const id=++attempt
  const prior=useAI.getState().previous||useAI.getState().account
  const ai=window.breeze?.ai
  ai?.cancel()
  update({busy:undefined})
  // A previous ChatGPT session may still be revoking after a replacement was saved.
  void ai?.status().then(current=>{
    if(id!==attempt||!current.provider)return
    if(current.provider!==prior.provider||current.model!==prior.model||current.base!==prior.base||
      current.account!==prior.account||current.since!==prior.since)apply(current)
  }).catch(()=>{})
}
export async function resumeAI(){
  const ai=window.breeze?.ai
  if(!ai||useAI.getState().busy)return
  window.clearTimeout(retry)
  try {apply(await ai.resume())}catch{update(s=>({account:{...s.account,error:'connection'}}))}
}
export async function disconnectAI(){
  const ai=window.breeze?.ai
  if(!ai||useAI.getState().busy)return
  attempt++
  pref(s=>({translation:{...s.translation,cloud:false}}))
  window.clearTimeout(retry)
  queue?.stop()
  update({busy:'disconnecting'})
  try {apply(await ai.disconnect())}catch{update({account:{error:'storage'},busy:undefined})}
}
