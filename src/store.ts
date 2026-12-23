import { create } from 'zustand'
import { createStore, get, set } from 'idb-keyval'
import { toast } from 'sonner'
import { complete, id, isAddress, moveLetter, timeLabel, addLocalMail, archiveRule } from './model.ts'
import type { Box, Draft, Folder, Inbox, Letter, Phase, Result, Section, Sort } from './model.ts'
import { demoInbox, demoName, refreshDemoProfile } from './seed.ts'

interface Data {
  demo: Inbox
  local: Inbox
  box: Box
  name: string
  theme: 'light'|'dark'|'system'
  motion: boolean
  sort: Sort
  folded: boolean
}
const fresh: Data = {demo:demoInbox(),local:{letters:[],drafts:[]},box:'demo',name:demoName,theme:'light',motion:true,sort:'smart',folded:false}
export const useData = create<Data>(()=>fresh)
export const useInbox = () => useData(s=>s[s.box])
export const useDemo = () => useData(s=>s.box==='demo')
const data = useData.getState
export const inbox = () => data()[data().box]
export const pref = useData.setState

export type Overlay = {type:'letter', id:string} | {type:'compose',draft: Draft} |
  {type:'offer',id:string} | {type:'subscriptions', ids:string[]} |
  {type:'snooze',ids:string[]} | {type:'focus',id:string,order?:string[]} | {type:'search',query?:string,index?:number} |
  {type:'import',files?:File[]} | {type:'settings'|'help'|'account'|'navigation'}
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
      (parent.type==='settings' && overlay.type==='help'))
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
  toast.success(box==='demo'?'已恢复示例数据':'已清空本机导入的邮件和草稿')
}
function saveBox(next: Inbox, box = data().box) {
  pref(box === 'demo'?{demo:next}:{local:next})
}
export function importLetters(letters: Letter[]) {
  const {updated,added}=addLocalMail(data().local,letters)
  const archived=added.filter(l=>l.folder==='archive').length
  saveBox(updated,'local')
  switchBox('local')
  if (archived && archived===added.length) go('archive')
  else if (!added.some(l=>l.folder==='inbox'&&l.kind!=='read')) go('all')
  const skipped = letters.length-added.length
  toast.success((added.length ? `已导入 ${added.length} 封邮件`:'没有新邮件') +
    (archived?`，自动归档 ${archived} 封`:'')+(skipped?`，跳过 ${skipped} 封重复邮件`:''))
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
  toast.success('已归档所选订阅，后续导入将自动归档',{action:{label:'管理',onClick:()=>show({type:'settings'})}})
}
export function stopArchiving(key:string) {
  const account=data().local
  saveBox({...account,rules:account.rules?.filter(r=>r.key!==key)},'local')
  toast.success('已停止自动归档，过去的邮件仍在已归档中')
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
  if (notice) toast.success(notice, { action:{label:'撤销',onClick:()=>{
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
  toast.success('已从当前邮箱彻底移除')
}
export function move(ids:string[], folder:Folder|'restore') {
  const note = {archive:'已归档',trash:'已移到回收站',inbox:'已移到收件箱',restore:'已还原',sent:'已移到已发送'}
  updateLetters(ids,l=>moveLetter(l,folder),note[folder])
}
export function finish(ids:string[], result:Result, label?:string) {
  updateLetters(ids,complete(result),label || result)
  view({editing:undefined})
}
export function restore(ids:string[]) {
  updateLetters(ids,{result:undefined,later:undefined,finished:undefined},'已移回待处理')
}
export function snooze(ids:string[], when:number) {
  updateLetters(ids,{later:when}, '将于'+timeLabel(when,Date.now(),true)+'提醒')
  view({editing:undefined})
}
export function saveDraft(draft:Draft) {
  const account=inbox()
  const drafts=account.drafts.filter(d=>d.id!==draft.id && (!draft.parent || draft.parent!==d.parent))
  if (draft.parent ? draft.text.trim() : draft.text.trim() || draft.to.trim() || draft.subject.trim()) {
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
  const mail:Letter={ id:id(),address:'demo@breeze.example',from:'我',to:draft.to,
    subject:draft.subject.trim()||'（无主题）',text:draft.text.trim(),time:timestamp,kind:'read',folder:'sent',read:true,reference:draft.parent }
  const letters=[mail,...m.letters.map(l=>l.id===draft.parent?{...l,...complete('已回复',timestamp)}:l)]
  saveBox({letters,drafts:m.drafts.filter(d=>d.id!==draft.id && (!draft.parent||d.parent!==draft.parent))})
  view({editing:undefined})
  toast.success('示例邮件已发送',{action:{label:'撤销',onClick:()=>{
    const curr=data().demo
    if(!curr.letters.some(l=>l.id===mail.id)) return
    const previous=m.letters.find(l=>l.id===draft.parent)
    const updated = curr.letters.filter(l=>l.id!==mail.id).map(l=>l.id===draft.parent && l.finished===timestamp && previous?
      {...l,result:previous.result,finished:previous.finished,later:previous.later}:l)
    saveBox({letters:updated,drafts:curr.drafts.some(d=>d.id===draft.id || (draft.parent && d.parent===draft.parent))?curr.drafts:[draft,...curr.drafts]},'demo')
    toast('已撤销发送，内容已存入草稿箱')
  }}})
  return true
}

function dbFailure() {view({saved:false})}
export async function hydrate() {
  try {
    const store=createStore('breezemail-v1','workspace')
    const v = await get<Data>('account',store)
    if (v && Array.isArray(v.demo?.letters) && Array.isArray(v.local?.letters) && (v.box==='demo'||v.box==='local')) {
      pref({...v,...refreshDemoProfile(v.name,v.demo)})
    }
    await set('account',data(),store)
    useData.subscribe(state=>{set('account',state,store).catch(dbFailure)})
  } catch {dbFailure()}
  view({ready:true})
}
