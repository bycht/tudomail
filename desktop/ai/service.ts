import {randomUUID} from 'node:crypto'
import { ASTRA_MODEL,excerpt,viewGoal,earlierContext,topicName } from '../../src/prepared.ts'
import { topicLimit } from '../../src/prepareQueue.ts'
import { modelKinds } from '../../src/cards/spec.ts'
import { tones } from '../../src/prefs.ts'
import type { AccountState, APIInput, APIResult, Connection, MailExcerpt, Preparation } from '../../src/prepared.ts'
import { endpoint, inspectKey, validKey } from './api.ts'
import { canDesign } from '../../src/actionPolicy.ts'
import type { CheckedKey, ProviderKey } from './api.ts'
import { validLanguage } from '../../src/i18n.ts'
import { canUsePlan, Denied, refresh, revoke, signIn } from './oauth.ts'
import type { Grant, Registration } from './oauth.ts'
import { planModel, generate } from './generate.ts'
import { translateMail, translationInput } from './translate.ts'
import type { TranslationResult } from '../../src/translationApi.ts'
import { AIError, failure,resource } from './http.ts'
import type { Transport } from './http.ts'

type Active={provider:'chatgpt',grant:Grant,model:string}|(ProviderKey & {model:string})
type Work='prepare'|'translate'|'reply'
// The reader is told that it took two minutes.
const timeout=120_000
const refreshWindow=90_000
// Do not silently send an old key to a new destination or upgrade a metered
// API connection. An existing ChatGPT grant can rediscover Astra in its own catalog.
function needsSwitch(active:Active){
  return active.provider!=='chatgpt'&&(active.provider!=='openai'||active.base!==resource||active.model!==ASTRA_MODEL)
}
type RecordData={host:string,since?:number,profile?:Registration,active?:Active,welcomed?:boolean,pause?:'login'|'limit'|'unavailable'}
export type Persistence={read:()=>Promise<RecordData|undefined>,write:(value:RecordData,signal?:AbortSignal)=>Promise<void>}

export async function createAssistant(storage:Persistence,open:(url:string)=>Promise<void>,http:Transport=fetch,planHttp:Transport=http){
  let saved:RecordData={host:'urn:uuid:'+randomUUID()}
  let storageFailed=false
  let operation:AbortController|undefined
  let revision=0
  let translationRevision=0
  let inference:{kind:Work,done:Promise<void>,release:()=>void,waiting:boolean}|undefined
  let reply:AbortController|undefined
  let disconnecting=false
  let pausing:{reason:NonNullable<RecordData['pause']>,controller:AbortController,done:Promise<void>}|undefined
  let checked:CheckedKey|undefined
  let expiration:ReturnType<typeof setTimeout>|undefined
  function clearKey(){
    if(expiration)clearTimeout(expiration)
    checked=undefined
  }
  async function checkKey(input:APIInput):Promise<APIResult>{
    clearKey()
    stopForAccountChange()
    if(disconnecting||pausing||storageFailed||operation||!input||!!saved.active!==(input.replace===true))return {error:'cancelled'}
    if(input.provider!=='openai')return {error:'endpoint'}
    let account:ProviderKey
    if(input.reuse===true){
      // The saved secret can only be used with its original provider and endpoint.
      const current=saved.active
      if(!current||current.provider!=='openai'||current.base!==resource)return {error:'key'}
      account={provider:current.provider,base:current.base,key:current.key}
    }else{
      const base=endpoint(input)
      if(!base)return {error:'endpoint'}
      if(!validKey(input.key))return {error:'key'}
      account={provider:input.provider,key:input.key,base}
    }
    const controller=operation=new AbortController()
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(20_000)])
    try {
      const item=await inspectKey(http,signal,account)
      signal.throwIfAborted()
      if(!item.view.models.length)return {error:'models'}
      checked={...item,reuse:input.reuse===true}
      expiration=setTimeout(clearKey,5*60_000)
      expiration.unref()
      return item.view
    }catch(err){
      const reason=failure(err,controller.signal)
      if(reason==='cancelled'||reason==='limit'||reason==='offline')return {error:reason}
      return {error:reason==='login'?'key':'models'}
    }finally{if(operation===controller)operation=undefined}
  }
  try{saved=await storage.read()||saved}catch{storageFailed=true}
  async function commit(next:RecordData,signal?:AbortSignal){
    signal?.throwIfAborted()
    try {await storage.write(next,signal);signal?.throwIfAborted();saved=next;storageFailed=false}
    catch{signal?.throwIfAborted();storageFailed=true;throw new AIError('storage')}
  }
  function status():AccountState{
    const {active,profile,pause}=saved
    if(storageFailed)return {error:'storage'}
    const returning=profile?.email||(profile?'Saved account':undefined)
    if(!active)return {returning}
    if(needsSwitch(active))return {provider:active.provider,since:saved.since,error:'legacy'}
    const error=active.provider==='chatgpt'&&!canUsePlan(active.grant)?'scope':pause
    return {provider:active.provider,base:active.provider==='chatgpt'?undefined:active.base,since:saved.since,account:active.provider==='chatgpt'?returning:undefined,model:ASTRA_MODEL,error}
  }
  function releaseOperation(){
    inference?.release()
    inference=undefined
    operation?.abort()
    operation=undefined
  }
  // A Today job may become obsolete while waiting for a translation.
  // Cancel that waiter without interrupting a reader or editor.
  function cancelCurrent(){
    clearKey()
    revision++
    if(inference&&inference.kind!=='prepare'){inference.waiting=false;return}
    releaseOperation()
  }
  function cancelReplyTranslation(){
    reply?.abort()
    reply=undefined
    if(inference?.kind==='reply')releaseOperation()
  }
  function cancel(){
    cancelCurrent()
    cancelTranslation()
    pausing?.controller.abort()
    pausing=undefined
  }
  function cancelTranslation(){
    cancelReplyTranslation()
    translationRevision++
    if(inference?.kind==='translate')releaseOperation()
    else if(inference)inference.waiting=false
  }
  function stopForAccountChange(){
    revision++
    cancelTranslation()
  }
  async function connect(input:Connection):Promise<AccountState>{
    if(storageFailed)return {error:'storage'}
    stopForAccountChange()
    if(disconnecting||pausing||operation||!input||typeof input.includeExisting!=='boolean'||!['chatgpt','openai'].includes(input.provider))return {error:'connection'}
    const prior=saved.active
    const registration=saved.profile
    if(prior&&!input.replace&&(input.provider!=='chatgpt'||!status().error||prior.provider!==input.provider))return {error:'connection'}
    if(!prior&&input.replace)return {error:'connection'}
    const since=prior&&!input.replace?saved.since:input.includeExisting?undefined:Date.now()
    async function finish(welcome=false):Promise<AccountState>{
      const state=status()
      const signOut=prior?.provider==='chatgpt'&&registration&&
        (saved.active?.provider!=='chatgpt'||saved.profile?.client!==registration.client)
      const revokeWarning=signOut?!await revoke(planHttp,registration,prior.grant):false
      return {...state,welcome,revokeWarning}
    }
    const controller=operation=new AbortController()
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(180_000)])
    try{
      if(input.provider==='chatgpt'){
        await commit(saved,signal) // Persist the installation identity before starting registration.
        const previous=input.returning?saved.profile:undefined
        const {profile,grant}=await signIn(planHttp,open,signal,saved.host,previous,status().error==='scope',validLanguage(input.lang))
        signal.throwIfAborted()
        const allowed=canUsePlan(grant)
        if(!allowed&&prior&&input.replace)return {error:'scope'}
        const model=allowed?await planModel(planHttp,signal,grant.access):''
        const welcome=allowed&&!saved.welcomed
        await commit({...saved,since,profile,welcomed:allowed||saved.welcomed,
          active:{provider:'chatgpt',model,grant},pause:undefined},signal)
        return finish(welcome)
      }
      const item=checked
      clearKey()
      if(!item||item.view.id!==input.id||item.expires<=Date.now()||item.account.provider!==input.provider||
        input.model!==ASTRA_MODEL||!item.view.models.includes(ASTRA_MODEL))return {...status(),error:'expired'}
      await commit({...saved,since:item.reuse?saved.since:since,active:{...item.account,model:ASTRA_MODEL},pause:undefined},signal)
      return finish()
    }catch(err){
      const reason=failure(err,controller.signal)
      if(reason==='cancelled')return {error:'connection'}
      if(err instanceof Denied)return {...status(),error:'denied'}
      if(input.provider==='chatgpt'&&err instanceof AIError&&err.setupError)return {...status(),error:err.setupError}
      return {...status(),error:reason==='invalid'?'connection':reason}
    }finally{if(operation===controller)operation=undefined}
  }
  async function disconnect():Promise<AccountState>{
    if(disconnecting)return {error:'connection'}
    disconnecting=true
    cancel()
    const {profile,active}=saved
    try{await commit({host:saved.host,welcomed:saved.welcomed,profile})}
    catch{return {error:'storage'}}
    finally{disconnecting=false}
    if(active?.provider==='chatgpt'&&profile && !await revoke(planHttp,profile,active.grant))
      return {...status(),error:'unconfirmed'}
    return status()
  }
  async function prepare(raw:unknown):Promise<Preparation>{
    const input=excerpt(raw)
    if(!input)return {error:'invalid'}
    const goal=(raw as MailExcerpt).goal
    if(goal!==undefined){
      input.goal=viewGoal(goal)
      if(!input.goal||!canDesign(input,input.goal))return {error:'invalid'}
      // A fixed diagnostic only. Never forward a program, exception or local field contents.
      const {retryView}=raw as MailExcerpt
      if(retryView===true||retryView==='click'||retryView==='input')input.retryView=retryView
    }
    const arrived=(raw as MailExcerpt).arrived
    if(!input.goal){
      const sent=(raw as MailExcerpt).sentAt
      if(typeof sent==='number'&&Number.isFinite(sent))input.sentAt=sent
      if(typeof arrived==='number'&&Number.isFinite(arrived))input.arrived=arrived
      const earlier=earlierContext((raw as MailExcerpt).earlier,input.sentAt,saved.since)
      if(earlier)input.earlier=earlier
      if((raw as MailExcerpt).subscription===true)input.subscription=true
      const {topics,as,tone}=raw as MailExcerpt
      if(Array.isArray(topics)&&!input.subscription)input.topics=topics.slice(0,topicLimit).map(topicName).filter(Boolean)
      if(as&&modelKinds.includes(as))input.as=as
      if(tone&&tones.includes(tone))input.tone=tone
    }
    if(saved.since&&(typeof arrived!=='number'||!Number.isFinite(arrived)||arrived<saved.since))return {error:'disabled'}
    return run('prepare',(network,signal,credential)=>generate(network,signal,credential,{...input,lang:validLanguage((raw as MailExcerpt).lang)}))
  }
  async function translate(raw:unknown):Promise<TranslationResult>{
    const input=translationInput(raw)
    if('error' in input)return input
    const draft=input.purpose==='reply'||input.purpose==='rewrite'
    if(checked||operation&&!inference)return {error:'busy'}
    if(draft){
      if(reply||inference?.kind==='reply'||operation&&!readyForReply())return {error:'busy'}
    }else if(inference&&(inference.kind!=='prepare'||inference.waiting))return {error:'busy'}
    return run(draft?'reply':'translate',(network,signal,credential)=>translateMail(network,signal,credential,input))
  }
  // While a reply is running, another caller must never need to rotate the
  // grant it is using. A near-expiry grant or a catalog upgrade stays serial.
  function readyForReply(){
    const active=saved.active
    return active&&active.model===ASTRA_MODEL&&!needsSwitch(active)&&
      (active.provider!=='chatgpt'||active.grant.expires>Date.now()+refreshWindow+timeout)
  }
  // Billing and authentication pauses belong to the connection. A concurrent
  // request can finish, but neither lane may start again until resume.
  async function pause(reason:NonNullable<RecordData['pause']>){
    if(saved.pause)return
    if(pausing)return pausing.done
    const controller=new AbortController()
    const job=pausing={reason,controller,done:commit({...saved,pause:reason},controller.signal)}
    try{await job.done}finally{if(pausing===job)pausing=undefined}
  }
  async function run<T>(kind:Work,generateResult:(network:Transport,signal:AbortSignal,credential:string)=>Promise<T>):Promise<T|Extract<Preparation,{error:string}>>{
    if(kind!=='reply'&&inference&&inference.kind!==kind&&!inference.waiting){
      const stamp=revision,translationStamp=translationRevision
      inference.waiting=true
      await inference.done
      if(revision!==stamp||kind==='translate'&&translationRevision!==translationStamp)return {error:'cancelled'}
    }
    const {active,profile}=saved
    if(disconnecting||!active||storageFailed||needsSwitch(active))return {error:'disabled'}
    const independent=kind==='reply'&&readyForReply()
    if(operation&&!independent)return {error:'offline'}
    if(saved.pause)return {error:saved.pause}
    if(pausing)return {error:pausing.reason}
    const controller=new AbortController()
    const {promise,resolve}=Promise.withResolvers<void>()
    if(independent)reply=controller
    else{
      operation=controller
      inference={kind,done:promise,release:resolve,waiting:false}
    }
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(timeout)])
    try {
      let credential:string
      if(active.provider==='chatgpt'){
        if(!profile||!canUsePlan(active.grant))return {error:'disabled'}
        let grant=active.grant
        if(grant.expires<=Date.now()+refreshWindow){
          grant=await refresh(planHttp,signal,profile.client,grant)
          signal.throwIfAborted()
          await commit({...saved,active:{...active,grant}},signal)
          if(!canUsePlan(grant))return {error:'disabled'}
        }
        credential=grant.access
      }else credential=active.key
      const network=active.provider==='chatgpt'?planHttp:http
      if(active.provider==='chatgpt'&&active.model!==ASTRA_MODEL){
        const model=await planModel(network,signal,credential)
        signal.throwIfAborted()
        // Preserve any freshly rotated grant, the history boundary and consent.
        if(saved.active?.provider!=='chatgpt')return {error:'disabled'}
        await commit({...saved,active:{...saved.active,model}},signal)
      }
      signal.throwIfAborted()
      const result=await generateResult(network,signal,credential)
      signal.throwIfAborted()
      return result
    }catch(err){
      // One email that takes too long must not hold up the others.
      if(kind==='prepare'&&!controller.signal.aborted&&signal.aborted)return {error:'slow'}
      const reason=failure(err,controller.signal)
      if(reason==='limit'||reason==='login'||reason==='unavailable'){
        try{await pause(reason)}catch{return {error:'disabled'}}
      }
      return {error:reason==='storage'||reason==='connection'?'disabled':reason}
    }finally{
      if(operation===controller){operation=undefined;inference=undefined}
      if(reply===controller)reply=undefined
      resolve()
    }
  }
  async function resume():Promise<AccountState>{
    if(pausing)try{await pausing.done}catch{return status()}
    if(saved.active&&needsSwitch(saved.active))return status()
    if(saved.pause && saved.pause!=='login'){
      try {await commit({...saved,pause:undefined})}catch{return {error:'storage'}}
    }
    return status()
  }
  /** The reader agreed that mail from before the connection may be read as well. */
  async function allowEarlier():Promise<AccountState>{
    if(saved.active&&saved.since)try{await commit({...saved,since:undefined})}catch{return {error:'storage'}}
    return status()
  }
  return {allowEarlier,status,checkKey,clearKey,connect,disconnect,cancel,cancelCurrent,prepare,translate,cancelTranslation,cancelReplyTranslation,resume}
}
