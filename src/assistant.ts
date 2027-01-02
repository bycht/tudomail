import { tr } from './i18n.ts'
import { toast } from './toast.ts'
import { eligible, excerpt } from './prepared.ts'
import type { AccountState } from './prepared.ts'
import type { DesktopBridge } from '../desktop/bridge.ts'
import { createPreparationQueue, doubted } from './prepareQueue.ts'
import { sourceKey, type Letter } from './model.ts'
import type { MailExcerpt,Preparation } from './prepared.ts'
import { canSave, pref, useAI, useData, useStorage } from './store.ts'
import { isWriting, useView, view } from './view.ts'
import { impostorOf } from './impostor.ts'

type Connection=Parameters<DesktopBridge['ai']['connect']>[0]
const update=useAI.setState
let queue:ReturnType<typeof createPreparationQueue>|undefined
let retry:number|undefined
let failures=0
let attempt=0

export async function designView(letter:Letter,goal:string,signal:AbortSignal,retry?:MailExcerpt['retryView']):Promise<Preparation>{
  const {account,busy,designing}=useAI.getState()
  if(!queue||busy||designing||account.error||!account.provider||useData.getState().box!=='local'||
    !canSave())return {error:'disabled'}
  update({designing:letter.id})
  try{return await queue.createView(letter,goal,signal,retry)}
  finally{update({designing:undefined})}
}

// Mail that seems to ask for something keeps a place on Today when the assistant may not or
// cannot read it. The stand-ins go as soon as it is at work again.
function standIn(){
  const {account}=useAI.getState(),{local,autoRead}=useData.getState(),since=account.since||0
  if(!account.provider||!canSave())return
  const halted=!!account.error&&account.error!=='offline'&&autoRead,places=new Map<string,'paused'|'secret'>()
  for(const l of local.letters){
    if(l.kind!=='reply'&&l.kind!=='offer'||l.folder!=='inbox'||l.history||l.plan||l.reviewed||l.result||l.later||l.code||(l.arrived||0)<since||impostorOf(l))continue
    if(!excerpt(l)&&l.text.trim())places.set(l.id,'secret')
    else if(halted)places.set(l.id,'paused')
  }
  if(places.size)pref({local:{...local,letters:local.letters.map(l=>places.has(l.id)?{...l,plan:doubted(l,places.get(l.id)!)}:l)}})
}
function dropStandIns(all=false){
  const {local}=useData.getState(),stale=(l:Letter)=>l.plan?.provisional&&(l.plan.doubt?.why==='paused'||all&&l.plan.doubt?.why==='secret')
  if(local.letters.some(stale))pref({local:{...local,letters:local.letters.map(l=>stale(l)?{...l,plan:undefined}:l)}})
}
function apply(account:AccountState){
  update({account,busy:undefined})
  if(!account.error)dropStandIns(!account.provider)
  standIn()
  if(account.revokeWarning)toast(tr('Your new connection is active. Review your previous connection in ChatGPT settings.'))
  if(account.provider && !account.error)queue?.start(account.since)
}
export async function startAssistant(){
  const ai=window.breeze?.ai
  if(!ai||queue)return
  queue=createPreparationQueue({
    read:()=>useData.getState().local,
    kindOf:l=>l.cast??useData.getState().casts[sourceKey(l)],
    editing:isWriting,
    wants:l=>(useData.getState().autoRead||asked.has(l.id))&&!l.trouble&&!impostorOf(l),
    write:local=>{failures=0;pref({local})},
    prepare:async mail=>{
      const {lang,tone,translation:{enabled,reading}}=useData.getState()
      const answer=await ai.prepare({...mail,tone,lang:enabled&&(reading==='en'||reading==='zh-CN'||reading==='ja')?reading:lang})
      if(!('error' in answer))countRead()
      return answer
    },
    cancel:()=>ai.cancel(),
    progress:progress=>update({progress}),
    pause:error=>{
      update(s=>({account:{...s.account,error}}))
      standIn()
      if(error!=='offline'&&!useView.getState().ai&&useView.getState().settings!=='ai'){
        const message=error==='limit'?tr('AI usage limit reached. New requests are paused.'):
          error==='login'?tr('Reconnect your AI account in Settings.'):tr('AI actions are paused. Check your model or account.')
        toast(message,{id:'ai-paused',action:{label:tr('Settings'),onClick:()=>view({settings:'ai'})}})
      }
      if(error==='offline'&&failures<3){
        retry=window.setTimeout(recover,30_000*2**failures++)
      }
    },
  })
  useData.subscribe((next,previous)=>{
    if(next.local===previous.local&&next.autoRead===previous.autoRead)return
    queue?.sync()
    standIn()
  })
  // An edited draft always wins. Never start a new job while storage is unavailable.
  useStorage.subscribe((next,previous)=>{
    if(!previous.failed&&next.failed){queue?.stop();update({account:{error:'storage'}})}
    else if(previous.failed&&!next.failed)void ai.status().then(apply).catch(()=>update({account:{error:'connection'}}))
  })
  useView.subscribe((next,previous)=>{
    if(next.writing!==previous.writing||next.pen?.draft.parent!==previous.pen?.draft.parent)queue?.sync()
  })
  window.addEventListener('online',recover)
  if(!canSave()){update({account:{error:'storage'}});return}
  try {apply(await ai.status())}catch{update({account:{error:'connection'}})}
}
// Letters the reader asked about. They are read even while automatic reading is off.
const asked=new Set<string>()
/** Look at one letter again, as the kind the reader chose if there is one. Asking also lets mail from before the connection be read. */
export function prepareAgain(id:string){
  const since=useAI.getState().account.since||0
  asked.add(id)
  pref(s=>({local:{...s.local,letters:s.local.letters.map(l=>l.id===id?{...l,plan:undefined,reviewed:undefined,history:undefined,arrived:!l.arrived||l.arrived<since?Date.now():l.arrived,kind:l.kind==='action'?'read':l.kind}:l)}}))
}
function countRead(){
  const today=new Date().toDateString()
  pref(s=>({readToday:{day:today,n:s.readToday.day===today?s.readToday.n+1:1}}))
}
/** Show what the assistant makes of a made-up email. Uses a little of the plan. */
export type Trial='card'|'none'|'bad'
export async function tryAI():Promise<Trial>{
  const ai=window.breeze?.ai,{account,busy}=useAI.getState()
  if(!ai||busy||!account.provider||account.error)return 'bad'
  try{
    const answer=await ai.prepare({subject:'Workshop reminder',text:'Please bring your notebook and a pencil to the workshop tomorrow.',arrived:Date.now(),lang:useData.getState().lang})
    if('error' in answer){
      if(answer.error==='login'||answer.error==='limit'||answer.error==='unavailable'){
        const latest=await ai.status()
        if(useAI.getState().account===account&&latest.error)update({account:latest})
      }
      return answer.error==='invalid'?'none':'bad'
    }
    return answer.card?'card':'none'
  }catch{return 'bad'}
}
function recover(){
  window.clearTimeout(retry)
  const {account,busy}=useAI.getState()
  if(!busy&&account.provider&&account.error==='offline'&&canSave())
    apply({...account,error:undefined})
}
/** Also read what had arrived before the connection. */
export async function lookBack(){
  const account=await window.breeze?.ai.allowEarlier?.().catch(()=>undefined)
  if(!account?.provider||account.error)return
  queue?.stop()
  const {local}=useData.getState()
  const ids=new Set(local.letters.filter(l=>l.history&&eligible(l,local)).map(l=>l.id))
  if(ids.size)pref({local:{...local,letters:local.letters.map(l=>ids.has(l.id)?{...l,history:undefined}:l)}})
  apply(account)
}
/** Whether a connection is saved, also one that does not work at the moment. */
export const isConnected=async()=>!!(await window.breeze?.ai.status())?.provider
/** Returns why it did not work. The old connection stays until the new one stands. */
export async function connectAI(input:Connection):Promise<NonNullable<AccountState['error']>|undefined>{
  const ai=window.breeze?.ai
  if(!ai||useAI.getState().busy||!canSave())return 'connection'
  const id=++attempt
  const snapshot=useData.getState().local
  const approved=new Set(input.includeExisting&&!useAI.getState().account.provider?snapshot.letters.filter(l=>l.history&&eligible(l,snapshot)).map(l=>l.id):[])
  window.clearTimeout(retry)
  queue?.stop()
  update({busy:'connecting'})
  try {
    // Signing in again keeps the plan that is there. Everything else takes its place.
    const old=await ai.status(),replace=!!old.provider&&!(input.provider==='chatgpt'&&old.provider==='chatgpt'&&!!old.error)
    const result=await ai.connect({...input,lang:useData.getState().lang,replace})
    if(id!==attempt)return
    if(result.error||!result.provider){
      apply(old.provider?await ai.status():result)
      return result.error||'connection'
    }
    if(approved.size)pref(({local})=>({local:{...local,letters:local.letters.map(l=>approved.has(l.id)?{...l,history:undefined}:l)}}))
    pref(s=>s.translation.reading==='raw'?{}:{translation:{...s.translation,enabled:true,cloud:true}})
    failures=0
    apply(result)
  }catch{
    if(id!==attempt)return
    update(s=>({account:{...s.account,error:'connection'},busy:undefined}))
    return 'connection'
  }
}
export function cancelConnection(){
  if(useAI.getState().busy!=='connecting')return
  const id=++attempt
  const prior=useAI.getState().account
  const ai=window.breeze?.ai
  ai?.cancel()
  update({busy:undefined})
  // The old ChatGPT session may still be revoking after a replacement was saved.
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
