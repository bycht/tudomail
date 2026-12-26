import { setLanguage, validLanguage, type Language, tr, qty } from './i18n.ts'
import { localizedInbox } from './samples.ts'
import { readyReply } from './route.ts'
import {scheduleInbox} from './inboxReminder.ts'
import type {ReminderMode} from './mailActions.ts'
import { create } from 'zustand'
import type { AccountState } from './prepared.ts'
import { createStore, get, set } from 'idb-keyval'
import { toast } from 'sonner'
import { complete, id, isAddress, moveLetter, timeLabel, addLocalMail, archiveRule } from './model.ts'
import type { Box, Draft, Folder, Inbox, Letter, Phase, Result, Section, Sort } from './model.ts'
import { demoAddress, demoInbox, demoName, refreshDemoProfile, migrateResults } from './seed.ts'
import { reconcileFollowUps, scheduleFollowUp, waiting } from './followUp.ts'
import type { MailboxLabels } from './identities.ts'
import { parties, type ContactBook } from './contacts.ts'
import {chatIndex} from './topics.ts'
import {inboxMode,type InboxMode} from './inboxView.ts'
import {translationPreferences,type TranslationPreferences} from './translationCore.ts'

interface Data {
  demo: Inbox
  local: Inbox
  box: Box
  name: string
  named?:boolean
  theme: 'light'|'dark'|'system'
  lang: Language
  translation:TranslationPreferences
  motion: boolean
  sort: Sort
  inboxMode: InboxMode
  folded: boolean
  readerWidth?:number
  labels:MailboxLabels
  notifyCodes:boolean
  notifyFollowUps:boolean
  onlineLogos:boolean
  autoMailImages?:boolean
}
const fresh: Data = {demo:demoInbox(),local:{letters:[],drafts:[]},box:'demo',name:demoName,theme:'light',lang:'en',motion:true,sort:'smart',folded:false,
  inboxMode:'list',labels:{},notifyCodes:true,notifyFollowUps:true,onlineLogos:true,translation:translationPreferences()}
export const useData = create<Data>(()=>fresh)
// Keep the stored inbox canonical. Language changes only affect the view.
useData.subscribe((next,prev)=>{if(next.lang!==prev.lang)setLanguage(next.lang)})
// All cards in a feed share the same localized snapshot, even in a large mailbox.
const inboxViews=new WeakMap<Inbox,{lang:Language,demo:boolean,value:Inbox}>()
const localizedLetters=new WeakMap<Letter[],{lang:Language,demo:boolean,letters:Letter[]}>()
function visibleInbox(state:Data){
  const {lang}=state
  const box=state[state.box]
  if(lang==='en'||state.box==='demo'&&state.translation.enabled)return box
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
export const useProfileName=()=>useData(s=>s.box==='local'&&!s.named&&s.name===demoName?'':s.name)
export const useDemo = () => useData(s=>s.box==='demo')
const data = useData.getState
export const inbox = () => data()[data().box]
export const pref = useData.setState

type AI={
  account:AccountState
  previous?:AccountState
  progress:ReadonlySet<string>
  designing?:string
  busy?:'connecting'|'disconnecting'
}
export const useAI=create<AI>(()=>({account:{},progress:new Set()}))

export function useFeedLetters(){
  const {letters}=useInbox()
  const demo=useDemo()
  const preparing=useAI(s=>s.progress)
  return demo||!preparing.size?letters:letters.filter(l=>!preparing.has(l.id)||l.kind==='newsletter'||!!l.plan?.provisional||readyReply(l))
}

export type Overlay = {type:'letter', id:string,file?:number} | {type:'contact',id:string,memberId?:string} | {type:'compose',draft: Draft,partial?:boolean} |
  {type:'offer',id:string} | {type:'subscriptions', ids:string[]} |
  {type:'snooze',ids:string[],mode?:ReminderMode,suggested?:number,label?:string,slot?:number} | {type:'focus',id:string,order?:string[]} | {type:'search',query?:string,index?:number} |
  {type:'mailSetup',id?:string} | {type:'import',files?:File[]} | {type:'settings'|'ai'|'help'|'account'|'navigation'}
interface View {
  section: Section
  // In Topics, keep a member message ID so loading an older root is harmless.
  chat?:string
  inboxMode:InboxMode
  fromList?:boolean
  chatOrigin?:string
  anchor?:string
  phase: Phase
  now: number
  overlay?: Overlay
  stack: Overlay[]
  editing?: string
  saved: boolean
  ready: boolean
}
export const useView = create<View>(()=>({section:'today',inboxMode:'list',phase:'pending',stack:[],now:Date.now(),saved:true,ready:false}))
export const view = useView.setState
export function show(overlay: Overlay) {
  view(s=>{
    const parent=s.overlay
    if (overlay.type==='import' && parent?.type==='import' && overlay.files) return {overlay}
    // Undo can arrive while the next draft is already open. Bring back the
    // cancelled draft first and resume the other one with its latest edits.
    if(overlay.type==='compose'&&parent?.type==='compose'&&parent.draft.id!==overlay.draft.id){
      const draft=inbox().drafts.find(d=>d.id===parent.draft.id)
      return {overlay,stack:draft?[...s.stack,{...parent,draft}]:s.stack}
    }
    const stack=parent ? [...s.stack,parent] : []
    // A nested reader can link back to the same action. Avoid circular navigation.
    const index=stack.findIndex(p=>p.type===overlay.type && (!('id' in p) || ('id' in overlay && p.id===overlay.id)))
    if (index>=0) return {overlay:stack[index],stack:stack.slice(0,index)}
    const nested=parent && (parent.type==='focus' || parent.type==='search' ||
      (parent.type==='offer' && overlay.type==='letter') ||
      (parent.type==='letter' && ['offer','subscriptions','snooze','compose','letter'].includes(overlay.type)) ||
      (parent.type==='settings' && ['help','ai','account','import','mailSetup'].includes(overlay.type)) ||
      (parent.type==='account' && overlay.type==='mailSetup'))
    return {overlay,stack:nested ? stack:[]}
  })
}
export function dismiss() {
  view(s=>({overlay:s.stack.at(-1),stack:s.stack.slice(0,-1),...(s.overlay?.type==='focus'?{editing:undefined}:{})}))
}
export function finishOverlay() {
  view(s=>({overlay:s.stack.find(w=>w.type==='focus'),stack:[],editing:undefined}))
}
function inboxLocation(mode:InboxMode){
  return {inboxMode:mode,chat:undefined,chatOrigin:undefined,anchor:undefined,fromList:undefined}
}
// Only the view switcher changes the saved preference. Following a message
// into its discussion or someone's history is a temporary navigation.
export function chooseInboxMode(mode:InboxMode){
  if(data().inboxMode!==mode)pref({inboxMode:mode})
  view(inboxLocation(mode))
}
export function backToList(){
  view(inboxLocation('list'))
}
export function go(section:Section = 'today', phase:Phase = 'pending') {
  view({section,phase,overlay:undefined,stack:[],editing:undefined,...inboxLocation(data().inboxMode),now:Date.now()})
  document.querySelector('.workspace')?.scrollTo({top:0})
}
export function openChat(l:Letter,discussion=false){
  const [address]=parties(l)
  if(!address||l.folder==='trash')return
  const {letters,contacts}=visibleInbox(data())
  const index=chatIndex(letters,contacts)
  const people=index.contacts.get(l.id)
  const group=people?.find(g=>g.key===useView.getState().chat)||people?.find(g=>g.addresses.includes(address))
  const topic=discussion&&index.byLetter.has(l.id)
  const active=useView.getState()
  const fromList=active.section==='all'&&(active.inboxMode==='list'||active.fromList)
  if(active.section!=='all')go('all')
  view({overlay:undefined,stack:[],editing:undefined,fromList,
    inboxMode:topic?'topics':'people',chat:topic?l.id:group?.key,
    chatOrigin:topic&&!fromList?group?.key:undefined,anchor:l.id})
}
export function saveContacts(contacts:ContactBook,chat:string,originalChat:string){
  const box=data().box
  const previous=inbox().contacts
  saveBox({...inbox(),contacts})
  view({chat,inboxMode:'people',chatOrigin:undefined,anchor:undefined})
  toast.success(tr('Contacts updated'),{id:'contact-change',action:{label:tr('Undo'),onClick:()=>{
    const current=data()[box]
    if(current.contacts!==contacts)return
    saveBox({...current,contacts:previous},box)
    const active=useView.getState()
    if(data().box===box&&active.inboxMode==='people'&&active.chat===chat)view({chat:originalChat})
  }}})
}
export function switchBox(box: Box) {
  pref({box})
  toast.dismiss()
  go()
}
export function openLetter(letter: Letter,file?:number) {
  if (!letter.read) updateLetters([letter.id],{read:true})
  show({type:'letter',id:letter.id,file})
}
export function resetBox(box: Box) {
  pref(box==='demo'?{demo:demoInbox()}:{local:{letters:[],drafts:[]}})
  switchBox(box)
  toast.success(box==='demo'?tr('Sample inbox restored'):tr('Local messages and drafts removed'))
}
function saveBox(next: Inbox, box = data().box) {
  pref(box === 'demo'?{demo:next}:{local:next})
}
export function importLetters(letters: Letter[]) {
  const {updated,added,restored}=addLocalMail(data().local,letters.map(l=>({...l,arrived:Date.now()})))
  const archived=added.filter(l=>l.folder==='archive').length
  saveBox(updated,'local')
  switchBox('local')
  if (added.some(l=>l.folder==='sent')) {go('all');view({inboxMode:'people'})}
  else if (archived && archived===added.length) go('archive')
  else if (!useAI.getState().progress.size && !added.some(l=>l.folder==='inbox'&&l.kind!=='read')) go('all')
  const skipped = letters.length-added.length-restored
  toast.success([
    added.length?tr('Imported {0}',qty(added.length,'message')):!restored&&tr('No new messages'),
    archived&&tr('{0} auto-archived',archived),
    restored&&tr('Restored formatting for {0}',qty(restored,'message')),
    skipped&&tr('Skipped {0}',qty(skipped,'duplicate')),
  ].filter(Boolean).join(' · '))
}
export function archiveSubscriptions(messages:Letter[]){
  if (data().box!=='local')return
  const account=data().local
  const rules=new Map((account.rules||[]).map(rule=>[rule.key,rule]))
  const targets=new Set<string>()
  for(const message of messages){
    const rule=archiveRule(message)
    if (!rule) continue
    targets.add(message.id)
    rules.set(rule.key,rule)
  }
  if(!targets.size)return
  saveBox({...account,rules:[...rules.values()],letters:account.letters.map(l=>targets.has(l.id)?moveLetter(l,'archive'):l)},'local')
  toast.success(tr('Auto-archive is on for these subscriptions.'),{action:{label:tr('Manage'),onClick:()=>show({type:'settings'})}})
}
export function stopArchiving(key:string) {
  const account=data().local
  saveBox({...account,rules:account.rules?.filter(r=>r.key!==key)},'local')
  toast.success(tr('Auto-archive stopped. Earlier mail stays in Archive.'))
}
export function updateLetters(ids:string[], patch:Partial<Letter> | ((l:Letter)=>Letter), notice?:string) {
  const box=data().box
  const records = inbox()
  const chosen = new Set(ids)
  const before = new Map<string,Letter>()
  const after = new Map<string,Letter>()
  const letters = records.letters.map(l=>{
    if(!chosen.has(l.id)) return l
    before.set(l.id,l)
    const next = typeof patch==='function'?patch(l):{...l,...patch}
    after.set(l.id,next)
    return next
  })
  if (!before.size) return
  saveBox({...records,letters})
  if (notice) toast.success(notice, { action:{label:tr('Undo'),onClick:()=>{
    const current=data()[box]
    const reverted=current.letters.map(l=>{
      const old=before.get(l.id), updated=after.get(l.id)
      if(!old || !updated) return l
      const rollback = Object.fromEntries(Object.keys({...old,...updated}).filter(key=>{
        const k=key as keyof Letter
        return updated[k]!==old[k] && l[k]===updated[k]
      }).map(key=>[key,old[key as keyof Letter]]))
      return {...l,...rollback}
    })
    saveBox({...current,letters:reconcileFollowUps(reverted)},box)
  }}})
}
export function removeForever(ids:string[]) {
  const m=inbox()
  saveBox({...m,letters:m.letters.filter(l=>!ids.includes(l.id) || l.folder!=='trash')})
  toast.success(tr('Permanently deleted'))
}
export function move(ids:string[], folder:Folder|'restore') {
  const note = {archive:tr('Archived'),trash:tr('Moved to Trash'),inbox:tr('Moved to Inbox'),restore:tr('Restored'),sent:tr('Moved to Sent')}
  updateLetters(ids,l=>moveLetter(l,folder),note[folder])
}
export function finish(ids:string[], result:Result, label?:string) {
  updateLetters(ids,complete(result),label || tr(result))
  view({editing:undefined})
}
export function restore(ids:string[]) {
  updateLetters(ids,{result:undefined,later:undefined,watch:undefined,finished:undefined},tr('Back in To do'))
}
export function snooze(ids:string[],when:number,mode?:ReminderMode,label?:string,slot?:number) {
  const sent=ids.length===1&&inbox().letters.find(l=>l.id===ids[0]&&l.folder==='sent')
  if(sent){
    if(sent.followUp?.replyId)return
    const scheduled={...sent,followUp:{due:when}}
    const resolved=reconcileFollowUps([scheduled,...inbox().letters.filter(l=>l.remote)])[0]
    updateLetters(ids,{followUp:resolved.followUp},resolved.followUp?.replyId?tr('Reply received'):tr('Reminder set for {0}',timeLabel(when,Date.now(),true)))
    return
  }
  updateLetters(ids,l=>scheduleInbox(l,when,mode,label,Date.now(),slot),tr('Snoozed until {0}',timeLabel(when,Date.now(),true)))
  view({editing:undefined})
}
export function saveDraft(draft:Draft) {
  const account=inbox()
  const drafts=account.drafts.filter(d=>d.id!==draft.id && (!draft.parent || draft.parent!==d.parent))
  if (draft.followDays || draft.files?.length || draft.cc?.trim() || draft.bcc?.trim() || (draft.parent ? draft.text.trim() : draft.text.trim() || draft.to.trim() || draft.subject.trim())) {
    drafts.unshift({...draft,time:Date.now()})
  }
  saveBox({...account,drafts})
}
export function dropDraft(id:string) {
  const account=inbox()
  saveBox({...account,drafts:account.drafts.filter(d=>d.id!==id)})
}
export function sendDemo(draft:Draft,authored?:Letter['authored']) {
  if(!isAddress(draft.to)||(!draft.text.trim()&&!draft.files?.length))return false
  const m=data().demo
  if(!m.drafts.some(d=>d.id===draft.id))return false
  const timestamp=Date.now()
  const mail:Letter={id:id(),address:demoAddress,from:'Me',to:draft.to,followUp:scheduleFollowUp(draft,timestamp),
    subject:draft.subject.trim()||'(No subject)',text:draft.text.trim(),time:timestamp,kind:'read',folder:'sent',read:true,
    files:draft.files?.map(f=>f.name),reference:draft.parent,authored}
  const letters=[mail,...m.letters.map(l=>l.id!==draft.parent?l:waiting(l)?{...l,followUp:undefined}:{...l,...complete('Replied',timestamp)})]
  saveBox({...m,letters,drafts:m.drafts.filter(d=>d.id!==draft.id)},'demo')
  toast.success(tr('Demo message sent'))
  return true
}

let stored=Promise.resolve()
export const persisted=()=>stored
function dbFailure() {view({saved:false})}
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
export async function hydrate(samples?:()=>Inbox) {
  const preview=location.protocol==='file:'&&document.documentElement.dataset.preview==='chats'
  const actions=location.protocol==='file:'&&document.documentElement.dataset.preview==='actions'
  const native=location.protocol==='file:'&&document.documentElement.dataset.preview==='native'
  const examples=actions||native?samples?.():undefined
  if(preview){pref({lang:'zh-CN'});view({section:'all'})}
  if(examples)pref({lang:'zh-CN',demo:examples})
  try {
    const store=createStore(native?'tudomail-native-preview-2':actions?'tudomail-actions-preview-1':preview?'tudomail-chats-preview-1':'breezemail-v1','workspace')
    const v = await get<Data>('account',store)
    if (v && Array.isArray(v.demo?.letters) && Array.isArray(v.local?.letters) && (v.box==='demo'||v.box==='local')) {
      pref({...v,inboxMode:inboxMode(v.inboxMode),lang:validLanguage(v.lang),translation:translationPreferences(v.translation),local:migrateResults(v.local),...refreshDemoProfile(v.name,v.demo)})
    }
    // Preview updates add only newly published samples. Keep earlier edits,
    // completed cards and deliberately removed samples as the reader left them.
    if(examples&&actions){
      const updates:Record<string,string[]>={
        'model-replay':['view-mural'],
        'interactive-order':['view-seats','view-setlist','view-parcel'],
      }
      for(const [version,ids] of Object.entries(updates)){
        if(await get(version,store))continue
        const demo=data().demo
        const added=examples.letters.filter(l=>ids.includes(l.id)&&!demo.letters.some(old=>old.id===l.id))
        if(added.length)pref({demo:{...demo,letters:[...added,...demo.letters]}})
        await set(version,true,store)
      }
    }
    await set('account',forStorage(data()),store)
    useData.subscribe(state=>{stored=set('account',forStorage(state),store).catch(dbFailure)})
  } catch {dbFailure()}
  view({ready:true,inboxMode:data().inboxMode})
}
