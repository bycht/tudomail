import { tr, qty } from './i18n.ts'
import { useState, useEffect, type ReactNode } from 'react'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'motion/react'
import clsx from 'clsx'
import { getPhase, makeDraft, minute, clock, resultText, timeLabel } from './model.ts'
import { briefings, cardCopy, todayCopy, summaryOf } from './brief.ts'
import { useTranslatedLetter } from './translation.ts'
import {expiredCode} from './versions.ts'
import { replyChoices } from './prepared.ts'
import { openChat, go, useAI } from './store.ts'
import type { Letter, Task } from './model.ts'
import { useData, useDemo, useInbox, useView, openLetter, finish, move, restore, show, updateLetters, saveDraft, view, dismiss } from './store.ts'
import { Button, CopyButton, IconButton, Options } from './ui.tsx'
import type { Choice } from './ui.tsx'
import { ReplyFields } from './cardParts.tsx'
import { ActionTools } from './actionTools.tsx'
import { visibleView } from './actionPolicy.ts'
import { inlineExample } from './live/examples.ts'
import { LiveTool } from './live/LiveTool.tsx'
import { todayToolIndex } from './mailActions.ts'
import { InlineReply } from './compose.tsx'
import { waiting } from './followUp.ts'
import { FollowUpCard } from './followUpControls.tsx'
import { MailboxLabel } from './mailboxLabel.tsx'
import { mailIdentity } from './profiles/MailIdentity.tsx'
import { Archive, CheckCheck, ChevronRight, CircleCheck, Clock, LayersIcon, MailOpen, MessagesSquare, More, Reply, RotateCcw, Star, Trash, Undo, Zap } from './icons.ts'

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
    if(l.kind==='reply'||l.plan?.action==='reply')actions.push({name:tr('No reply needed'),icon:<CircleCheck size={16}/>,run:()=>finish(ids,'No reply needed',tr('Marked as no reply needed'))})
    if(l.kind==='offer')actions.push({name:tr('Skip'),icon:<CircleCheck size={16}/>,run:()=>finish(ids,'Skipped',tr('Offer skipped'))})
    if(!l.result) actions.push({name:tr('Snooze'),icon:<Clock size={16} trigger="parent"/>,run:()=>show({type:'snooze',ids})})
    actions.push({name:tr('Mark as done'),icon:<CircleCheck trigger="parent" size={16}/>,run:()=>finish(ids,'Done',tr('Marked as done'))})
  }
  if(l.kind!=='newsletter'&&l.address)actions.push({name:tr('Open chat'),icon:<MessagesSquare size={16} trigger="parent"/>,run:()=>openChat(l)})
  if((l.plan||l.kind==='reply')&&phase!=='done')actions.push({name:tr('Not an action'),icon:<MailOpen size={16} trigger="parent"/>,run:()=>{
    updateLetters([l.id],{kind:'read',reviewed:'manual',tools:undefined,watch:undefined,plan:undefined,live:undefined,checked:undefined,action:undefined,extra:undefined,later:undefined},tr('Removed from Today. Kept in Inbox.'))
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
  const expired=expiredCode(l,now)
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
  return l.kind==='otp'?tr('{0} code',l.from):cardCopy(l).title
}
function LaterLabel({l}:{l:Letter}){
  const now=useView(s=>s.now)
  return <span className="later-info"><Clock size={14}/>{timeLabel(l.later!,now,true)}</span>
}
export function ActionButtons({l,display=l,location='feed',inline=false}:{l:Letter,display?:Letter,location?:'feed'|'letter'|'focus',inline?:boolean}){
  const box=useInbox()
  const found=box.drafts.find(d=>d.parent===l.id)
  const demo=useDemo()
  const now=useView(s=>s.now)
  const [choosing,choose]=useState(false)
  const reader=location==='letter'
  const close=()=>{if(reader)dismiss()}
  const phase=getPhase(l,now)
  if(l.kind==='newsletter') return <Button tone="soft" onClick={()=>show({type:'subscriptions',ids:[l.id]})}>{tr('Manage subscriptions')}<ChevronRight size={15}/></Button>
  if(l.kind==='otp') return <CodeBlock l={l} after={close}/>
  if(phase==='done') return <div className="result-badge"><CircleCheck size={15}/>{l.result&&tr(l.result)}</div>
  function openReply(text=''){
    const draft=found||{...makeDraft(l),text}
    if(!found && text)saveDraft(draft)
    if(reader|| (!demo && (!l.address || (!!l.replyTo && l.address!==l.replyTo) || draft.to!==l.address))) show({type:'compose',draft})
    else {view({editing:l.id});updateLetters([l.id],{read:true})}
  }
  const review=l.plan?.action==='review'
  const complete=l.plan?.action==='complete'
  const custom=visibleView(l,demo)
  const reply=!review&&!complete&&(l.kind==='reply'||l.kind==='action')&&(!custom||!!found||inline)
  const offer=l.kind==='offer'&&!custom
  function resolve(){
    if(reply)finish([l.id],'No reply needed',tr('Marked as no reply needed'))
    else if(offer)finish([l.id],'Skipped',tr('Offer skipped'))
    else finish([l.id],'Done',tr(review?'Marked reviewed in Tudo Mail':'Marked as done'))
    close()
  }
  const label=tr(reply?'No reply needed':offer?'Skip':review?'Mark reviewed':'Mark as done')
  const secondary=<Button tone={reader?(complete||review?'soft':'line'):'quiet'} className="resolve-task" onClick={resolve}>
    {!reader&&<CircleCheck size={16} trigger="parent"/>}{label}
  </Button>
  const respond=<Button tone={reader?(reply?'main':'line'):'soft'} onClick={()=>openReply(display.plan?.draft||l.plan?.draft)}>
    <Reply size={16} trigger="parent" strokeWidth={1.9}/>{found?tr('Resume reply'):tr('Reply')}
  </Button>
  const promotion=<Button tone="soft" onClick={()=>show({type:'offer',id:l.id})}><Zap size={16} variant="solid-tint" trigger="parent"/>{demo?l.stamp==='claude'?tr('Apply for credits'):tr('Join beta'):tr('Review offer')}</Button>
  if(reader)return <div className="cta-row">
    {complete||review?<>{secondary}{(!review||found)&&respond}</>:<>{offer?promotion:respond}{secondary}</>}
  </div>

  const row=(main:ReactNode)=><div className="today-actions">{main}{secondary}</div>
  const details=<Button tone="soft" onClick={()=>openLetter(l)}>{tr('View details')}<ChevronRight size={15}/></Button>
  const received=l.watch?.replyId&&box.letters.find(x=>x.id===l.watch?.replyId&&x.folder!=='trash')
  if(received)return row(<Button tone="soft" onClick={()=>openLetter(received)}>{tr('View reply')}<ChevronRight size={15}/></Button>)
  if(found)return row(respond)
  if(custom&&inline)return <LiveTool letter={l} cardReply={(draft,disabled)=>row(draft&&
    <Button tone="soft" disabled={disabled} onClick={()=>openReply(draft.text)}>
      <Reply size={16} trigger="parent"/>{draft.label}
    </Button>)}/>
  if(custom)return row(details)
  if(offer)return row(promotion)
  if(reply){
    const labels=l.plan?.blocks.find(b=>b.type==='fields')?.items.map(it=>it.value)
    if(labels)return <ReplyFields key={l.id} labels={labels} display={display.plan?.blocks.find(b=>b.type==='fields')?.items.map(it=>it.value)} open={openReply} secondary={secondary}/>
    const choices=replyChoices(l)
    const captions=replyChoices(display)
    if(!choices)return row(respond)
    if(!choosing)return row(<Button tone="soft" onClick={()=>choose(true)} aria-expanded={false}><Reply size={16}/>{tr('Reply')}</Button>)
    return <div className="today-actions prepared-choices" role="group" aria-label={tr('Reply with a choice')}>
      {choices.map(({value,reply},i)=>{
        const caption=captions?.[i]?.value||value
        return <Button tone="soft" key={value} onClick={()=>openReply(captions?.[i]?.reply||reply)} aria-label={tr('Reply with {0}',caption)}><span>{caption}</span></Button>
      })}
      <Button onClick={()=>openReply()}>{tr('Other reply')}</Button>
      <Button tone="quiet" onClick={()=>choose(false)}>{tr('Back')}</Button>
    </div>
  }
  const index=todayToolIndex(l)
  if(index!==undefined)return <ActionTools key={l.id} l={l} compact={{index,secondary}}/>
  const copy=l.plan?.blocks.find(b=>b.type==='copy')?.items[0]?.value
  if(copy&&l.plan?.primary===undefined&&!l.tools?.length)return row(<CopyButton value={copy}/>)
  return row(details)
}

function RemindButton({task}:{task:Task}){
  return <IconButton label={tr('Snooze')} className="remind-btn" onClick={()=>show({type:'snooze',ids:task.sources.map(l=>l.id)})}>
    <Clock size={16} trigger="parent" strokeWidth={1.7}/>
  </IconButton>
}

function BriefLine({l,onlyUnread}:{l:Letter,onlyUnread:boolean}){
  const {letter,ref}=useTranslatedLetter(l,'task')
  const sender=mailIdentity(useInbox(),l,21)
  return <button ref={ref} onClick={()=>openLetter(l)}>{sender.avatar}<b>{sender.name}</b><span>{onlyUnread&&letter.highlight||summaryOf(letter)}</span></button>
}

function SubscriptionCard({task}:{task:Task}) {
  const {sources,item,phase}=task
  const manual=sources.filter(l=>l.result==='Confirmation needed').length
  const onlyUnread=phase==='pending'&&!manual
  const recent=onlyUnread?sources.filter(l=>!l.read):sources
  const groups=briefings(recent)
  const inbox=useInbox()
  const sender=manual?mailIdentity(inbox,item,40,{batch:sources}):undefined
  const manage=()=>show({type:'subscriptions',ids:sources.map(m=>m.id)})
  return <>
      <button className="card-hit" tabIndex={-1} aria-hidden onClick={manual?manage:()=>go('digest')}/>
    {sender?.grouped?sender.avatar:<span className="stack-mark"><LayersIcon size={35} color="#8360ee" trigger="none"/></span>}
    <div className="card-content">
      <div className="meta"><b>{sender?.grouped?sender.name:tr(manual?'Subscriptions':'Briefing')}</b><span className="meta-divider"/><span>{onlyUnread?qty(recent.length,'update'):qty(sources.length,'message')}</span>{phase==='later'&&<LaterLabel l={item}/>}</div>
      {manual?<h2>{tr('Confirm {0}',qty(manual,'unsubscribe request'))}</h2>:
        <div className="brief-lines">{groups.slice(0,3).map(({key,latest})=>
          <BriefLine key={key} l={latest} onlyUnread={onlyUnread}/>)}</div>}
      <div className="subs-foot">
        {!manual&&<Button tone="soft" onClick={()=>go('digest')}>{tr('Open briefing')}<ChevronRight size={15}/></Button>}
        {!!manual&&<Button tone="main" onClick={manage}>{tr('Continue')}</Button>}
      </div>
    </div>
    <div className="corner">{!manual&&<RemindButton task={task}/>}<TaskMenu task={task}/></div>
  </>
}

function DoneCard({task,display}:{task:Task,display:Letter}){
  const {item:l,sources}=task
  const demo=useDemo()
  const now=useView(s=>s.now)
  const subscriptions=l.kind==='newsletter'
  const sender=mailIdentity(useInbox(),l,40,{batch:subscriptions?sources:undefined})
  const generic=subscriptions&&!sender.grouped
  return <>
    <button className="card-hit" aria-label={subscriptions?tr('View results'):tr('Open email from {0}',sender.label)} onClick={()=>subscriptions?show({type:'subscriptions',ids:sources.map(m=>m.id)}):openLetter(l)}/>
    {generic?<span className="stack-mark"><LayersIcon size={33} color="#8360ee"/></span>:sender.avatar}
    <div className="card-content">
      <div className="meta"><b>{generic?tr('Subscriptions'):sender.name}</b>
        {!subscriptions&&<MailboxLabel mail={l}/>}
        <span className="meta-divider"/><span>{timeLabel(l.finished||l.time,now)}</span>
      </div>
      <h2>{subscriptions?tr('Newsletter review'):l.kind==='otp'?l.subject:actionTitle(display)}</h2>
      <span className="result-badge"><CheckCheck size={15}/>{resultText(task,demo)}</span>
    </div>
    <div className="corner"><TaskMenu task={task}/></div>
  </>
}
function OtpCard({task}:{task:Task}) {
  const {item:l,phase}=task
  const now=useView(s=>s.now)
  const remaining=l.expires?Math.ceil((l.expires-now)/minute):null
  const inbox=useInbox()
  const sender=mailIdentity(inbox,l,42)
  const siblings=inbox.letters.filter(m=>m.kind==='otp'&&!expiredCode(m,now)&&m.folder==='inbox'&&m.accountId===l.accountId&&(m.address||m.from)===(l.address||l.from)&&getPhase(m,now)===phase)
  const latest=siblings.length>1&&siblings.reduce((a,b)=>b.time>a.time?b:a).id===l.id
  const exact=clock(l.time,true)
  const stamp=siblings.length>1 && new Date(l.time).toDateString()===new Date(now).toDateString()?exact:timeLabel(l.time,now)
  return <>
    <button className="card-hit" aria-label={tr('Open code from {0}',sender.label)} onClick={()=>openLetter(l)}/>
    {sender.avatar}
    <div className="card-content">
      <h2>{sender.name} <span>{tr('code')}</span></h2>
      <div className="meta">{latest&&<span className="newest">{tr('Latest')}</span>}<time dateTime={new Date(l.time).toISOString()}>{stamp}</time>
        <MailboxLabel mail={l}/>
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
  const pending=useAI(s=>s.progress.has(l.id))
  const demo=useDemo()
  const checking=!demo&&pending
  const inline=phase==='pending'&&inlineExample(l,demo)
  const done=phase==='done'
  const kind=l.kind
  const followUp=waiting(l)
  const compact=!followUp&&!done&&kind!=='otp'&&kind!=='newsletter'
  const inbox=useInbox()
  const sender=compact?mailIdentity(inbox,l,34):undefined
  const {letter:display,ref}=useTranslatedLetter(l,'task')
  const {title,text}=compact?todayCopy(display):{title:'',text:undefined}
  return <article ref={kind==='newsletter'||kind==='otp'?undefined:ref} className={clsx('action-card',done?'done':kind,compact&&'compact',editing&&'editing',focused&&'focused')} data-action={task.id}>
    {followUp?<FollowUpCard l={l} subject={display.subject}/>:done?<DoneCard task={task} display={display}/>:kind==='otp'?<OtpCard task={task}/>:kind==='newsletter'?<SubscriptionCard task={task}/>:sender&&<>
      {!editing&&<button className="card-hit" onClick={()=>openLetter(l)} aria-label={tr('View details')+' · '+title+' · '+sender.label} title={sender.label+' · '+tr('View email')}/>}
      {sender.avatar}
      <div className="card-content">
        <div className="today-heading">
          {sender.grouped?sender.name:inline&&<span className="mail-names"><bdi className="group-label">{sender.name}</bdi></span>}
          <h2>{title}</h2>
          <MailboxLabel mail={l}/>
          {phase==='later'&&<LaterLabel l={l}/>}
          {checking&&<span className="live-checking" role="status">{tr('AI is reviewing')}</span>}
        </div>
        {text&&<p className="card-summary">{text}</p>}
        <div className={clsx('edit-space',editing&&'is-open')}>
          <div>{editing&&<InlineReply key={l.id} l={l}/>}</div>
        </div>
        {!editing&&<ActionButtons key={l.id} l={l} display={display} location={focused?'focus':'feed'} inline={inline}/>}
      </div>
      <div className="corner">
        {l.star&&<StarButton l={l}/>}
        <TaskMenu task={task}/>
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
