import { useRef, useState, type KeyboardEvent } from 'react'
import { formatTime, language, tr } from './i18n.ts'
import { Button, IconButton, Sheet } from './ui.tsx'
import { Cal, Calendar, ChevronLeft, ChevronRight, Clock, DayIcon, Later } from './icons.ts'
import { useInbox, useView, dismiss, finishOverlay, snooze, view } from './store.ts'
import { pad } from './model.ts'
import { atTime, calendarDay, defaultReminder, monthGrid, monthOf, parseClock, presets, shiftMonth, stepTime, timeFields } from './schedule.ts'

import {reminders} from './inboxReminder.ts'
import type {ReminderMode} from './mailActions.ts'

export function Snooze({ids,mode,suggested,label,slot}:{ids:string[],mode?:ReminderMode,suggested?:number,label?:string,slot?:number}){
  const now=useView(s=>s.now)
  const target=useInbox().letters.find(l=>l.id===ids[0])
  const matching=target&&slot!==undefined?reminders(target).find(w=>w.slot===slot):undefined
  const previous=target?.followUp?.due??(slot===undefined?target?.later:matching?.due)??suggested
  const tracking=(mode||target?.watch?.mode)==='track'
  const sent=target?.folder==='sent'
  const lang=language()
  const ampm=lang==='en'
  const today=calendarDay(now)
  const [initial]=useState(()=>defaultReminder(Date.now(),previous))
  const [day,setDay]=useState(()=>calendarDay(initial))
  const [month,setMonth]=useState(()=>monthOf(day))
  const [fields,setFields]=useState(()=>timeFields(initial,ampm))
  const [focus,setFocus]=useState(day)
  const grid=useRef<HTMLDivElement>(null)
  const minuteInput=useRef<HTMLInputElement>(null)
  const choices=presets(now)
  const options=[[tr('In one hour'),Clock,'#5184e9'],[tr('Tomorrow'),DayIcon,'#f0a637'],[tr('Next Monday'),Cal,'#f17467']] as const
  const days=monthGrid(month,lang==='zh-CN')
  const first=Math.max(month,today)
  const when=atTime(day,fields,ampm)
  const error=!Number.isFinite(when)?tr('Enter a valid time.'):when<=now?tr('Choose a time in the future.'):''
  const dateLabel=(d:number)=>formatTime(d,{weekday:'short',month:'short',day:'numeric',...(new Date(d).getFullYear()!==new Date(now).getFullYear()?{year:'numeric'}:{})})
  const clock=(d:number)=>formatTime(d,{hour:ampm?'numeric':'2-digit',minute:'2-digit',hourCycle:ampm?'h12':'h23'})
  function choose(time:number){
    if(!Number.isFinite(time)||time<=Date.now()){view({now:Date.now()});return}
    snooze(ids,time,mode,label,slot)
    finishOverlay()
  }
  function select(date:number){
    setFocus(date);setDay(date);setMonth(monthOf(date))
    if(date===today&&atTime(date,fields,ampm)<=now){
      const last=calendarDay(now,1)-60_000
      setFields(timeFields(Math.min(last,Math.ceil((now+60_000)/900_000)*900_000),ampm))
    }
  }
  function turnMonth(delta:number){
    const next=monthOf(month,delta)
    setMonth(next)
    setFocus(monthOf(day)===next?day:Math.max(next,today))
  }
  function navigate(e:KeyboardEvent<HTMLButtonElement>,date:number,index:number){
    const moves:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowDown:7,ArrowUp:-7,Home:-(index%7),End:6-index%7}
    const page=e.key==='PageUp'||e.key==='PageDown'
    if(!page&&!Object.hasOwn(moves,e.key))return
    e.preventDefault()
    const next=Math.max(today,page?shiftMonth(date,(e.key==='PageUp'?-1:1)*(e.shiftKey?12:1)):calendarDay(date,moves[e.key]))
    setMonth(monthOf(next));setFocus(next)
    requestAnimationFrame(()=>grid.current?.querySelector<HTMLButtonElement>(`[data-date="${next}"]`)?.focus({preventScroll:true}))
  }
  function segment(part:'h'|'m'){
    const hour=part==='h'
    const step=(by:number)=>setFields(t=>stepTime(t,part,by,ampm))
    return <div className="time-segment">
      <input ref={hour?undefined:minuteInput} aria-label={hour?tr('Hour'):tr('Minute')} value={fields[part]}
        inputMode="numeric" autoComplete="off" maxLength={2} placeholder="00"
        onFocus={e=>e.target.select()} onClick={e=>e.currentTarget.select()}
        onBlur={()=>{if(fields[part])setFields(t=>({...t,[part]:pad(+t[part])}))}}
        onPaste={e=>{
          const parsed=parseClock(e.clipboardData.getData('text'),ampm)
          if(parsed){e.preventDefault();setFields(parsed)}
        }}
        onChange={e=>{
          const value=e.target.value
          if(!/^\d{0,2}$/.test(value))return
          setFields(t=>({...t,[part]:value}))
          if(hour&&value.length===2&&+value<=(ampm?12:23)&&(!ampm||+value>0))minuteInput.current?.focus()
        }}
        onKeyDown={e=>{
          if(e.key==='ArrowUp'||e.key==='ArrowDown'){e.preventDefault();step(e.key==='ArrowUp'?1:-1)}
          if(hour&&(e.key===':'||e.key==='：')){e.preventDefault();minuteInput.current?.focus()}
          if(e.key==='Enter'&&!error){e.preventDefault();choose(when)}
        }}/>
      <div className="time-steppers">
        <button type="button" tabIndex={-1} aria-label={hour?tr('Increase hour'):tr('Increase minutes')} onClick={()=>step(1)}><ChevronRight size={13} trigger="none"/></button>
        <button type="button" tabIndex={-1} aria-label={hour?tr('Decrease hour'):tr('Decrease minutes')} onClick={()=>step(-1)}><ChevronRight size={13} trigger="none"/></button>
      </div>
    </div>
  }
  const monthTitle=formatTime(month,{month:'long',year:'numeric'})
  return <Sheet title={sent?tr('Remind me if no reply'):tracking?tr('Check back'):mode?tr('Remind me'):tr('Snooze')} headingIcon={<Later color="#eda33c" size={32}/>} className="snooze">
    <section className="sheet-scroll schedule">
      {label&&<p className="reminder-subject">{label}</p>}
      {tracking&&<p className="reminder-info">{tr('Returns to Today at this time, or sooner if the sender replies in this thread.')}</p>}
      {suggested!==undefined&&suggested<=now&&<p className="reminder-info">{tr('The suggested time has passed. Choose a new time.')}</p>}
      <div className="schedule-calendar">
        <div className="month-bar">
          <h3 aria-live="polite">{monthTitle}</h3>
          <button type="button" className="jump-today" onClick={()=>select(today)}>{tr('Today')}</button>
          <IconButton label={tr('Previous month')} disabled={month<=monthOf(today)} onClick={()=>turnMonth(-1)}><ChevronLeft size={17}/></IconButton>
          <IconButton label={tr('Next month')} onClick={()=>turnMonth(1)}><ChevronRight size={17}/></IconButton>
        </div>
        <div className="date-grid" ref={grid} role="group" aria-label={tr('Calendar')+' · '+monthTitle}>
          {days.slice(0,7).map(date=><span aria-hidden key={'w'+date}>
            {formatTime(date,{weekday:ampm?'short':'narrow'}).slice(0,2)}
          </span>)}
          {days.map((date,i)=>{
            const current=monthOf(date)===month
            return <button type="button" key={date} data-date={date} className={current?'':'adjacent'} disabled={date<today}
              tabIndex={date===Math.max(first,focus)?0:-1} aria-current={date===today?'date':undefined} aria-pressed={day===date}
              aria-label={formatTime(date,{dateStyle:'full'})} onClick={()=>select(date)} onKeyDown={e=>navigate(e,date,i)}>
                {new Date(date).getDate()}
            </button>
          })}
        </div>
      </div>
      <div className="schedule-controls">
        <div className="schedule-time">
          <h3>{tr('Time')}</h3>
          <div role="group" aria-label={tr('Time')} className="time-entry">
            {segment('h')}<span aria-hidden>:</span>{segment('m')}
            {ampm&&<button type="button" aria-label={tr('AM or PM')} aria-pressed={fields.pm} className="ampm" onClick={()=>setFields(t=>({...t,pm:!t.pm}))}>{fields.pm?'PM':'AM'}</button>}
          </div>
        </div>
        <div className="quick-snooze">
          <h3>{tr('Quick snooze')}</h3>
          {options.map(([name,Icon,color],i)=><button key={name} type="button" data-kubai-trigger="" onClick={()=>choose(presets(Date.now())[i])}>
            <Icon size={18} trigger="parent" color={color}/><b>{name}</b><span>{clock(choices[i])}</span>
          </button>)}
        </div>
      </div>
    </section>
    <footer className="sheet-foot">
      <div aria-live="polite" className={'remind-at'+(error?' danger-text':'')}>
        {!error&&<Calendar size={16}/>}{error||dateLabel(when)+' · '+clock(when)}
      </div>
      <i/><Button tone="quiet" onClick={dismiss}>{tr('Cancel')}</Button>
      <Button tone="main" disabled={!!error} onClick={()=>choose(when)}>{tr('Remind me')}</Button>
    </footer>
  </Sheet>
}
