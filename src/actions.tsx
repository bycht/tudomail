import { useState, useEffect } from 'react'
import { toast } from 'sonner'
import { AnimatePresence, motion } from 'motion/react'
import clsx from 'clsx'
import { getPhase, makeDraft, minute, clock, pad, resultText, timeLabel, uniqueSources } from './model.ts'
import type { Letter, Task } from './model.ts'
import { useData, useDemo, useInbox, useView, openLetter, finish, move, restore, show, updateLetters, view, dismiss } from './store.ts'
import { Avatar, Button, CopyButton, IconButton, Options } from './ui.tsx'
import type { Choice } from './ui.tsx'
import { InlineReply } from './compose.tsx'
import { Archive, CheckCheck, ChevronRight, CircleCheck, Clock, Eye, LayersIcon, MailOpen, More, Reply, RotateCcw, Star, Trash, Undo, Zap } from './icons.ts'

export function StarButton({l}:{l:Letter}) {
  return <IconButton label={l.star?'取消星标':'添加星标'} className={clsx('star-btn',l.star&&'starred')} aria-pressed={!!l.star} onClick={()=>updateLetters([l.id],{star:!l.star})}>
    <Star size={17} strokeWidth={1.75} trigger="parent" active={!!l.star} variant={l.star?'fill':'outline'}/>
  </IconButton>
}
export function TaskMenu({task}:{task:Task}){
  const {item:l,phase,sources}=task
  const ids=sources.map(m=>m.id)
  const actions:Choice[]=[
    {name:l.kind==='newsletter'?'查看订阅邮件':'查看原文',icon:<MailOpen trigger="parent" size={16}/>,run:()=>l.kind==='newsletter'?show({type:'subscriptions',ids}):openLetter(l)},
    {name:l.star?'取消星标':'添加星标',icon:<Star size={16} trigger="parent"/>,run:()=>updateLetters(ids,{star:!l.star},l.star?'已取消星标':'已添加星标')},
  ]
  if(phase!=='done'){
    if(!l.result) actions.push({name:'稍后提醒',icon:<Clock size={16} trigger="parent"/>,run:()=>show({type:'snooze',ids})})
    actions.push({name:'标为已完成',icon:<CircleCheck trigger="parent" size={16}/>,run:()=>finish(ids,'已处理','已标为完成')})
  }
  if(phase!=='pending')actions.push({name:'移回待处理',icon:<Undo size={16} trigger="parent"/>,run:()=>restore(ids)})
  actions.push({name:'归档',icon:<Archive trigger="parent" size={16}/>,run:()=>move(ids,'archive'),divider:true},
    {name:'移到回收站',icon:<Trash trigger="parent" size={16}/>,run:()=>move(ids,'trash'),danger:true})
  return <Options items={actions} label={l.kind==='newsletter'?'订阅更多操作':l.from+'更多操作'} trigger={<button type="button" className="icon-btn more-btn" data-kubai-trigger=""><More size={20} trigger="parent"/></button>}/>
}

function renew(l:Letter) {
  if(useData.getState().box!=='demo') return
  const code=String(crypto.getRandomValues(new Uint32Array(1))[0]%1_000_000).padStart(6,'0')
  const time=Date.now()
  updateLetters([l.id],{code, time, text:l.text.replace(l.code||'',code), expires:time+10*minute,read:false,result:undefined,finished:undefined,later:undefined})
  view({now:time})
  toast('已生成新的示例验证码')
}
export function CodeBlock({l,after}:{l:Letter,after?:()=>void}){
  const now=useView(s=>s.now)
  const demo=useDemo()
  const expired=!!l.expires && l.expires<=now
  const code=l.code||''
  return <div className={clsx('code-block',expired&&'expired')}>
    <span className="digits" dir="ltr" aria-label={'验证码 '+code}>{code.length===6?<>{code.slice(0,3)}<span>{code.slice(3)}</span></>:code}</span>
    {expired?(demo?<Button tone="soft" onClick={()=>renew(l)}><RotateCcw size={15} trigger="parent"/>重新获取</Button>:<Button tone="line" onClick={()=>{finish([l.id],'已过期');after?.()}}>知道了</Button>):
      <CopyButton value={code} allowCopy={()=>{
        const time=Date.now()
        if(!l.expires||time<l.expires)return true
        view({now:time});toast('验证码已过期');return false
      }} onSuccess={()=>{
        if(!l.result) finish([l.id],'已复制','验证码已复制')
        else toast.success('已复制')
        after?.()
      }}/>}
  </div>
}

export function actionTitle(l: Letter){
  return l.kind==='otp'?l.from+' 验证码':l.action || l.subject
}
function LaterLabel({l}:{l:Letter}){
  const now=useView(s=>s.now)
  return <span className="later-info"><Clock size={14}/>{timeLabel(l.later!,now,true)} 提醒</span>
}
export function ActionButtons({l,location='feed'}:{l:Letter,location?:'feed'|'letter'|'focus'}){
  const found=useInbox().drafts.find(d=>d.parent===l.id)
  const demo=useDemo()
  const now=useView(s=>s.now)
  const close=()=>{if(location==='letter')dismiss()}
  const phase=getPhase(l,now)
  if(l.kind==='newsletter') return <Button tone="soft" onClick={()=>show({type:'subscriptions',ids:[l.id]})}>管理订阅<ChevronRight size={15}/></Button>
  if(l.kind==='otp') return <CodeBlock l={l} after={close}/>
  if(phase==='done') return <div className="result-badge"><CircleCheck size={15}/>{l.result}</div>
  const reply=l.kind==='reply'
  return <div className="cta-row">
    {reply ? <>
      <Button tone="main" onClick={()=>{
        if(location==='letter'|| (!demo && (!l.address || (!!l.replyTo && l.address!==l.replyTo) || (found && found.to!==l.address)))) show({type:'compose',draft:found||makeDraft(l)})
        else {view({editing:l.id});updateLetters([l.id],{read:true})}
      }}><Reply size={16} trigger="parent" strokeWidth={1.9}/>{found?'继续回复':'回复'}</Button>
      <Button onClick={()=>{finish([l.id],'无需回复','已选择不回复');close()}}>不回复</Button>
    </>:<>
      <Button tone="soft" onClick={()=>show({type:'offer',id:l.id})}><Zap size={16} variant="solid-tint" trigger="parent"/>{demo?l.stamp==='claude'?'申请额度':'申请内测':'查看申请'}</Button>
      <Button tone="line" onClick={()=>{finish([l.id],'已跳过','已跳过这次申请');close()}}>跳过</Button>
    </>}
  </div>
}

function RemindButton({task}:{task:Task}){
  return <IconButton label="稍后提醒" className="remind-btn" onClick={()=>show({type:'snooze',ids:task.sources.map(l=>l.id)})}>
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
  const manual=sources.filter(l=>l.result==='待确认退订').length
  const manage=()=>show({type:'subscriptions',ids:sources.map(m=>m.id)})
  return <>
    <button className="card-hit" aria-label="查看订阅清单" onClick={manage}/>
    <span className="stack-mark"><LayersIcon size={35} color="#8360ee" trigger="none"/></span>
    <div className="card-content">
      <div className="meta"><b>订阅清理</b><span className="meta-divider"/><span>{sources.length} 封邮件</span>{phase==='later'&&<LaterLabel l={item}/>}</div>
      <h2>{manual?`还有 ${manual} 个订阅需要确认`:demo?`这 ${count} 个订阅最近都没看，还要继续接收吗？`:`整理来自 ${count} 个来源的订阅邮件`}</h2>
      <div className="subs-foot">
        <SourceStack sources={unique}/>
        <Button tone="line" onClick={manage}>{manual?'继续处理':demo?'管理订阅':'查看订阅'}<ChevronRight size={15} trigger="parent" strokeWidth={1.9}/></Button>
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
    <button className="card-hit" aria-label={isGroup?'查看处理结果':'查看'+l.from+'原文'} onClick={()=>isGroup?show({type:'subscriptions',ids:sources.map(m=>m.id)}):openLetter(l)}/>
    {isGroup?<span className="stack-mark"><LayersIcon size={33} color="#8360ee"/></span>:<Avatar l={l}/>}
    <div className="card-content">
      <div className="meta"><b>{isGroup?'订阅清理':l.from}</b><span className="meta-divider"/><span>{timeLabel(l.finished||l.time,now)}</span></div>
      <h2>{isGroup?'批量整理订阅邮件':l.kind==='otp'?l.subject:actionTitle(l)}</h2>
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
  const exact=clock(l.time)+':'+pad(new Date(l.time).getSeconds())
  const stamp=siblings.length>1 && new Date(l.time).toDateString()===new Date(now).toDateString()?exact:timeLabel(l.time,now)
  return <>
    <button className="card-hit" aria-label={'查看'+l.from+'验证码邮件'} onClick={()=>openLetter(l)}/>
    <Avatar l={l} size={42}/>
    <div className="card-content">
      <h2>{l.from} <span>验证码</span></h2>
      <div className="meta">{latest&&<span className="newest">最新</span>}<time dateTime={new Date(l.time).toISOString()}>{stamp}</time>
        {remaining!==null&&<><span className="meta-divider"/><span>{remaining>0?'剩余 '+remaining+' 分钟':'已过期'}</span></>}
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
  const done=phase==='done'
  const details=()=>openLetter(l)
  const kind=l.kind
  return <article className={clsx('action-card',done?'done':kind,editing&&'editing',focused&&'focused')} data-action={task.id}>
    {done?<DoneCard task={task}/>:kind==='otp'?<OtpCard task={task}/>:kind==='newsletter'?<SubscriptionCard task={task}/>:<>
      {!editing && <button className="card-hit" onClick={details} aria-label={l.from+' · 查看原文'}/>}
      <Avatar l={l} size={42}/>
      <div className="card-content">
        <Meta task={task}/>
        <h2>{actionTitle(l)}</h2>
        {l.extra&&<p className="card-extra">{l.extra}</p>}
        <div className={clsx('edit-space',editing&&'is-open')}>
          <div>{editing &&<InlineReply key={l.id} l={l}/>}</div>
        </div>
        {!editing&&<div className="card-footer">
          <ActionButtons l={l} location={focused?'focus':'feed'}/>
          <button className="read-original" aria-label="查看原文" onClick={details} data-kubai-trigger=""><span>查看原文</span><ChevronRight size={14} strokeWidth={1.85} trigger="parent"/><Eye className="orig-eye" size={17}/></button>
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
