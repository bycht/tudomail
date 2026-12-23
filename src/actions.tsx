import { tr, qty } from './i18n.ts'
import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'motion/react'
import clsx from 'clsx'
import { getPhase, makeDraft, minute, clock, resultText, timeLabel, uniqueSources } from './model.ts'
import type { Letter, Task } from './model.ts'
import { useData, useDemo, useInbox, useView, openLetter, finish, move, restore, show, updateLetters, saveDraft, view, dismiss } from './store.ts'
import { Avatar, Button, CopyButton, IconButton, Options } from './ui.tsx'
import type { Choice } from './ui.tsx'
import { CardParts } from './cardParts.tsx'
import { InlineReply } from './compose.tsx'
import { Archive, CheckCheck, ChevronRight, CircleCheck, Clock, Eye, LayersIcon, MailOpen, More, Reply, RotateCcw, Star, Trash, Undo, Zap } from './icons.ts'

export function StarButton({l}:{l:Letter}) {
  return <IconButton label={l.star?tr('Remove star'):tr('Add star')} className={clsx('star-btn',l.star&&'starred')} aria-pressed={!!l.star} onClick={()=>updateLetters([l.id],{star:!l.star})}>
    <Star size={17} strokeWidth={1.75} trigger="parent" active={!!l.star} variant={l.star?'fill':'outline'}/>
  </IconButton>
}
export function TaskMenu({task}:{task:Task}){
  const {item:l,phase,sources}=task
  const ids=sources.map(m=>m.id)
  const actions:Choice[]=[
    {name:l.kind==='newsletter'?tr('View newsletters'):tr('View email'),icon:<MailOpen trigger="parent" size={16}/>,run:()=>l.kind==='newsletter'?show({type:'subscriptions',ids}):openLetter(l)},
    {name:l.star?tr('Remove star'):tr('Add star'),icon:<Star size={16} trigger="parent"/>,run:()=>updateLetters(ids,{star:!l.star},l.star?tr('Star removed'):tr('Star added'))},
  ]
  if(phase!=='done'){
    if(!l.result) actions.push({name:tr('Snooze'),icon:<Clock size={16} trigger="parent"/>,run:()=>show({type:'snooze',ids})})
    actions.push({name:tr('Mark as done'),icon:<CircleCheck trigger="parent" size={16}/>,run:()=>finish(ids,'Done',tr('Marked as done'))})
  }
  if(l.plan&&phase!=='done')actions.push({name:tr('Not an action'),icon:<MailOpen size={16} trigger="parent"/>,run:()=>{
    updateLetters([l.id],{kind:'read',reviewed:'manual',plan:undefined,checked:undefined,action:undefined,extra:undefined,later:undefined},tr('Removed from Today. Kept in Inbox.'))
    view({editing:undefined})
  }})
  if(phase!=='pending')actions.push({name:tr('Move to To do'),icon:<Undo size={16} trigger="parent"/>,run:()=>restore(ids)})
  actions.push({name:tr('Archive'),icon:<Archive trigger="parent" size={16}/>,run:()=>move(ids,'archive'),divider:true},
    {name:tr('Move to Trash'),icon:<Trash trigger="parent" size={16}/>,run:()=>move(ids,'trash'),danger:true})
  return <Options items={actions} label={l.kind==='newsletter'?tr('Subscription options'):tr('More actions for {0}',l.from)} trigger={<button type="button" className="icon-btn more-btn" data-kubai-trigger=""><More size={20} trigger="parent"/></button>}/>
}

function renew(l:Letter) {
  if(useData.getState().box!=='demo') return
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1_000_000).padStart(6,'0')
  const time=Date.now()
  updateLetters([l.id],original=>({...original,code,time,text:original.text.replace(original.code||'',code),expires:time+10*minute,read:false,result:undefined,finished:undefined,later:undefined}))
  view({now:time})
  toast(tr('New demo code generated'))
}
export function CodeBlock({l,after}:{l:Letter,after?:()=>void}){
  const now=useView(s=>s.now)
  const demo=useDemo()
  const expired=!!l.expires && l.expires<=now
  const code=l.code||''
  return <div className={clsx('code-block',expired&&'expired')}>
    <span className="digits" dir="ltr" aria-label={tr('Code {0}',code)}>{code.length===6?<>{code.slice(0,3)}<span>{code.slice(3)}</span></>:code}</span>
    {expired?(demo?<Button tone="soft" onClick={()=>renew(l)}><RotateCcw size={15} trigger="parent"/>{tr('New code')}</Button>:<Button tone="line" onClick={()=>{finish([l.id],'Expired');after?.()}}>{tr('Dismiss')}</Button>):
      <CopyButton value={code} allowCopy={()=>{
        const time=Date.now()
        if(!l.expires||time<l.expires)return true
        view({now:time});toast(tr('Code expired'));return false
      }} onSuccess={()=>{
        if(!l.result) finish([l.id],'Copied',tr('Code copied'))
        else toast.success(tr('Copied'))
        after?.()
      }}/>}
  </div>
}

export function actionTitle(l: Letter){
  return l.kind==='otp'?tr('{0} code',l.from):l.action || l.subject
}
function LaterLabel({l}:{l:Letter}){
  const now=useView(s=>s.now)
  return <span className="later-info"><Clock size={14}/>{timeLabel(l.later!,now,true)}</span>
}
export function ActionButtons({l,location='feed'}:{l:Letter,location?:'feed'|'letter'|'focus'}){
  const found=useInbox().drafts.find(d=>d.parent===l.id)
  const demo=useDemo()
  const now=useView(s=>s.now)
  const close=()=>{if(location==='letter')dismiss()}
  const phase=getPhase(l,now)
  if(l.kind==='newsletter') return <Button tone="soft" onClick={()=>show({type:'subscriptions',ids:[l.id]})}>{tr('Manage subscriptions')}<ChevronRight size={15}/></Button>
  if(l.kind==='otp') return <CodeBlock l={l} after={close}/>
  if(phase==='done') return <div className="result-badge"><CircleCheck size={15}/>{l.result&&tr(l.result)}</div>
  function openReply(text=''){
    const draft=found||{...makeDraft(l),text}
    if(!found && text)saveDraft(draft)
    if(location==='letter'|| (!demo && (!l.address || (!!l.replyTo && l.address!==l.replyTo) || draft.to!==l.address))) show({type:'compose',draft})
    else {view({editing:l.id});updateLetters([l.id],{read:true})}
  }
  if(l.plan?.action==='complete')return <div className="cta-row">
    <Button tone="soft" onClick={()=>{finish([l.id],'Done',tr('Marked as done'));close()}}><CircleCheck size={16} trigger="parent"/>{tr('Mark as done')}</Button>
    <Button onClick={()=>openReply()}>{found?tr('Resume reply'):tr('Reply')}</Button>
  </div>
  const choices=l.plan?.blocks.find(b=>b.type==='choices')
  if(choices && !found && location!=='letter')return <div className="cta-row prepared-choices" role="group" aria-label={tr('Reply with a choice')}>
    {choices.items.map(({value,reply})=><Button tone="soft" key={value} onClick={()=>openReply(reply)} aria-label={tr('Reply with {0}',value)}><Reply size={15} trigger="parent"/><span>{value}</span></Button>)}
    <Button onClick={()=>openReply()}>{tr('Other reply')}</Button>
  </div>
  const reply=l.kind==='reply'||l.kind==='action'
  return <div className="cta-row">
    {reply ? <>
      <Button tone="main" onClick={()=>openReply(l.plan?.draft)}><Reply size={16} trigger="parent" strokeWidth={1.9}/>{found?tr('Resume reply'):tr('Reply')}</Button>
      <Button onClick={()=>{finish([l.id],'No reply needed',tr('Marked as no reply needed'));close()}}>{tr('No reply needed')}</Button>
    </>:<>
      <Button tone="soft" onClick={()=>show({type:'offer',id:l.id})}><Zap size={16} variant="solid-tint" trigger="parent"/>{demo?l.stamp==='claude'?tr('Apply for credits'):tr('Join beta'):tr('Review offer')}</Button>
      <Button tone="line" onClick={()=>{finish([l.id],'Skipped',tr('Offer skipped'));close()}}>{tr('Skip')}</Button>
    </>}
  </div>
}

function RemindButton({task}:{task:Task}){
  return <IconButton label={tr('Snooze')} className="remind-btn" onClick={()=>show({type:'snooze',ids:task.sources.map(l=>l.id)})}>
    <Clock size={16} trigger="parent" strokeWidth={1.7}/>
  </IconButton>
}
function Meta({task}:{task:Task}){
  const now=useView(s=>s.now)
  const {item:l,phase}=task
  return <div className="meta">
    <b>{l.from}</b>
    <span className="meta-divider"/>
    <time dateTime={new Date(l.time).toISOString()}>{timeLabel(l.time,now)}</time>
    {phase==='later'&&<LaterLabel l={l}/>}
  </div>
}

export function SourceStack({sources,limit=5,size=28}:{sources:Letter[],limit?:number,size?:number}) {
  return <div className="source-stack">{sources.slice(0,limit).map(m=><Avatar l={m} key={m.id} size={size}/>)}
    {sources.length>limit && <span className="rest" style={{width:size,height:size}}>+{sources.length-limit}</span>}</div>
}
function SubscriptionCard({task}:{task:Task}) {
  const {sources,item,phase}=task
  const demo=useDemo()
  const unique=uniqueSources(sources)
  const count=unique.length
  const manual=sources.filter(l=>l.result==='Confirmation needed').length
  const manage=()=>show({type:'subscriptions',ids:sources.map(m=>m.id)})
  return <>
    <button className="card-hit" aria-label={tr('Review subscriptions')} onClick={manage}/>
    <span className="stack-mark"><LayersIcon size={35} color="#8360ee" trigger="none"/></span>
    <div className="card-content">
      <div className="meta"><b>{tr('Subscriptions')}</b><span className="meta-divider"/><span>{qty(sources.length,'message')}</span>{phase==='later'&&<LaterLabel l={item}/>}</div>
      <h2>{manual?tr('Confirm {0}',qty(manual,'unsubscribe request')):demo?
        count===1?tr('Keep receiving this newsletter?'):tr('Keep receiving these {0} newsletters?',count):
        tr('Review {0}',qty(count,'subscription'))}</h2>
      <div className="subs-foot">
        <SourceStack sources={unique}/>
        <Button tone="line" onClick={manage}>{manual?tr('Continue'):demo?tr('Manage subscriptions'):tr('Review subscriptions')}<ChevronRight size={15} trigger="parent" strokeWidth={1.9}/></Button>
      </div>
    </div>
    <div className="corner">{!manual&&<RemindButton task={task}/>}<TaskMenu task={task}/></div>
  </>
}

function DoneCard({task}:{task:Task}){
  const {item:l,sources}=task
  const demo=useDemo()
  const now=useView(s=>s.now)
  const isGroup=l.kind==='newsletter'
  return <>
    <button className="card-hit" aria-label={isGroup?tr('View results'):tr('Open email from {0}',l.from)} onClick={()=>isGroup?show({type:'subscriptions',ids:sources.map(m=>m.id)}):openLetter(l)}/>
    {isGroup?<span className="stack-mark"><LayersIcon size={33} color="#8360ee"/></span>:<Avatar l={l}/>}
    <div className="card-content">
      <div className="meta"><b>{isGroup?tr('Subscriptions'):l.from}</b><span className="meta-divider"/><span>{timeLabel(l.finished||l.time,now)}</span></div>
      <h2>{isGroup?tr('Newsletter review'):l.kind==='otp'?l.subject:actionTitle(l)}</h2>
      <span className="result-badge"><CheckCheck size={15}/>{resultText(task,demo)}</span>
    </div>
    <div className="corner"><TaskMenu task={task}/></div>
  </>
}
function OtpCard({task}:{task:Task}) {
  const {item:l,phase}=task
  const now=useView(s=>s.now)
  const remaining=l.expires?Math.ceil((l.expires-now)/minute):null
  const siblings=useInbox().letters.filter(m=>m.kind==='otp'&&m.folder==='inbox'&&(m.address||m.from)===(l.address||l.from)&&getPhase(m,now)===phase)
  const latest=siblings.length>1&&siblings.reduce((a,b)=>b.time>a.time?b:a).id===l.id
  const exact=clock(l.time,true)
  const stamp=siblings.length>1 && new Date(l.time).toDateString()===new Date(now).toDateString()?exact:timeLabel(l.time,now)
  return <>
    <button className="card-hit" aria-label={tr('Open code from {0}',l.from)} onClick={()=>openLetter(l)}/>
    <Avatar l={l} size={42}/>
    <div className="card-content">
      <h2>{l.from} <span>{tr('code')}</span></h2>
      <div className="meta">{latest&&<span className="newest">{tr('Latest')}</span>}<time dateTime={new Date(l.time).toISOString()}>{stamp}</time>
        {remaining!==null&&<><span className="meta-divider"/><span>{remaining>0?tr('{0} min left',remaining):tr('Expired')}</span></>}
        {phase==='later' && <LaterLabel l={l}/>}
      </div>
    </div>
    <CodeBlock l={l}/>
    <div className="corner"><TaskMenu task={task}/></div>
  </>
}
export function TaskCard({task,focused=false}:{task:Task,focused?:boolean}){
  const {item:l,phase}=task
  const overlay=useView(s=>s.overlay)
  const editing=useView(s=>s.editing)===l.id && (!overlay||focused)
  const hasDraft=useInbox().drafts.some(d=>d.parent===l.id)
  const done=phase==='done'
  const details=()=>openLetter(l)
  const kind=l.kind
  return <article className={clsx('action-card',done?'done':kind,editing&&'editing',focused&&'focused')} data-action={task.id}>
    {done?<DoneCard task={task}/>:kind==='otp'?<OtpCard task={task}/>:kind==='newsletter'?<SubscriptionCard task={task}/>:<>
      {!editing && <button className="card-hit" onClick={details} aria-label={l.from+' · '+tr('View email')}/>}
      <Avatar l={l} size={42}/>
      <div className="card-content">
        <Meta task={task}/>
        <h2>{actionTitle(l)}</h2>
        {l.extra&&<p className="card-extra">{l.extra}</p>}
        {l.plan && !editing && <CardParts l={l} showChoices={hasDraft}/>}
        <div className={clsx('edit-space',editing&&'is-open')}>
          <div>{editing &&<InlineReply key={l.id} l={l}/>}</div>
        </div>
        {!editing&&<div className="card-footer">
          <ActionButtons l={l} location={focused?'focus':'feed'}/>
          <button className="read-original" aria-label={tr('View email')} onClick={details} data-kubai-trigger=""><span>{tr('View email')}</span><ChevronRight size={14} strokeWidth={1.85} trigger="parent"/><Eye className="orig-eye" size={17}/></button>
        </div>}
      </div>
      <div className="corner">
        {(l.star||focused)&&<StarButton l={l}/>}
        <RemindButton task={task}/><TaskMenu task={task}/>
      </div>
    </>}
  </article>
}

export function ActionList({tasks}:{tasks:Task[]}){
  const [motionOK,setMotionOK]=useState(true)
  const allowed=useData(s=>s.motion)
  useEffect(()=>{
    const query=window.matchMedia('(prefers-reduced-motion: reduce)')
    const mouse=()=>setMotionOK(!query.matches)
    const key=()=>setMotionOK(false)
    mouse()
    window.addEventListener('pointerdown',mouse,true);window.addEventListener('keydown',key,true)
    query.addEventListener('change',mouse)
    return ()=>{window.removeEventListener('pointerdown',mouse,true);window.removeEventListener('keydown',key,true);query.removeEventListener('change',mouse)}
  },[])
  const play=motionOK&&allowed
  return <div className="task-list">
    <AnimatePresence mode="popLayout" initial={false}>
      {tasks.map(t=><motion.div key={t.id} className="task-slot" layout={play?'position':false}
        transition={{duration:play?.23:0,ease:[.23,1,.32,1]}}
        initial={play?{opacity:0,transform:'translateY(7px) scale(.99)'}:false}
        animate={{opacity:1,transform:'translateY(0) scale(1)'}}
        exit={{opacity:0,transform:'translateY(-5px) scale(.985)',transition:{duration:play?.15:0,ease:[.23,1,.32,1]}}}>
        <TaskCard task={t}/>
      </motion.div>)}
    </AnimatePresence>
  </div>
}
