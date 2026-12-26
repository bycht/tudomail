import { tr, qty } from './i18n.ts'
import { useEffect, useState } from 'react'
import { useMail } from './sync.ts'
import { Tabs } from '@base-ui/react/tabs'
import { ActionList, TaskCard } from './actions.tsx'
import { useProfileName, useView, useInbox, useAI, useFeedLetters, view, useData, show, go, pref, useDemo, dismiss } from './store.ts'
import { headingDate, greeting, isNight, tasksFor, phases, sorts, isBriefing, pendingActions } from './model.ts'
import type { Phase, Sort } from './model.ts'
import { Button, Empty, IconButton, Options, Sheet, Tip } from './ui.tsx'
import { DayIcon, MoonIcon, Later, DoneMail, OpenMail, Focus, Sliders, ChevronLeft, ChevronRight, Calendar, ArrowRight, PartyIcon, Keyboard, ImportIcon, CloudSun, SunIcon } from './icons.ts'
import { useSwipe } from './swipe.ts'
import { MobileTop } from './sidebar.tsx'
import { sampleLetters } from './live/examples.ts'
import {nativeLetters} from './nativeExamples.ts'
import {newBriefing} from './brief.ts'

function ActionSummary({actions,messages}:{actions:number,messages:number}) {
  const lang=useData(s=>s.lang)
  if(lang==='zh-CN')return <><strong>{messages}</strong> 封邮件中有 <b>{actions}</b> 项待办</>
  if(lang==='ja')return <><strong>{messages}</strong> 件のメールに <b>{actions}</b> 件のタスク</>
  return <><b>{actions}</b> {actions===1?'action':'actions'} from <strong>{messages}</strong> {messages===1?'message':'messages'}</>
}

export function Today({dark}:{dark:boolean}){
  const inbox=useInbox()
  const letters=useFeedLetters()
  const {now,phase}=useView()
  const {sort,lang}=useData()
  const name=useProfileName()
  const demo=useDemo()
  const builtIn=demo&&inbox.letters.some(l=>l.id.startsWith('native-'))
  const custom=demo&&inbox.letters.some(l=>l.id==='view-print')
  const connected=useMail(s=>s.accounts.length>0)
  const incoming=tasksFor(letters,now,'pending',sort)
  const pending=incoming.filter(t=>!isBriefing(t))
  const briefing=newBriefing(incoming.find(isBriefing),letters)
  const later=tasksFor(letters,now,'later',sort)
  const done=tasksFor(letters,now,'done',sort)
  const tabs={pending,later,done}
  const tasks=tabs[phase]
  const preparing=useAI(s=>s.progress.size>0)&&!demo
  const count=inbox.letters.filter(l=>l.folder==='inbox').length+pending.filter(t=>t.item.folder==='sent').length
  const hour=new Date(now).getHours()
  const night=isNight(now)
  const ThemeIcon=dark||night?MoonIcon:hour>15?SunIcon:DayIcon
  const themeAction=dark?tr('Switch to light mode'):tr('Switch to dark mode')
  const order=(Object.keys(sorts) as Sort[]).map(key=>({name:tr(sorts[key]),checked:sort===key,run:()=>pref({sort:key})}))
  return <div className="today-view">
    <div className="masthead">
      <MobileTop/>
      <div className="core welcome">
        <div className="date-line"><Calendar size={16} color="currentColor" strokeWidth={1.75} trigger="none"/><span>{headingDate(now)}</span></div>
        <h1>{greeting(now)}{name&&<>{lang==='en'?', ':lang==='ja'?'、':'，'}<span className="greeting-name">{name}{lang==='ja'?'さん':''}</span></>}<Tip text={themeAction} side="right"><button type="button" data-kubai-trigger="" className="weather-button" aria-label={themeAction} onClick={()=>pref({theme:dark?'light':'dark'})}><ThemeIcon size={32} trigger="parent" color={dark?'#a9c8ff':night?'#f9ac2a':'#ffb126'} key={String(night)+dark} className="weather"/></button></Tip></h1>
        <p>{builtIn&&<span className="example-caption">{tr('Offline examples · No AI request')}</span>}{count ? <>{pending.length ? <ActionSummary actions={pending.length} messages={count}/>:preparing?tr('Checking your inbox…'):tr('You’re all caught up.')}</>:connected?tr('New messages will appear here.'):tr('Import your first message to get started.')}</p>
      </div>
    </div>
    <div className="core feed">
      <div className="tab-line">
        <Tabs.Root value={phase} onValueChange={p=>{view({phase:p as Phase,editing:undefined})}}>
          <Tabs.List aria-label={tr('Action status')} className="tabs">
            {(Object.keys(phases) as Phase[]).map(key=><Tabs.Tab key={key} value={key} className="tab" aria-label={tr(phases[key])+' '+tabs[key].length}>
              <span>{tr(phases[key])}</span><em aria-hidden="true">{tabs[key].length}</em>
            </Tabs.Tab>)}
            <Tabs.Indicator className="tab-ink"/>
          </Tabs.List>
        </Tabs.Root>
        <div className="tab-actions">
          {phase==='pending'&&tasks.length>0&&<Tip text={tr('One action at a time · F')}><button type="button" className="focus-btn" data-kubai-trigger="" aria-label={tr('Focus mode')} onClick={()=>{view({editing:undefined});show({type:'focus',id:tasks[0].id})}}>
            <Focus size={17} strokeWidth={1.8} trigger="parent"/><span>{tr('Focus mode')}</span>
          </button></Tip>}
          <Options label={tr('Sort actions')} items={order} trigger={<button type="button" data-kubai-trigger="" title={tr(sorts[sort])} className={'icon-btn sort-btn '+(sort!=='smart'?'active':'')}><Sliders size={18} trigger="parent" strokeWidth={1.8}/></button>}/>
        </div>
      </div>
      <div className="feed-body" key={phase}>
        <ActionList tasks={tasks}/>
        {phase==='pending'&&briefing&&<div className="daily-brief"><TaskCard task={briefing}/></div>}
        {!tasks.length&&!(phase==='pending'&&briefing)&&(phase==='pending'?
          preparing?<div className="preparing-cards" aria-hidden="true"><i/><i/><i/></div>:
          !count && !demo && !connected?<Empty icon={<ImportIcon size={62} color="#518cfc"/>} title={tr('Start with one message')} text={tr('Drop in an .eml file or paste a message to see your next action.')}><Button tone="main" onClick={()=>show({type:'import'})}>{tr('Import mail')}</Button></Empty>:
          <Empty icon={<DoneMail size={65} color="#4593f5"/>} title={count?tr('You’re all caught up'):tr('Your inbox is empty')} text={later.length?tr('You’ve snoozed {0}.',qty(later.length,'action')):tr('New actions will appear here.')}>
            <Button onClick={()=>go('all')}>{tr('Open inbox')}<ArrowRight size={16} trigger="parent"/></Button>
          </Empty>:
          phase==='later'?<Empty icon={<Later size={58} color="#f7ac32"/>} title={tr('Nothing snoozed')} text={tr('Use the clock on a card to bring it back later.')}/>:
          <Empty icon={<OpenMail size={62} color="#538ff4"/>} title={tr('No completed actions yet')} text={tr('When you finish an action, you’ll find the result here.')}/>)}
      </div>
      <footer className="feed-foot">
        <button onClick={()=>go('all')}>{tr('Open inbox')}<ArrowRight size={14} trigger="parent"/></button>
        {demo&&lang==='zh-CN'&&(!builtIn||!custom)&&<button onClick={()=>{
          const seen=new Set(inbox.letters.map(l=>l.id))
          const examples=builtIn?sampleLetters():nativeLetters()
          pref({demo:{...inbox,letters:[...examples.filter(l=>!seen.has(l.id)),...useData.getState().demo.letters]}})
          go('today')
        }}>{tr(builtIn?'Try custom tools':'Try interactive examples')}<ArrowRight size={14}/></button>}
        <button onClick={()=>show({type:'help'})}><Keyboard size={16} trigger="parent"/>{tr('Shortcuts')}</button>
      </footer>
    </div>
  </div>
}
export function FocusView({start,order}:{start:string,order?:string[]}) {
  const letters=useFeedLetters()
  const now=useView(s=>s.now)
  const sort=useData(s=>s.sort)
  const items=pendingActions(letters,now,sort)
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
  return <Sheet kind="focus-sheet" title={tr('Focus mode')} headingIcon={<CloudSun size={23} color="#408af2"/>} onClose={dismiss}>
    {task?<><div className="focus-body" data-direction={direction} key={task.id} {...swipe}><TaskCard task={task} focused/></div>
      <div className="focus-footer">
        <IconButton label={tr('Previous action')} disabled={items.length<=1} onClick={()=>next(-1)}><ChevronLeft size={18}/></IconButton>
        <div>{items.length>8?<small>{selected+1} / {items.length}</small>:items.map((t,i)=><button key={t.id} aria-label={tr('Action {0}',i+1)} aria-pressed={i===selected} onClick={()=>next(i-selected)} />)}</div>
        <IconButton label={tr('Next action')} disabled={items.length<=1} onClick={()=>next(1)}><ChevronRight size={18}/></IconButton>
        <span>{tr('{0} left',items.length)}</span>
      </div></>:<Empty icon={<PartyIcon size={60} color="#ffb129"/>} title={tr('All done')} text={tr('You cleared {0}.',qty(initial,'action'))}><Button tone="main" onClick={dismiss}>{tr('Back to Today')}</Button></Empty>}
  </Sheet>
}
