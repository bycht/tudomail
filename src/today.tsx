import { useEffect, useState } from 'react'
import { Tabs } from '@base-ui/react/tabs'
import { ActionList, TaskCard } from './actions.tsx'
import { useView, useInbox, useAI, useFeedLetters, view, useData, show, go, pref, useDemo, dismiss } from './store.ts'
import { dateLabel, week, greeting, isNight, tasksFor, phases, sorts } from './model.ts'
import type { Phase, Sort } from './model.ts'
import { Button, Empty, IconButton, Options, Sheet, Tip } from './ui.tsx'
import { DayIcon, MoonIcon, Later, DoneMail, OpenMail, Focus, Sliders, ChevronLeft, ChevronRight, Calendar, ArrowRight, PartyIcon, Keyboard, ImportIcon, CloudSun, SunIcon } from './icons.ts'
import { useSwipe } from './swipe.ts'
import { MobileTop } from './sidebar.tsx'

export function Today({dark}:{dark:boolean}){
  const inbox=useInbox()
  const letters=useFeedLetters()
  const {now,phase}=useView()
  const {name,sort}=useData()
  const demo=useDemo()
  const pending=tasksFor(letters,now,'pending',sort)
  const later=tasksFor(letters,now,'later',sort)
  const done=tasksFor(letters,now,'done',sort)
  const tabs={pending,later,done}
  const tasks=tabs[phase]
  const preparing=useAI(s=>s.progress.size>0)&&!demo
  const count=inbox.letters.filter(l=>l.folder==='inbox').length
  const hour=new Date(now).getHours()
  const night=isNight(now)
  const ThemeIcon=dark||night?MoonIcon:hour>15?SunIcon:DayIcon
  const themeAction=dark?'Switch to light mode':'Switch to dark mode'
  const order=(Object.keys(sorts) as Sort[]).map(key=>({name:sorts[key],checked:sort===key,run:()=>pref({sort:key})}))
  return <div className="today-view">
    <div className="masthead">
      <MobileTop/>
      <div className="core welcome">
        <div className="date-line"><Calendar size={16} color="currentColor" strokeWidth={1.75} trigger="none"/><span>{week(now)}, {dateLabel(now)}</span></div>
        <h1>{greeting(now)}, <span className="greeting-name">{name}</span><Tip text={themeAction} side="right"><button type="button" data-kubai-trigger="" className="weather-button" aria-label={themeAction} onClick={()=>pref({theme:dark?'light':'dark'})}><ThemeIcon size={32} trigger="parent" color={dark?'#a9c8ff':night?'#f9ac2a':'#ffb126'} key={String(night)+dark} className="weather"/></button></Tip></h1>
        <p>{count ? <>{pending.length ? <><b>{pending.length}</b> {pending.length===1?'action':'actions'} from <strong>{count}</strong> {count===1?'message':'messages'}</>:preparing?'Checking your inbox…':'You’re all caught up.'}</>:'Import your first message to get started.'}</p>
      </div>
    </div>
    <div className="core feed">
      <div className="tab-line">
        <Tabs.Root value={phase} onValueChange={p=>{view({phase:p as Phase,editing:undefined})}}>
          <Tabs.List aria-label="Action status" className="tabs">
            {(Object.keys(phases) as Phase[]).map(key=><Tabs.Tab key={key} value={key} className="tab" aria-label={phases[key]+' '+tabs[key].length}>
              <span>{phases[key]}</span><em aria-hidden="true">{tabs[key].length}</em>
            </Tabs.Tab>)}
            <Tabs.Indicator className="tab-ink"/>
          </Tabs.List>
        </Tabs.Root>
        <div className="tab-actions">
          {phase==='pending'&&tasks.length>0&&<Tip text="One action at a time · F"><button type="button" className="focus-btn" data-kubai-trigger="" aria-label="Focus mode" onClick={()=>{view({editing:undefined});show({type:'focus',id:tasks[0].id})}}>
            <Focus size={17} strokeWidth={1.8} trigger="parent"/><span>Focus mode</span>
          </button></Tip>}
          <Options label="Sort actions" items={order} trigger={<button type="button" data-kubai-trigger="" title={sorts[sort]} className={'icon-btn sort-btn '+(sort!=='smart'?'active':'')}><Sliders size={18} trigger="parent" strokeWidth={1.8}/></button>}/>
        </div>
      </div>
      <div className="feed-body" key={phase}>
        <ActionList tasks={tasks}/>
        {!tasks.length&&(phase==='pending'?
          preparing?<div className="preparing-cards" aria-hidden="true"><i/><i/><i/></div>:
          !count && !demo?<Empty icon={<ImportIcon size={62} color="#518cfc"/>} title="Start with one message" text="Drop in an .eml file or paste a message to see your next action."><Button tone="main" onClick={()=>show({type:'import'})}>Import mail</Button></Empty>:
          <Empty icon={<DoneMail size={65} color="#4593f5"/>} title={count?'You’re all caught up':'Your inbox is empty'} text={later.length?`You’ve snoozed ${later.length} ${later.length===1?'action':'actions'}.`:'New actions will appear here.'}>
            <Button onClick={()=>go('all')}>Open inbox<ArrowRight size={16} trigger="parent"/></Button>
          </Empty>:
          phase==='later'?<Empty icon={<Later size={58} color="#f7ac32"/>} title="Nothing snoozed" text="Use the clock on a card to bring it back later."/>:
          <Empty icon={<OpenMail size={62} color="#538ff4"/>} title="No completed actions yet" text="When you finish an action, you’ll find the result here."/>)}
      </div>
      <footer className="feed-foot">
        <button onClick={()=>go('all')}>Open inbox<ArrowRight size={14} trigger="parent"/></button>
        <button onClick={()=>show({type:'help'})}><Keyboard size={16} trigger="parent"/>Shortcuts</button>
      </footer>
    </div>
  </div>
}
export function FocusView({start,order}:{start:string,order?:string[]}) {
  const letters=useFeedLetters()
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
  return <Sheet kind="focus-sheet" title="Focus mode" headingIcon={<CloudSun size={23} color="#408af2"/>} onClose={dismiss}>
    {task?<><div className="focus-body" data-direction={direction} key={task.id} {...swipe}><TaskCard task={task} focused/></div>
      <div className="focus-footer">
        <IconButton label="Previous action" disabled={items.length<=1} onClick={()=>next(-1)}><ChevronLeft size={18}/></IconButton>
        <div>{items.length>8?<small>{selected+1} / {items.length}</small>:items.map((t,i)=><button key={t.id} aria-label={'Action '+(i+1)} aria-pressed={i===selected} onClick={()=>next(i-selected)} />)}</div>
        <IconButton label="Next action" disabled={items.length<=1} onClick={()=>next(1)}><ChevronRight size={18}/></IconButton>
        <span>{items.length} left</span>
      </div></>:<Empty icon={<PartyIcon size={60} color="#ffb129"/>} title="All done" text={`You cleared ${initial} ${initial===1?'action':'actions'}.`}><Button tone="main" onClick={dismiss}>Back to Today</Button></Empty>}
  </Sheet>
}
