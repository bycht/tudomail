import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import clsx from 'clsx'
import { Avatar, Button, CopyButton, Sheet, SelectBox } from './ui.tsx'
import { useDemo, useInbox, useView, dismiss, finishOverlay, updateLetters, snooze, openLetter, finish, archiveSubscriptions } from './store.ts'
import { clock, dateLabel, timeLabel, minute, day, pad, hour, safeUrl, complete, uniqueSources, sourceKey, getPhase, archiveRule } from './model.ts'
import type { Letter } from './model.ts'
import { Check, ChevronRight, Clock, Calendar, Later, DayIcon, Cal, SafeIcon, Success, ArrowUpRight, Info, Eye, LayersIcon, ShieldCheck, ExternalLink, Archive } from './icons.ts'

function useDelay(){
  const [busy,setBusy]=useState(false)
  const timer=useRef<number|undefined>(undefined)
  useEffect(()=>()=>clearTimeout(timer.current),[])
  function run(cb:()=>void){
    if(timer.current!==undefined)return
    setBusy(true)
    timer.current=window.setTimeout(()=>{
      timer.current=undefined
      cb()
      setBusy(false)
    },540)
  }
  return {busy,run}
}
function SafeLink({url,label}:{url:string,label:string}){
  const safe=safeUrl(url)
  const [visible,set]=useState(false)
  if(!safe)return null
  return <div className="safe-link">
    <button className="link-preview" onClick={()=>set(!visible)} aria-expanded={visible}>
      <span>{new URL(safe).hostname}</span>
      <span>{visible?'Hide link':'Inspect link'}<ChevronRight size={14}/></span>
    </button>
    {visible&&<div className="url-full"><p>{safe}</p><div><CopyButton value={safe} quiet/>
      {window.breeze?<Button tone="soft" onClick={()=>void window.breeze!.visit(safe).then(ok=>{
        if(!ok)toast.error('Couldn’t open a browser. Copy the link to continue.')
      })}>{label}<ExternalLink size={15}/></Button>:
        <a className="btn soft" href={safe} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{label}<ExternalLink size={15}/></a>}</div></div>}
  </div>
}

export function Application({letter:l}:{letter:Letter}) {
  const demo=useDemo()
  const {busy,run}=useDelay()
  const [success,setSuccess]=useState(false)
  const link=safeUrl(l.link)
  const credit=l.stamp==='claude'
  function send(){
    if (!demo) return
    run(()=>{
      updateLetters([l.id],complete('Applied'))
      setSuccess(true)
    })
  }
  return <Sheet title={success?'Application status':demo?'Confirm application':'Review offer'} className="application" lock={busy} onClose={success?finishOverlay:dismiss}>
    <section className="sheet-scroll">
      {success?<div className="receipt">
        <Success color="#1fb07d" size={62} trigger="none"/>
        <h2>Application submitted</h2>
        <p>Pending review in your demo inbox. No request left this device.</p>
        <div className="receipt-line"><Avatar l={l} size={32}/><span>{credit?'Claude API credits':l.from+' · '+l.subject}</span>{credit&&<b>$50</b>}</div>
      </div>:demo?<>
        {credit?<div className="ticket">
          <div className="ticket-top"><Avatar l={l} size={38}/><b>Claude API</b><span>Developer trial</span></div>
          <div className="ticket-amount"><strong>$50</strong> in trial credits</div>
          <div className="ticket-terms"><Check size={15}/>No card required<Check size={15}/>30 days from approval</div>
        </div>:<div className="source-line"><Avatar l={l}/><div><b>{l.from} · {l.subject}</b><p>{l.text}</p></div></div>}
        <dl className="terms">
          <div><dt>Account</dt><dd>demo@breeze.example</dd></div>
          {credit?<><div><dt>Apply by</dt><dd>{dateLabel(l.time+7*day)}</dd></div>
          <div><dt>Review time</dt><dd>3 business days</dd></div></>:<div><dt>Decision</dt><dd>By email</dd></div>}
        </dl>
        <div className="hint-row"><Info size={17}/>This demo stays on your device. No information goes to {l.from}.</div>
      </>:<>
        <div className="source-line"><Avatar l={l}/><div><b>{l.from}</b><p>{l.address}</p></div></div>
        <h2>{l.subject}</h2>
        <p className="local-excerpt">{l.text.slice(0,420)}</p>
        {link&&<SafeLink url={link} label="Open application"/>}
        <div className="hint-row"><ShieldCheck size={17}/>{link?'Check the sender and URL before applying on the provider’s website.':'No application link found. Check the original message for instructions.'}</div>
      </>}
    </section>
    <footer className="sheet-foot">
      {!success&&<Button tone="quiet" onClick={()=>openLetter(l)} disabled={busy}><Eye size={15}/>View email</Button>}<i/>
      {success?<Button tone="main" onClick={finishOverlay}>Done<Check size={16}/></Button>:demo?
        <><Button disabled={busy} onClick={dismiss}>Cancel</Button><Button busy={busy} tone="main" onClick={send}>{busy?'Submitting':'Confirm application'}</Button></>:
        <Button tone="main" onClick={()=>{finish([l.id],'Done');finishOverlay()}}>Mark as done</Button>}
    </footer>
  </Sheet>
}

export function Subscriptions({ids}:{ids:string[]}){
  const list=useInbox().letters.filter(l=>ids.includes(l.id))
  const sources=uniqueSources(list)
  const demo=useDemo()
  const now=useView(s=>s.now)
  const {busy,run}=useDelay()
  const [selected,setSelected]=useState(()=>new Set(sources.map(sourceKey)))
  const [review,setReview]=useState(false)
  const [confirming,setConfirming]=useState<string>()
  const [reading,setReading]=useState<string>()
  const handled=sources.every(l=>getPhase(l,now)==='done'||l.result==='Confirmation needed')
  const manual=sources.filter(l=>l.result==='Confirmation needed')
  const success=sources.filter(l=>l.result==='Unsubscribed')
  const all=selected.size===sources.length
  const toCancel=sources.filter(l=>selected.has(sourceKey(l)))
  const canArchive=!!toCancel.length&&toCancel.every(l=>archiveRule(l))
  const ordered=handled ? [...manual,...sources.filter(l=>l.result!=='Confirmation needed')] :
    review?toCancel:sources
  function toggle(key:string){
    const next=new Set(selected)
    if(next.has(key))next.delete(key)
    else next.add(key)
    setSelected(next)
  }
  function apply(){
    if(!demo || handled) return
    run(()=>{
      const time=Date.now()
      updateLetters(ids,l=>{
        const keep=!selected.has(sourceKey(l))
        if(!keep&&l.stamp==='substack') return {...l,result:'Confirmation needed',later:undefined,read:true,finished:time}
        return {...l,...complete(keep?'Kept':'Unsubscribed',time)}
      })
      setReading(undefined)
    })
  }
  function manualDone(l:Letter){
    const group=list.filter(m=>sourceKey(m)===sourceKey(l))
    const date=list.find(m=>m.finished)?.finished || Date.now()
    updateLetters(group.map(l=>l.id),complete('Unsubscribed',date))
    setConfirming(undefined)
  }
  return <Sheet title={handled?'Results':review?demo?'Confirm unsubscribe':'Confirm auto-archive':'Manage subscriptions'} headingIcon={<LayersIcon color="#8866ef" size={34}/>}
    subtitle={handled?demo?`Unsubscribed from ${success.length} · Kept ${sources.length-success.length-manual.length}${manual.length?' · '+manual.length+' pending':''}`:'Subscriptions reviewed':
      review?demo?'Review the newsletters you selected.':'Move these messages and future imports from the same lists to Archive.':demo?`Choose which newsletters to stop. ${sources.length} ${sources.length===1?'list':'lists'} · ${list.length} ${list.length===1?'message':'messages'}`:'Select lists to organize or expand a row to find an unsubscribe link.'}
    className="subscriptions" lock={busy} onClose={handled?finishOverlay:dismiss}>
    <section className="sheet-scroll">
      {!handled&&!review&&<button role="checkbox" aria-checked={all || (selected.size?'mixed':false)} className="select-all" onClick={()=>setSelected(new Set(all?[]:sources.map(sourceKey)))}>
        <SelectBox active={all} mixed={!!selected.size&&!all}/>Select all<span>{selected.size} selected</span>
      </button>}
      <div className="source-list">
        {ordered.map(l=>{
          const key=sourceKey(l)
          const group=list.filter(m=>sourceKey(m)===key)
          const checking=!review&&!handled
          const isManual=handled&&l.result==='Confirmation needed'
          const opened=reading===key
          return <div key={key} className="sub-wrap">
            <div className="sub-line">
              <button role={checking?'checkbox':undefined} aria-checked={checking?selected.has(key):undefined} disabled={busy}
                onClick={()=>checking?toggle(key):setReading(opened?undefined:key)}>
                {checking&&<SelectBox active={selected.has(key)}/>}<Avatar l={l} size={31}/>
                <span><b>{l.from}</b><small>{l.listId || l.address || l.subject}</small></span>
              </button>
              {handled?isManual?<Button tone="soft" onClick={()=>setConfirming(key)}>Confirm</Button>:
                <span className={clsx('sub-status',l.result==='Unsubscribed'&&'cancelled')}>{l.result==='Unsubscribed'&&<Check size={14}/>}{l.result}</span>:
                <button data-kubai-trigger="" className="peek-button" aria-label={'View messages from '+l.from+' · '+group.length} aria-expanded={opened} onClick={()=>setReading(opened?undefined:key)}>{group.length} {group.length===1?'email':'emails'}<ChevronRight size={14} trigger="parent"/></button>}
            </div>
            {confirming===key&&<div className="manual-confirm"><p>{l.from} needs a second confirmation. Unsubscribe from this demo newsletter?</p>
              <Button tone="line" onClick={()=>setConfirming(undefined)}>Later</Button>
              <Button tone="main" onClick={()=>manualDone(l)}>Confirm unsubscribe</Button></div>}
            {opened&&<div className="peek">
              {group.map(m=><div key={m.id}><b>{m.subject}</b><p>{m.text.slice(0,230)}</p></div>)}
              {!demo&&(l.link?<SafeLink url={l.link} label="Open unsubscribe page"/>:<p>No usable link found. Check the original message or the sender’s website.</p>)}
            </div>}
          </div>
        })}
      </div>
      {review&&!handled&&<div className="hint-row"><Info size={17}/>Demo inbox only. {sources.length-selected.size>0?`You’ll keep the other ${sources.length-selected.size}.`:'The original messages will stay in your inbox.'}</div>}
      {!demo&&!handled&&<div className="hint-row"><SafeIcon color="#4795ef" size={21}/>{review?'Only your local inbox changes. You can turn this off in Settings.':!canArchive&&selected.size?'Some messages have no list ID or sender address. Deselect them to auto-archive.':'This organizes mail on your device. Visit the sender’s website to unsubscribe.'}</div>}
    </section>
    <footer className="sheet-foot">
      {handled?<><span className="sub-foot-result">{manual.length?'Pending requests stay in To do':'Originals kept'}</span><i/><Button tone="main" onClick={finishOverlay}>{manual.length?'Finish later':'Done'}</Button></>:
        review?<><Button disabled={busy} onClick={()=>setReview(false)}>Back</Button><i/>{demo?<Button tone="danger" busy={busy} onClick={apply}>{busy?'Working':`Unsubscribe (${selected.size})`}</Button>:
          <Button tone="main" disabled={!canArchive} onClick={()=>{archiveSubscriptions(list.filter(l=>selected.has(sourceKey(l))));finishOverlay()}}>Auto-archive ({selected.size})</Button>}</>:
        demo?<><Button tone="quiet" onClick={()=>{finish(ids,'Kept','Kept all subscriptions');finishOverlay()}}>Keep all</Button><i/>
          <Button tone="main" disabled={!selected.size} onClick={()=>{setReview(true);setReading(undefined)}}>Unsubscribe{selected.size?' ('+selected.size+')':''}<ArrowUpRight size={15}/></Button></>:
        <><Button tone="line" disabled={!canArchive} onClick={()=>{setReview(true);setReading(undefined)}}><Archive size={16}/>Auto-archive</Button><i/><Button tone="main" disabled={!selected.size} onClick={()=>{
          finish(list.filter(l=>selected.has(sourceKey(l))).map(l=>l.id),'Done','Subscriptions reviewed');finishOverlay()
        }}>Mark as done</Button></>}
    </footer>
  </Sheet>
}

function localDate(t:number) {
  const d=new Date(t)
  return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
export function Snooze({ids}:{ids:string[]}) {
  const [start]=useState(()=>Date.now())
  const [date,setDate]=useState('')
  const tomorrow=new Date(start);tomorrow.setDate(tomorrow.getDate()+1);tomorrow.setHours(9,0,0,0)
  const monday=new Date(tomorrow)
  monday.setDate(monday.getDate()+(8-monday.getDay())%7)
  if(+monday===+tomorrow)monday.setHours(14)
  const options=[
    ['In one hour',start+hour,Clock],['Tomorrow',+tomorrow,DayIcon],['Next Monday',+monday,Cal]
  ] as const
  function choose(t:number) {
    if(!Number.isFinite(t)||t<=Date.now()){toast.error('Choose a time in the future.');return}
    snooze(ids,t);finishOverlay()
  }
  return <Sheet title="Snooze" subtitle="Choose when this action should come back." headingIcon={<Later color="#efa63e" size={33}/>} className="snooze">
    <section className="sheet-scroll">
      {options.map(([name,time,Icon])=><button key={name} className="time-choice" data-kubai-trigger="" onClick={()=>choose(time)}>
        <Icon size={20} color="#5084e6" trigger="parent"/><b>{name}</b><span>{time===+tomorrow?clock(time):timeLabel(time,start,true)}</span><ChevronRight size={16}/></button>)}
      <label className="custom-time"><Calendar size={18} strokeWidth={1.7}/>Custom
        <span className="custom-field">
          <input aria-label="Custom snooze time" lang="en-US" type="datetime-local" value={date} min={localDate(start+minute)} onChange={event=>setDate(event.target.value)}/>
          <span aria-hidden>{date?timeLabel(+new Date(date),start,true):'Choose date and time'}</span>
        </span>
      </label>
    </section>
    <footer className="sheet-foot"><i/><Button onClick={dismiss}>Cancel</Button><Button tone="main" disabled={!date} onClick={()=>choose(new Date(date).getTime())}>Snooze</Button></footer>
  </Sheet>
}
