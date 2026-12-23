import { useEffect, useState } from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { ActionList, TaskCard } from './actions.tsx'
import { useView, useInbox, view, useData, show, go, pref, useDemo, dismiss } from './store.ts'
import { dateLabel, week, greeting, tasksFor, phases, sorts } from './model.ts'
import type { Phase, Sort } from './model.ts'
import { Button, Empty, IconButton, Options, Sheet, Tip } from './ui.tsx'
import { DayIcon, MoonIcon, Later, DoneMail, OpenMail, Focus, Sliders, ChevronLeft, ChevronRight, Calendar, ArrowRight, PartyIcon, Keyboard, ImportIcon, CloudSun, SunIcon } from './icons.ts'
import { useSwipe } from './swipe.ts'
import { MobileTop } from './sidebar.tsx'

export function Today({dark}:{dark:boolean}){
  const {letters}=useInbox()
  const {now,phase}=useView()
  const {name,sort}=useData()
  const demo=useDemo()
  const pending=tasksFor(letters,now,'pending',sort)
  const later=tasksFor(letters,now,'later',sort)
  const done=tasksFor(letters,now,'done',sort)
  const tabs={pending,later,done}
  const tasks=tabs[phase]
  const count=letters.filter(l=>l.folder==='inbox').length
  const hour=new Date(now).getHours()
  const Illustration=dark||hour>=18||hour<5?MoonIcon:hour>15?SunIcon:DayIcon
  const themeAction=dark?'切换到浅色':'切换到深色'
  const order=(Object.keys(sorts) as Sort[]).map(key=>({name:sorts[key],checked:sort===key,run:()=>pref({sort:key})}))
  return <div className="today-view">
    <div className="masthead">
      <div className="landscape" aria-hidden="true"/>
      <MobileTop/>
      <div className="core welcome">
        <div className="date-line"><Calendar size={16} color="currentColor" strokeWidth={1.75} trigger="none"/><span>{dateLabel(now)}</span><span>{week(now)}</span></div>
        <h1>{greeting(now)}，{name}<Tip text={themeAction} side="right"><button type="button" data-kubai-trigger="" className="weather-button" aria-label={themeAction} onClick={()=>pref({theme:dark?'light':'dark'})}><Illustration size={32} trigger="parent" color={dark?'#99bafa':'#ffb126'} key={String(dark)} className="weather"/></button></Tip></h1>
        <p>{count ? <>已整理 <strong>{count}</strong> 封邮件，{pending.length ? <>有 <b>{pending.length}</b> 件事等你处理</>:'没有待处理的事了'}</>:'从导入第一封邮件开始'}</p>
      </div>
    </div>
    <div className="core feed">
      <div className="tab-line">
        <Tabs.Root value={phase} onValueChange={p=>{view({phase:p as Phase,editing:undefined})}}>
          <Tabs.List aria-label="行动状态" className="tabs">
            {(Object.keys(phases) as Phase[]).map(key=><Tabs.Tab key={key} value={key} className="tab" aria-label={(key==='later'?'稍后':phases[key])+' '+tabs[key].length+' 项'}>
              <span>{key==='later'?'稍后':phases[key]}</span><em aria-hidden="true">{tabs[key].length}</em>
            </Tabs.Tab>)}
            <Tabs.Indicator className="tab-ink"/>
          </Tabs.List>
        </Tabs.Root>
        <div className="tab-actions">
          {phase==='pending'&&tasks.length>0&&<Tip text="一次处理一件事 · F"><button type="button" className="focus-btn" data-kubai-trigger="" aria-label="专注模式" onClick={()=>{view({editing:undefined});show({type:'focus',id:tasks[0].id})}}>
            <Focus size={17} strokeWidth={1.8} trigger="parent"/><span>专注模式</span>
          </button></Tip>}
          <Options label="调整排序" items={order} trigger={<button type="button" data-kubai-trigger="" title={sorts[sort]} className={'icon-btn sort-btn '+(sort!=='smart'?'active':'')}><Sliders size={18} trigger="parent" strokeWidth={1.8}/></button>}/>
        </div>
      </div>
      <div className="feed-body" key={phase}>
        <ActionList tasks={tasks}/>
        {!tasks.length&&(phase==='pending'?
          !count && !demo?<Empty icon={<ImportIcon size={62} color="#518cfc"/>} title="让信风整理你的第一封邮件" text="导入 .eml 文件，或粘贴一封邮件试试。"><Button tone="main" onClick={()=>show({type:'import'})}>导入邮件</Button></Empty>:
          <Empty icon={<DoneMail size={65} color="#4593f5"/>} title={count?'处理完了，去吹吹风吧':'收件箱空空的'} text={later.length?`还有 ${later.length} 件事留到了稍后。`:'新的待办会出现在这里。'}>
            <Button onClick={()=>go('all')}>查看收件箱<ArrowRight size={16} trigger="parent"/></Button>
          </Empty>:
          phase==='later'?<Empty icon={<Later size={58} color="#f7ac32"/>} title="没有推迟的事项" text="点卡片右上角的时钟，就可以安排提醒时间。"/>:
          <Empty icon={<OpenMail size={62} color="#538ff4"/>} title="还没有完成的事项" text="处理过的事情和结果会留在这里。"/>)}
      </div>
      <footer className="feed-foot">
        <button onClick={()=>go('all')}>查看收件箱<ArrowRight size={14} trigger="parent"/></button>
        <button onClick={()=>show({type:'help'})}><Keyboard size={16} trigger="parent"/>快捷键</button>
      </footer>
    </div>
  </div>
}
export function FocusView({start,order}:{start:string,order?:string[]}) {
  const {letters}=useInbox()
  const now=useView(s=>s.now)
  const sort=useData(s=>s.sort)
  const items=tasksFor(letters,now,'pending',sort)
  const [sequence]=useState(()=>order || items.map(t=>t.id))
  const initial=sequence.length
  const choices=[...sequence.slice(sequence.indexOf(start)), ...sequence.slice(0,sequence.indexOf(start))]
  const current=choices.find(id=>items.some(t=>t.id===id))
  const selected=Math.max(0,items.findIndex(t=>t.id===current))
  const task=items[selected]
  useEffect(()=>{
    if (task && (!order || task.id!==start) && useView.getState().overlay?.type==='focus')
      view({overlay:{type:'focus',id:task.id,order:sequence}})
  },[task,start,order,sequence])
  const [direction,setDirection]=useState(0)
  const swipe=useSwipe('x',items.length>1,sign=>next(-sign))
  function next(step:number) {
    if (items.length<2 || !step) return
    setDirection(Math.sign(step))
    view({editing:undefined,overlay:{type:'focus',id:items[(selected+step+items.length)%items.length].id,order:sequence}})
  }
  useEffect(()=>{
    const handler=(event: KeyboardEvent)=>{
      if (event.target instanceof HTMLTextAreaElement || document.querySelector('[role=menu]'))return
      if (event.key==='ArrowLeft')next(-1)
      if (event.key==='ArrowRight')next(1)
    }
    window.addEventListener('keydown',handler)
    return ()=>window.removeEventListener('keydown',handler)
  })
  return <Sheet kind="focus-sheet" title="专注模式" headingIcon={<CloudSun size={23} color="#408af2"/>} onClose={dismiss}>
    {task?<><div className="focus-body" data-direction={direction} key={task.id} {...swipe}><TaskCard task={task} focused/></div>
      <div className="focus-footer">
        <IconButton label="上一件" disabled={items.length<=1} onClick={()=>next(-1)}><ChevronLeft size={18}/></IconButton>
        <div>{items.length>8?<small>{selected+1} / {items.length}</small>:items.map((t,i)=><button key={t.id} aria-label={'第 '+(i+1)+' 件'} aria-pressed={i===selected} onClick={()=>next(i-selected)} />)}</div>
        <IconButton label="下一件" disabled={items.length<=1} onClick={()=>next(1)}><ChevronRight size={18}/></IconButton>
        <span>剩余 {items.length} 件</span>
      </div></>:<Empty icon={<PartyIcon size={60} color="#ffb129"/>} title="全部处理完了" text={`这次整理了 ${initial} 件事。`}><Button tone="main" onClick={dismiss}>回到今日行动</Button></Empty>}
  </Sheet>
}
