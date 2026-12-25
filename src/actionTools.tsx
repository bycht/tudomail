import {useState,type ReactNode} from 'react'
import {toast} from 'sonner'
import type {Letter} from './model.ts'
import {makeDraft, timeLabel} from './model.ts'
import {Calendar, CheckCheck, Clock, Download, ExternalLink, LayersIcon, Reply, Save, X} from './icons.ts'
import {Button, CopyButton, IconButton} from './ui.tsx'
import {useInbox, useView, openLetter, show, updateLetters} from './store.ts'
import {language,tr} from './i18n.ts'
import {calendarFile} from './calendarFile.ts'
import {cancelInbox,reminders,type ReminderItem} from './inboxReminder.ts'
import {buttonCaption, localDateTime, originalLink, sheetText, suggestedTime, type MailAction} from './mailActions.ts'
import './actionTools.css'

const icons={remind:Clock,track:CheckCheck,save:Save,organize:LayersIcon,calendar:Calendar,open:ExternalLink,draft:Reply}
function download(name:string,text:string,type:string){
  const url=URL.createObjectURL(new Blob([text],{type}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),1500)
  return true
}

function NoteEditor({l,step,close}:{l:Letter,step:MailAction,close:()=>void}){
  const saved=l.savedSheets?.find(s=>s.label===step.label)
  const [text,set]=useState(()=>saved?.text||sheetText(l,step))
  const lines=text.split('\n')
  const organized=step.type==='organize'
  function commit(){
    if(!text.trim())return
    updateLetters([l.id],item=>({...item,star:true,
      savedSheets:[...item.savedSheets?.filter(s=>s.label!==step.label)||[],
        {label:step.label,text:text.trim(),kind:organized?'organize':'save'}],
    }),tr('Saved in Starred'))
    close()
  }
  async function exportText(){
    const ok=window.breeze?.saveText?await window.breeze.saveText(text).catch(()=>false):
      download('Tudo Mail.txt',text,'text/plain;charset=utf-8')
    if(ok)toast.success(tr('Text file saved'))
  }
  return <div className="mail-operation-editor">
    <label><span>{step.label}</span>
      <textarea aria-label={tr('Note contents')} rows={Math.min(10,Math.max(4,lines.length+1))} value={text}
        onChange={e=>set(e.currentTarget.value)}/>
    </label>
    {organized&&<div className="mail-working-list">{lines.map((row,i)=>{
      const value=row.replace(/^\s*(?:[-*•]\s+)?(?:\[[ xX]\]\s*)?/,'').trim()
      if(!value)return null
      const done=/^\s*(?:[-*•]\s+)?\[[xX]\]/.test(row)
      return <label key={i}><input type="checkbox" checked={done} onChange={()=>{
        const next=lines.slice()
        next[i]=(done?'[ ] ':'[x] ')+value
        set(next.join('\n'))
      }}/><span>{value}</span></label>
    })}</div>}
    <div className="mail-operation-buttons">
      <Button tone="main" onClick={commit} disabled={!text.trim()}><Save size={15}/>{tr('Save & star')}</Button>
      <CopyButton quiet value={text}/>
      <Button tone="quiet" onClick={exportText} disabled={!text.trim()} data-export="text"><Download size={15}/>{tr('Export text')}</Button>
    </div>
  </div>
}

function CalendarEditor({l,step,close}:{l:Letter,step:MailAction,close:()=>void}){
  const [title,rename]=useState(()=>step.text||l.action||l.subject)
  const [at,setStart]=useState(()=>localDateTime(suggestedTime(step.at)))
  const [end,setEnd]=useState(()=>localDateTime(suggestedTime(step.end)))
  const startTime=suggestedTime(at),endTime=suggestedTime(end)
  const reversed=!!end&&(!endTime||!!startTime&&endTime<=startTime)
  async function save(){
    if(!startTime||reversed)return
    const event={title,start:startTime,end:endTime}
    const contents=calendarFile(event)
    if(!contents)return
    const ok=window.breeze?.saveCalendar?await window.breeze.saveCalendar(event).catch(()=>false):
      download('Tudo Mail.ics',contents,'text/calendar;charset=utf-8')
    if(ok){toast.success(tr('Calendar file saved'));close()}
  }
  return <div className="mail-operation-editor">
    <label><span>{tr('Event title')}</span><input value={title} maxLength={2000} onChange={e=>rename(e.currentTarget.value)}/></label>
    <div className="mail-operation-dates">
      <label><span>{tr('Start time')}</span><input type="datetime-local" value={at} onChange={e=>setStart(e.currentTarget.value)}/></label>
      <label><span>{tr('End time (optional)')}</span><input type="datetime-local" value={end} onChange={e=>setEnd(e.currentTarget.value)}/></label>
    </div>
    <p className={reversed?'danger-text':''}>{reversed?tr('End must be later than start.'):tr('Check the time before importing the file into your calendar.')}</p>
    <div className="mail-operation-buttons">
      <Button tone="main" data-export="calendar" disabled={!startTime||!title.trim()||reversed} onClick={save}><Calendar size={16}/>{tr('Export calendar file')}</Button>
    </div>
  </div>
}

function WatchStatus({l,w}:{l:Letter,w:ReminderItem}){
  const now=useView(s=>s.now)
  const reply=useInbox().letters.find(x=>x.id===w.replyId&&x.folder!=='trash')
  const track=w.mode==='track',future=w.due>now
  return <div className="mail-watch">
    <Clock size={14}/>
    <span>{w.label&&<b>{w.label} · </b>}{w.replyId?tr('New reply received'):future?
      tr(track?'Tracking until {0}':'Reminder set for {0}',timeLabel(w.due,now,true)):
      track?tr('Time to check back'):tr('Reminder due')}</span>
    {reply&&<button onClick={()=>openLetter(reply)}>{tr('View reply')}</button>}
    <button onClick={()=>show({type:'snooze',ids:[l.id],mode:w.mode,label:w.label,slot:w.slot})}>{tr('Edit reminder')}</button>
    <IconButton label={tr('Cancel reminder')} onClick={()=>updateLetters([l.id],item=>cancelInbox(item,w.slot),tr('Reminder canceled'))}><X size={14}/></IconButton>
  </div>
}

type ToolDisplay={l:Letter,reader?:boolean,compact?:{index:number,secondary:ReactNode}}
export function ActionTools({l,reader=false,compact}:ToolDisplay){
  const [active,select]=useState<number>()
  const found=useInbox().drafts.find(d=>d.parent===l.id)
  if(l.folder==='sent'||l.folder==='trash'||l.kind==='otp')return null
  const tools=l.folder==='inbox'&&!l.result?[...l.tools||[]]:[]
  if(!compact)for(const s of l.savedSheets||[]){
    if(!tools.some(t=>t.label===s.label))tools.push({type:s.kind,label:s.label,text:s.text})
  }
  if(!tools.length&&!l.watch)return null
  const picked=active===undefined?undefined:tools[active]
  const selected=picked&&['save','organize','calendar'].includes(picked.type)?picked:undefined
  const close=()=>select(undefined)
  function activate(step:MailAction,i:number){
    if(step.type==='remind'||step.type==='track'){
      show({type:'snooze',ids:[l.id],mode:step.type,suggested:suggestedTime(step.at),label:step.label,slot:i})
    }else if(step.type==='draft'){
      show({type:'compose',draft:found||{...makeDraft(l),text:step.text||''}})
    }else if(step.type==='open'){
      const url=originalLink(l,step.link)
      if(!url){toast(tr('The link is unavailable. Open the original message.'));if(!reader)openLetter(l);return}
      if(window.breeze)void window.breeze.openMailLink(url).then(ok=>{if(!ok)toast.error(tr('Couldn’t open your browser.'))})
      else window.open(url,'_blank','noopener,noreferrer')
    }else select(i===active?undefined:i)
  }
  return <div className={'mail-operations'+(reader?' in-reader':'')}>
    {!compact&&reminders(l).map(w=><WatchStatus key={w.slot??'single'} l={l} w={w}/>)}
    <div className={compact?'mail-operation-buttons today-actions':'mail-operation-buttons'}>{tools.map((step,i)=>{
      if(compact&&i!==compact.index)return null
      if((step.type==='remind'||step.type==='track')&&reminders(l).some(w=>w.slot===i))return null
      const Icon=icons[step.type]
      if(!Icon)return null
      const saved=l.savedSheets?.some(s=>s.label===step.label)
      const original=step.type==='open'&&originalLink(l,step.link)
      const primary=compact||i===(l.plan?.primary??1)-1
      const resume=found&&step.type==='draft'
      // In the reader, preserve distinct destinations when several old
      // controls would otherwise collapse to the same generic name.
      const distinct=reader&&tools.some(other=>other!==step&&other.type===step.type)
      const caption=resume?tr('Resume reply'):distinct?step.label:buttonCaption(step,language())
      const fullLabel=!resume&&caption!==step.label?step.label:undefined
      return <Button key={i} tone={primary?'soft':'line'} onClick={()=>activate(step,i)} data-operation={step.type}
        title={[fullLabel,original&&new URL(original).hostname].filter(Boolean).join(' · ')||undefined}
        aria-description={fullLabel}
        aria-expanded={['calendar','save','organize'].includes(step.type)?i===active:undefined}>
        <Icon size={15} trigger="parent"/><span>{caption}</span>
        {!compact&&saved&&<small>{tr('Saved note')}</small>}
      </Button>
    })}{compact?.secondary}</div>
    {selected&&<div className="mail-operation-expanded" key={active}>
      <IconButton label={tr('Cancel')} onClick={close}><X size={16}/></IconButton>
      {selected.type==='calendar'?<CalendarEditor l={l} step={selected} close={close}/>:<NoteEditor l={l} step={selected} close={close}/>}
    </div>}
  </div>
}
