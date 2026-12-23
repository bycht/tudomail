import { setLanguage, validLanguage, type Language, tr, qty } from './i18n.ts'
import { localizedInbox } from './samples.ts'
import { create } from 'zustand'
import type { AccountState } from './prepared.ts'
import { createStore, get, set } from 'idb-keyval'
import { toast } from 'sonner'
import { complete, id, isAddress, moveLetter, timeLabel, addLocalMail, archiveRule } from './model.ts'
import type { Box, Draft, Folder, Inbox, Letter, Phase, Result, Section, Sort } from './model.ts'
import { demoInbox, demoName, refreshDemoProfile, migrateResults } from './seed.ts'

interface Data {
  demo: Inbox
  local: Inbox
  box: Box
  name: string
  named?:boolean
  theme: 'light'|'dark'|'system'
  lang: Language
  motion: boolean
  sort: Sort
  folded: boolean
}
const fresh: Data = {demo:demoInbox(),local:{letters:[],drafts:[]},box:'demo',name:demoName,theme:'light',lang:'en',motion:true,sort:'smart',folded:false}
export const useData = create<Data>(()=>fresh)
// Keep the stored inbox canonical. Language changes only affect the view.
useData.subscribe((next,prev)=>{if(next.lang!==prev.lang)setLanguage(next.lang)})
// All cards in a feed share the same localized snapshot, even in a large mailbox.
const inboxViews=new WeakMap<Inbox,{lang:Language,demo:boolean,value:Inbox}>()
function visibleInbox(state:Data){
  const {lang}=state
  const box=state[state.box]
  if(lang==='en')return box
  const demo=state.box==='demo'
  const cached=inboxViews.get(box)
  if(cached?.lang===lang&&cached.demo===demo)return cached.value
  const value=localizedInbox(box,demo,lang)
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
  busy?:'connecting'|'disconnecting'
}
export const useAI=create<AI>(()=>({account:{},progress:new Set()}))

export function useFeedLetters(){
  const {letters}=useInbox()
  const demo=useDemo()
  const preparing=useAI(s=>s.progress)
  return demo||!preparing.size?letters:letters.filter(l=>!preparing.has(l.id))
}

export type Overlay = {type:'letter', id:string} | {type:'compose',draft: Draft,partial?:boolean} |
  {type:'offer',id:string} | {type:'subscriptions', ids:string[]} |
  {type:'snooze',ids:string[]} | {type:'focus',id:string,order?:string[]} | {type:'search',query?:string,index?:number} |
  {type:'mailSetup',id?:string} | {type:'import',files?:File[]} | {type:'settings'|'ai'|'help'|'account'|'navigation'}
interface View {
  section: Section
  phase: Phase
  now: number
  overlay?: Overlay
  stack: Overlay[]
  editing?: string
  saved: boolean
  ready: boolean
}
export const useView = create<View>(()=>({section:'today',phase:'pending',stack:[],now:Date.now(),saved:true,ready:false}))
export const view = useView.setState
export function show(overlay: Overlay) {
  view(s=>{
    const parent=s.overlay
    if (overlay.type==='import' && parent?.type==='import' && overlay.files) return {overlay}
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
export function go(section:Section = 'today', phase:Phase = 'pending') {
  view({section,phase,overlay:undefined,stack:[],editing:undefined,now:Date.now()})
  document.querySelector('.workspace')?.scrollTo({top:0})
}
export function switchBox(box: Box) {
  pref({box})
  toast.dismiss()
  go()
}
export function openLetter(letter: Letter) {
  if (!letter.read) updateLetters([letter.id],{read:true})
  show({type:'letter',id:letter.id})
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
  const {updated,added}=addLocalMail(data().local,letters.map(l=>({...l,arrived:Date.now()})))
  const archived=added.filter(l=>l.folder==='archive').length
  saveBox(updated,'local')
  switchBox('local')
  if (archived && archived===added.length) go('archive')
  else if (!useAI.getState().progress.size && !added.some(l=>l.folder==='inbox'&&l.kind!=='read')) go('all')
  const skipped = letters.length-added.length
  toast.success((added.length ? tr('Imported {0}',qty(added.length,'message')):tr('No new messages')) +
    (archived?' · '+tr('{0} auto-archived',archived):'')+(skipped?' · '+tr('Skipped {0}',qty(skipped,'duplicate')):''))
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
    saveBox({...current,letters:reverted},box)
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
  updateLetters(ids,{result:undefined,later:undefined,finished:undefined},tr('Back in To do'))
}
export function snooze(ids:string[], when:number) {
  updateLetters(ids,{later:when}, tr('Snoozed until {0}',timeLabel(when,Date.now(),true)))
  view({editing:undefined})
}
export function saveDraft(draft:Draft) {
  const account=inbox()
  const drafts=account.drafts.filter(d=>d.id!==draft.id && (!draft.parent || draft.parent!==d.parent))
  if (draft.files?.length || draft.cc?.trim() || draft.bcc?.trim() || (draft.parent ? draft.text.trim() : draft.text.trim() || draft.to.trim() || draft.subject.trim())) {
    drafts.unshift({...draft,time:Date.now()})
  }
  saveBox({...account,drafts})
}
export function dropDraft(id:string) {
  const account=inbox()
  saveBox({...account,drafts:account.drafts.filter(d=>d.id!==id)})
}
export function sendDemo(draft:Draft) {
  if(data().box!=='demo' || !isAddress(draft.to) || !draft.text.trim()) return false
  const m=data().demo
  const timestamp=Date.now()
  const mail:Letter={ id:id(),address:'demo@breeze.example',from:'Me',to:draft.to,
    subject:draft.subject.trim()||'(No subject)',text:draft.text.trim(),time:timestamp,kind:'read',folder:'sent',read:true,reference:draft.parent }
  const letters=[mail,...m.letters.map(l=>l.id===draft.parent?{...l,...complete('Replied',timestamp)}:l)]
  saveBox({letters,drafts:m.drafts.filter(d=>d.id!==draft.id && (!draft.parent||d.parent!==draft.parent))})
  view({editing:undefined})
  toast.success(tr('Demo message sent'),{action:{label:tr('Undo'),onClick:()=>{
    const curr=data().demo
    if(!curr.letters.some(l=>l.id===mail.id)) return
    const previous=m.letters.find(l=>l.id===draft.parent)
    const updated = curr.letters.filter(l=>l.id!==mail.id).map(l=>l.id===draft.parent && l.finished===timestamp && previous?
      {...l,result:previous.result,finished:previous.finished,later:previous.later}:l)
    saveBox({letters:updated,drafts:curr.drafts.some(d=>d.id===draft.id || (draft.parent && d.parent===draft.parent))?curr.drafts:[draft,...curr.drafts]},'demo')
    toast(tr('Send undone. Saved to Drafts.'))
  }}})
  return true
}

function dbFailure() {view({saved:false})}
export async function hydrate() {
  try {
    const store=createStore('breezemail-v1','workspace')
    const v = await get<Data>('account',store)
    if (v && Array.isArray(v.demo?.letters) && Array.isArray(v.local?.letters) && (v.box==='demo'||v.box==='local')) {
      pref({...v,lang:validLanguage(v.lang),local:migrateResults(v.local),...refreshDemoProfile(v.name,v.demo)})
    }
    await set('account',data(),store)
    useData.subscribe(state=>{set('account',state,store).catch(dbFailure)})
  } catch {dbFailure()}
  view({ready:true})
}
