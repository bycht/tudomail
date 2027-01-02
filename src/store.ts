import {setLanguage,validLanguage,type Language} from './i18n.ts'
import {localizedInbox} from './samples.ts'
import {scheduleInbox} from './inboxReminder.ts'
import type {ReminderMode} from './mailActions.ts'
import {create} from 'zustand'
import type {AccountState} from './prepared.ts'
import {createStore,get,set} from 'idb-keyval'
import {now,setSampleClock} from './clock.ts'
import {complete,id,isAddress,moveLetter,addLocalMail,archiveRule} from './model.ts'
import type {Box,Draft,Inbox,Letter,Result} from './model.ts'
import {demoAddress,demoInbox,demoName,migrateResults} from './seed.ts'
import {reconcileFollowUps,scheduleFollowUp,waiting} from './followUp.ts'
import type {MailboxLabels} from './identities.ts'
import type {ContactAvatar,ContactBook} from './contacts.ts'
import {settleReply} from './mailAccounts.ts'
import {inboxMode,type InboxMode} from './inboxMode.ts'
import {translationPreferences,type TranslationPreferences} from './translationCore.ts'
import {preferences,type Preferences} from './prefs.ts'
import {readKept,whatToKeep,writeKept} from './safe.ts'
import type {Route} from './lists.ts'

// The mail and the settings on this device. Where the reader is looking lives in view.ts.
interface Data extends Preferences {
  demo:Inbox
  local:Inbox
  box:Box
  name:string
  named?:boolean
  face?:ContactAvatar
  theme:'light'|'dark'|'system'
  lang:Language
  translation:TranslationPreferences
  motion:boolean
  inboxMode:InboxMode
  labels:MailboxLabels
  notifyCodes:boolean
  notifyFollowUps:boolean
  onlineLogos:boolean
  autoMailImages?:boolean
}
const systemLanguage=():Language=>{
  const lang=typeof navigator==='undefined'?'en':navigator.language||'en'
  return /^zh/i.test(lang)?'zh-CN':/^ja/i.test(lang)?'ja':'en'
}
const fresh:Data={demo:demoInbox(),local:{letters:[],drafts:[]},box:'demo',name:demoName,theme:'system',lang:'en',motion:true,
  inboxMode:'list',labels:{},notifyCodes:true,notifyFollowUps:true,onlineLogos:true,translation:translationPreferences(),...preferences()}
export const useData=create<Data>(()=>fresh)
// Keep the stored inbox canonical. Language changes only affect the view.
useData.subscribe((next,prev)=>{if(next.lang!==prev.lang)setLanguage(next.lang)})
// All cards in a feed share the same localized snapshot, even in a large mailbox.
const inboxViews=new WeakMap<Inbox,{lang:Language,demo:boolean,value:Inbox}>()
const localizedLetters=new WeakMap<Letter[],{lang:Language,demo:boolean,letters:Letter[]}>()
export function visibleInbox(state:Data){
  const {lang}=state
  const box=state[state.box]
  if(lang==='en')return box
  const demo=state.box==='demo'
  const cached=inboxViews.get(box)
  if(cached?.lang===lang&&cached.demo===demo)return cached.value
  // Saving each draft keystroke changes the box, but leaves the mail intact.
  // Keep the same translated list so the inbox can reuse its contact index.
  const old=localizedLetters.get(box.letters)
  const value=old?.lang===lang&&old.demo===demo?{...box,letters:old.letters}:localizedInbox(box,demo,lang)
  localizedLetters.set(box.letters,{lang,demo,letters:value.letters})
  inboxViews.set(box,{lang,demo,value})
  return value
}
export const useInbox=()=>useData(visibleInbox)
// Alex is the person in the sample. Nobody else is called that until they say so.
export const ownName=(s:Pick<Data,'name'|'named'>)=>s.named||s.name!==demoName?s.name:''
const shownName=(s:Data)=>s.box==='demo'?s.name:ownName(s)
export const useProfileName=()=>useData(shownName)
/** The name for something real, also while the sample is open. */
export const useOwnName=()=>useData(ownName)
/** What others see as the sender, unless the reader never said. */
export const profileName=()=>shownName(data()).trim()
export const useDemo=()=>useData(s=>s.box==='demo')
const data=useData.getState
export const inbox=()=>data()[data().box]
export const shownInbox=()=>visibleInbox(data())
export const pref=useData.setState

type AI={
  account:AccountState
  progress:ReadonlySet<string>
  designing?:string
  busy?:'connecting'|'disconnecting'
}
export const useAI=create<AI>(()=>({account:{},progress:new Set()}))

export function saveBox(next:Inbox,box=data().box){
  pref(box==='demo'?{demo:next}:{local:next})
}
export function saveContacts(contacts:ContactBook){
  const box=data().box,previous=inbox().contacts
  saveBox({...inbox(),contacts})
  return ()=>{
    const current=data()[box]
    if(current.contacts===contacts)saveBox({...current,contacts:previous},box)
  }
}
export function importLetters(letters:Letter[]){
  const {updated,added,restored}=addLocalMail(data().local,letters.map(l=>({...l,arrived:Date.now()})))
  const kept=added.filter(l=>l.folder==='archive').length
  saveBox(updated,'local')
  return {added,restored,kept,repeated:letters.length-added.length-restored}
}
export function routeSubscriptions(messages:Letter[],route:Route){
  const box=data().box,before=inbox(),targets=new Set<string>()
  const made=messages.map(l=>archiveRule(l)).filter(rule=>!!rule)
  const keys=new Set(made.map(rule=>rule.key))
  if(!keys.size)return ()=>{}
  const others=(list=before.rules)=>(list||[]).filter(r=>!keys.has(r.key))
  const unique=[...new Map(made.map(rule=>[rule.key,rule])).values()]
  if(route==='done')for(const l of messages)if(l.folder==='inbox')targets.add(l.id)
  saveBox({...before,rules:[...others(),...(route==='done'?unique:[])],
    inboxRules:[...others(before.inboxRules),...(route==='inbox'?unique:[])],
    letters:targets.size?before.letters.map(l=>targets.has(l.id)?moveLetter(l,'archive'):l):before.letters})
  return ()=>{
    const now=data()[box]
    saveBox({...now,rules:before.rules,inboxRules:before.inboxRules,
      letters:now.letters.map(l=>targets.has(l.id)&&l.folder==='archive'?{...l,folder:'inbox',previous:undefined}:l)},box)
  }
}

/** Change some letters and get back the function that undoes exactly this change. */
export function updateLetters(ids:string[],patch:Partial<Letter>|((l:Letter)=>Letter)){
  const box=data().box,records=inbox(),chosen=new Set(ids)
  const before=new Map<string,Letter>(),after=new Map<string,Letter>()
  const letters=records.letters.map(l=>{
    if(!chosen.has(l.id))return l
    before.set(l.id,l)
    const next=typeof patch==='function'?patch(l):{...l,...patch}
    after.set(l.id,next)
    return next
  })
  if(before.size)saveBox({...records,letters})
  return ()=>{
    const current=data()[box]
    const reverted=current.letters.map(l=>{
      const old=before.get(l.id),updated=after.get(l.id)
      if(!old||!updated)return l
      // Keep anything that arrived on the letter in the meantime.
      const rollback=Object.fromEntries(Object.keys({...old,...updated}).filter(key=>{
        const k=key as keyof Letter
        return updated[k]!==old[k]&&l[k]===updated[k]
      }).map(key=>[key,old[key as keyof Letter]]))
      const next={...l,...rollback}
      for(const key of Object.keys(rollback))if(!(key in old))delete next[key as keyof Letter]
      return next
    })
    saveBox({...current,letters:reconcileFollowUps(reverted)},box)
  }
}
export function removeForever(ids:string[]){
  const m=inbox()
  saveBox({...m,letters:m.letters.filter(l=>!ids.includes(l.id)||l.folder!=='trash')})
}
// Replied, paid or ticked: it is finished, and it leaves the inbox for Done.
export function finish(ids:string[],result:Result,how:string){
  return updateLetters(ids,l=>({...(l.folder==='inbox'?moveLetter(l,'archive'):l),...complete(result,now(),how),
    pinned:undefined,remindAt:undefined,...(waiting(l)?{followUp:{...l.followUp,closed:true}}:{})}))
}
// The card leaves as soon as the reply is on its way. Until delivery the letter remembers
// the draft, so an undo, a refusal or a restart puts it back where it was.
export function beginReply(id:string,draft:string,how:string){
  return updateLetters([id],l=>l.folder==='sent'?waiting(l)?{...l,followUp:{...l.followUp,closed:true},sending:draft}:l:l.result||l.folder==='trash'?l:
    {...(l.folder==='inbox'?moveLetter(l,'archive'):l),...complete('Replied',now(),how),pinned:undefined,remindAt:undefined,sending:draft})
}
function resumeReplies(box:Inbox):Inbox{
  return {...box,letters:box.letters.map(l=>{
    if(!l.sending)return l
    if(l.folder==='sent'){
      const {sending:_,followUp,...rest}=l
      return {...rest,...(followUp?{followUp:{...followUp,closed:undefined}}:{})}
    }
    const {sending:_,result:__,finished:___,how:____,...rest}=l
    return {...rest,folder:'inbox' as const}
  })}
}
export const answered=(l:Letter)=>l.result==='Replied'
/** Back to the inbox. Its card returns too, unless the answer already went out. */
export function putBack(ids:string[]){
  return updateLetters(ids,l=>({...(l.folder==='archive'?{...l,folder:'inbox' as const,previous:undefined,back:now()}:l),
    ...(answered(l)?{}:{result:undefined,finished:undefined,how:undefined}),...(l.followUp?.closed?{followUp:{...l.followUp,closed:undefined}}:{})}))
}
export function snooze(ids:string[],when:number,mode?:ReminderMode,label?:string,slot?:number){
  return updateLetters(ids,l=>{
    if(l.folder==='sent'){
      if(l.followUp?.replyId)return l
      return reconcileFollowUps([{...l,followUp:{due:when}},...inbox().letters.filter(m=>m.remote)])[0]
    }
    return {...scheduleInbox(l,when,mode,label,now(),slot),putOff:now()}
  })
}
export function saveDraft(draft:Draft){
  const account=inbox()
  const drafts=account.drafts.filter(d=>d.id!==draft.id&&(!draft.parent||draft.parent!==d.parent))
  if(draft.followDays||draft.sendAt||draft.files?.length||draft.cc?.trim()||draft.bcc?.trim()||
    (draft.parent?draft.text.trim():draft.text.trim()||draft.to.trim()||draft.subject.trim()))drafts.unshift({...draft,time:now()})
  saveBox({...account,drafts})
}
export function dropDraft(id:string){
  const account=inbox()
  saveBox({...account,drafts:account.drafts.filter(d=>d.id!==id)})
}
export function sendDemo(draft:Draft,authored?:Letter['authored']){
  const to=draft.to.split(/[,;，；]/).map(s=>s.trim()).filter(Boolean)
  if(!to.length||!to.every(isAddress)||(!draft.text.trim()&&!draft.files?.length))return false
  const m=data().demo
  if(!m.drafts.some(d=>d.id===draft.id))return false
  const timestamp=now()
  const mail:Letter={id:id(),address:demoAddress,from:'Me',to:draft.to,cc:draft.cc,followUp:scheduleFollowUp(draft,timestamp),
    subject:draft.subject.trim()||'(No subject)',text:draft.text.trim(),time:timestamp,kind:'read',folder:'sent',read:true,
    files:draft.files?.map(f=>f.name),reference:draft.parent,authored}
  const letters=[mail,...m.letters.map(l=>l.id!==draft.parent?l:l.folder==='sent'?l.sending||waiting(l)?{...l,sending:undefined,followUp:undefined}:l:settleReply(l,timestamp))]
  saveBox({...m,letters,drafts:m.drafts.filter(d=>d.id!==draft.id)},'demo')
  return true
}

let stored=Promise.resolve()
export const persisted=()=>stored
// The view subscribes to this, so a full disk is said once and in one place.
/** broken: the saved mail cannot be read. again: how many emails are being received once more. */
export const useStorage=create<{failed:boolean,broken?:string,again?:number}>(()=>({failed:false}))
export const canSave=()=>!useStorage.getState().failed
function dbFailure(){useStorage.setState({failed:true})}
// The workspace is saved on every draft edit. Keep large mail layouts and
// inline pictures out of the serialized record, with their lifetime still
// tied to the letter in this same IndexedDB transaction.
const bodies=new WeakMap<import('./mailBody.ts').MailBody,Blob>()
function forStorage(state:Data){
  const letters=state.local.letters.map(l=>{
    const body=l.bodyHtml
    if(!body||body instanceof Blob||!body.images&&!body.css&&body.tree.length<4096)return l
    let value=bodies.get(body)
    if(!value){
      value=new Blob([JSON.stringify(body)],{type:'application/json'})
      bodies.set(body,value)
    }
    return {...l,bodyHtml:value}
  })
  return {...state,local:{...state.local,letters}}
}
// Before Done existed, finished mail stayed in the inbox with a result on it.
function settle(box:Inbox):Inbox{
  return {...box,letters:box.letters.map(l=>{
    const moved=l.folder==='inbox'&&l.result&&l.result!=='Confirmation needed'&&l.how===undefined?moveLetter(l,'archive'):l
    return moved.folder==='archive'&&moved.finished===undefined&&moved.previous!=='sent'?{...moved,finished:moved.time}:moved
  })}
}
let database:ReturnType<typeof createStore>|undefined
export async function retryStorage(){
  if(!database)return false
  try{
    await set('account',forStorage(data()),database)
    useStorage.setState({failed:false})
    return true
  }catch{return false}
}
/** Open the sample from the beginning, or go back to real mail. */
export function useSample(on:boolean){
  setSampleClock(on?Date.now():undefined)
  pref(on?{box:'demo',demo:demoInbox()}:{box:'local'})
}
const isWhole=(v:unknown):v is Data=>{
  const d=v as Data|undefined
  return Array.isArray(d?.demo?.letters)&&Array.isArray(d?.local?.letters)&&(d?.box==='demo'||d?.box==='local')
}
function adopt(v:Data){
  pref({...preferences(v),...v,inboxMode:inboxMode(v.inboxMode),lang:validLanguage(v.lang),translation:translationPreferences(v.translation),
    local:settle(resumeReplies(migrateResults(v.local))),name:v.name||demoName,demo:demoInbox()})
}
const open=()=>database=createStore('breezemail-v1','workspace')
let guard:ReturnType<typeof setTimeout>|undefined
/** From here on every change is saved, and the reader's own things once more on the side. */
async function keepSaving(store:NonNullable<typeof database>){
  await set('account',forStorage(data()),store)
  if(data().box==='demo')setSampleClock(Date.now())
  useData.subscribe((state,before)=>{
    stored=set('account',forStorage(state),store).then(()=>{
      if(useStorage.getState().failed)useStorage.setState({failed:false})
    }).catch(dbFailure)
    if(state.local===before.local||guard)return
    guard=setTimeout(()=>{
      guard=undefined
      const {demo:_,local,...rest}=data()
      if(local.letters.length||local.drafts.length)writeKept(whatToKeep(local,JSON.parse(JSON.stringify(rest)),Date.now()))
    },8000)
  })
}
export async function hydrate(){
  pref({lang:systemLanguage()})
  try{
    const store=open()
    let v:unknown,fault=''
    try{v=await get('account',store)}catch(e){fault=e instanceof Error?e.message:String(e)}
    // Nothing is written over a file that held mail and cannot be read any more.
    const lost=fault||v===undefined?!!readKept()?.count:!isWhole(v)
    if(lost){
      if(data().local.letters.length===0)pref({lang:validLanguage(readKept()?.prefs.lang??data().lang)})
      useStorage.setState({broken:'store/open: '+(fault||(v===undefined?'empty':'malformed'))})
      return
    }
    if(fault)throw Error(fault)
    if(isWhole(v))adopt(v)
    await keepSaving(store)
  }catch{dbFailure()}
}
/** Try once more to read what is there. */
export async function reopen(){
  try{
    const store=database??open(),v=await get('account',store)
    if(!isWhole(v))return false
    adopt(v)
    await keepSaving(store)
    useStorage.setState({broken:undefined})
    return true
  }catch{return false}
}
/** A new, empty file with everything that was kept apart. The mail itself comes from the server again. */
export async function startOver(){
  const kept=readKept()
  const prefs=(kept?.prefs||{}) as Partial<Data>
  pref({...preferences(prefs),...prefs,lang:validLanguage(prefs.lang),translation:translationPreferences(prefs.translation),inboxMode:inboxMode(prefs.inboxMode),welcomed:true,box:'local',
    local:{letters:[],drafts:kept?.drafts||[],contacts:kept?.contacts,rules:kept?.rules,inboxRules:kept?.inboxRules},demo:demoInbox()})
  try{
    try{await keepSaving(database??open())}
    catch{
      // The file cannot even be opened, so there is no connection that could hold it back.
      await new Promise<void>(done=>{
        const gone=indexedDB.deleteDatabase('breezemail-v1')
        gone.onsuccess=gone.onerror=gone.onblocked=()=>done()
      })
      await keepSaving(open())
    }
  }catch{dbFailure()}
  useStorage.setState({broken:undefined,again:kept?.count||0})
}
