import type {ReactNode} from 'react'
import {tr} from '../i18n.ts'
import {useInbox} from '../store.ts'
import {useView,view,type Tab} from '../view.ts'
import {go,open,showTab} from '../nav.ts'
import {isWait,tasksOn,type Column,type Task} from '../board.ts'
import {columnsOf,doneToday,talkFor} from '../lists.ts'
import {useStage} from '../stage.ts'
import {Icon} from '../design/icons.tsx'
import {Badge,Bone,Btn,Count,Seg,Spin} from '../ui/parts.tsx'
import {Face,whoOf} from '../ui/Face.tsx'
import {IdleOctopus} from '../brand/Octopus.tsx'
import {Card} from '../cards/Card.tsx'
import {lineMenu} from '../menus.ts'
import {dayAndWeek} from '../when.ts'
import {capped} from '../shell/Side.tsx'
import {SideButton} from '../shell/phone.tsx'
import {Banner} from '../shell/Banner.tsx'
import {Guard} from '../ui/Guard.tsx'
import {useReading} from '../reading.ts'
import {lateFirst} from '../banner.ts'
import {Row} from './Row.tsx'
import {spacedEnd} from '../cards/words.ts'
import type {Letter} from '../model.ts'

// Cards to deal with, sorted by when they are due. Waiting things have their own tab, and
// what was finished today stays one click away.
const crowd=12
export function Today(){
  const {tab,now}=useView(),box=useInbox(),air=useStage(s=>s.air)
  const tasks=tasksOn(box.letters,now),todo=tasks.filter(t=>!isWait(t)),wait=tasks.length-todo.length,over=doneToday(box,now)
  const reading=useReading()
  return <main className="tk-view" aria-label={tr('Today')}>
    <header className="tk-head"><SideButton/><h1>{tr('Today')}</h1><p>{reading.first?tr('{0} received, {1} read',reading.total,reading.done):dayAndWeek(now)}</p>
      {reading.first&&<div className="tk-prog" role="progressbar" aria-label={tr('How many are read')}><i style={{width:Math.round(reading.done/Math.max(1,reading.total)*100)+'%'}}/></div>}
      <div className="tk-end"><Seg<Tab> label={tr('What to show')} value={tab} onPick={showTab} at={{over:'over'}} options={[
        {key:'do',label:tr('To do'),count:capped(todo.length,99)},{key:'wait',label:tr('On hold'),count:wait},{key:'over',label:tr('Finished'),count:Math.max(0,over.length-air)}]}/></div></header>
    <Banner/>
    <Guard name="page">{tab==='over'?<Over ids={over.map(l=>l.id)}/>:reading.waiting?<Bones/>:<Board tasks={tasks} wait={tab==='wait'} reading={tab==='do'?reading.letters:[]}/>}</Guard>
  </main>
}
function Board({tasks,wait,reading}:{tasks:Task[],wait:boolean,reading:Letter[]}){
  const first=useView(s=>!wait&&lateFirst(s.notes)),late=(t:Task)=>Number(t.doubt?.why==='late'||t.tint==='is-bad')
  const columns=columnsOf(first?[...tasks].filter(t=>!isWait(t)).sort((a,b)=>late(b)-late(a)):tasks.filter(t=>isWait(t)===wait),wait)
  if(!reading.length&&!columns.some(c=>c.tasks.length))return <Idle title={wait?tr('Nothing on hold'):tr('Nothing left today')} text={wait?tr('Things on their way, refunds and answers you wait for go here.'):tr('When something new comes in, the octopus will call you.')}/>
  return <div className="tk-scroll" data-scroll="" onScroll={e=>e.currentTarget.classList.toggle('is-down',e.currentTarget.scrollTop>4)}>
    <div className="tk-board" data-pane="">{columns.map(c=><Column key={c.key} id={c.key} name={c.name} tasks={c.tasks} wait={wait} reading={c.key==='today'?reading:[]}/>)}</div></div>
}
function Column({id,name,tasks,wait,reading}:{id:Column,name:string,tasks:Task[],wait:boolean,reading:Letter[]}){
  const all=useView(s=>s.crowded)
  // A full column shows two cards. The rest are lines until they are asked for.
  const lines=tasks.length>crowd&&!all,cards=lines?tasks.slice(0,2):tasks
  return <section className="tk-col" aria-label={name}><header><span>{name}</span><Count n={tasks.length}/></header>
    <Guard name="column"><div className="tk-pair-cols tk-stack" style={{gap:12}}>
      {reading.map(l=><Ghost key={l.id} letter={l}/>)}
      {cards.map(t=><Spot key={t.id} task={t}/>)}
      {lines&&<Rest tasks={tasks.slice(2)}/>}
    </div></Guard>
    {!tasks.length&&!reading.length&&<p className="tk-none"><Icon name="Check"/>{wait?id==='person'?tr('Nobody to wait for'):tr('Nothing to wait for'):tr('{0}: all finished',name)}</p>}
  </section>
}
export function Spot({task,docked,flat}:{task:Task,docked?:boolean,flat?:boolean}){
  return <div className="tk-spot" data-f={'card-'+task.id} data-fly="" data-k={task.kind} data-id={task.id} onContextMenu={e=>{if(!(e.target as Element).closest('input, textarea'))lineMenu(e,task.id,true)}}>
    <Guard name="card" task={task}><Card task={task} docked={docked} flat={flat}/></Guard></div>
}
/** The assistant is reading. The card takes this place when it is ready. */
function Ghost({letter}:{letter:Letter}){
  const box=useInbox(),who=whoOf(letter,talkFor(box,letter))
  return <section className="tk-card is-ghost" aria-busy="true"><header className="tk-top"><span className="tk-who"><Face who={who} size={36}/></span>
    <i className="tk-bone" style={{gridArea:'t',alignSelf:'center',width:'56%'}}/><i className="tk-bone" style={{gridArea:'f',alignSelf:'center',width:'28%',height:10}}/></header>
    <i className="tk-bone" style={{height:96,marginTop:16,borderRadius:12}}/><p className="tk-away"><Spin/><span>{tr('Reading the email from{0}',spacedEnd(who.name))}</span></p></section>
}
function Rest({tasks}:{tasks:Task[]}){
  const box=useInbox()
  return <section className="tk-card tk-rest" aria-label={tr('The rest, one line each')}>{tasks.slice(0,5).map(t=><button key={t.id} type="button" onClick={()=>open(t.id,'do')}>
    <span className="tk-who"><Face who={whoOf(t.letter,talkFor(box,t.letter))} size={28}/><Badge kind={t.kind} cast={t.cast}/></span><span>{t.title}</span><time>{t.when}</time></button>)}
    {tasks.length>5&&<button className="is-all" type="button" onClick={()=>view({crowded:true})}><span>{tr('{0} more',tasks.length-5)}</span><Icon name="ChevronDown" size={14}/></button>}</section>
}
function Over({ids}:{ids:string[]}){
  if(!ids.length)return <Idle title={tr('Nothing done yet today')} text={tr('What you finish flies here. After today, look in Done.')}/>
  return <div className="tk-scroll" data-scroll=""><div className="tk-wide" data-pane=""><div className="tk-group">{tr('Today')}<Count n={ids.length}/></div>{ids.map(id=><Row key={id} id={id} done/>)}
    <div className="tk-older"><Btn tone="quiet" onClick={()=>go('done')}>{tr('See what you finished before')}</Btn></div></div></div>
}
export function Idle({title,text,children}:{title:string,text:string,children?:ReactNode}){
  return <div className="tk-empty" style={{flex:1,paddingBottom:64}} data-pane=""><IdleOctopus size={200}/><div><b>{title}</b><p>{text}</p></div>{children}</div>
}
const shapes=[[['46%',50],['60%',132]],[['52%',56],['38%',110],['44%',48]],[['40%',150],['56%',40]]] as const
export function Bones(){
  return <div className="tk-scroll"><div className="tk-board" aria-busy="true">{shapes.map((column,i)=><section className="tk-col" key={i}><header><Bone w={48}/></header>{column.map(([w,h],k)=>
    <div key={k} className="tk-card" style={{gap:16}}><div className="tk-line" style={{gap:13}}><Bone w={36} h={36}/><span style={{display:'flex',flex:1,flexDirection:'column',gap:9}}><Bone w={w}/><Bone w="26%" h={10}/></span></div>
      <Bone h={h} style={{borderRadius:12}}/><div className="tk-line"><Bone w={64} h={32} style={{borderRadius:10}}/><Bone w={64} h={32} style={{borderRadius:10}}/></div></div>)}</section>)}</div></div>
}
