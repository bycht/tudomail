import {useLayoutEffect,useRef,type PointerEvent as Press} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {Badge,Btn,Count,Ib,useGlide} from '../ui/parts.tsx'
import {Face,whoOf} from '../ui/Face.tsx'
import {Broken,Guard} from '../ui/Guard.tsx'
import {beat,grow,play} from '../design/motion.ts'
import {useInbox} from '../store.ts'
import {look,useView,view,type Origin} from '../view.ts'
import {momentOf} from '../cards/spec.ts'
import {dayWord,rowTime} from '../when.ts'
import {shownSubject} from '../translation.ts'
import {useStage} from '../stage.ts'
import {go,home,open} from '../nav.ts'
import {putBack,tick,canTick} from '../done.ts'
import {lineMenu} from '../menus.ts'
import {byId,deckOf,isAuto,isDone,isPaper,isTalk,isTopicId,talkById,talkFor} from '../lists.ts'
import {tasksOn,type Task} from '../board.ts'
import {Under,useLine} from '../views/Row.tsx'
import {placeLooks} from '../shell/Side.tsx'
import {LetterPage} from './Letter.tsx'
import {TalkPage} from './Talk.tsx'
import {DeskContent,useAside} from './Aside.tsx'

// Reading: the list on the left, the letter in the middle. The card sits on the right, or at
// the bottom when the window is narrow.
export const originName=(from:Origin)=>isTopicId(from)?from.slice(6):from==='do'?tr('Today'):from==='wait'?tr('On hold'):from==='over'?tr('Finished'):tr(placeLooks[from as keyof typeof placeLooks].name)
export function Reader(){
  const s=useView(),box=useInbox(),width=useStage(x=>x.width),aside=useAside()
  const id=s.open!,groups=deckOf({box,now:s.now,view:s}),name=originName(s.from)
  const tasks=s.from==='do'||s.from==='wait'?new Map(tasksOn(box.letters,s.now).map(t=>[t.id,t])):undefined
  const glide=useGlide<HTMLDivElement>(s.open,s.back)
  const pages=[id,...(s.old&&s.old!==id?[s.old]:[])]
  return <main className="tk-view is-read" aria-label={tr('The open email')}><div className="tk-read">
    {width!=='phone'&&width!=='narrow'&&<section className="tk-list-col" aria-label={name}>
      <header><Ib icon="ArrowLeft" label={tr('Back to {0}',name)} tip={tr('Back')} hot="Esc" onClick={home}/><h2>{name}</h2></header>
      <div className="tk-scroll" data-list=""><Guard name="column"><div className="tk-rows" data-glide="" ref={glide}>{groups.map(g=><Lines key={g.key} name={g.name} ids={g.ids} tasks={tasks}/>)}</div></Guard></div>
    </section>}
    <section className="tk-letter" aria-label={tr('Email')}>
      <div className="tk-turner">{pages.map(x=><Page key={x} id={x} old={x!==id}/>)}</div>
      {aside&&width!=='wide'&&<DockCard key={id}/>}
    </section></div></main>
}
function Page({id,old}:{id:string,old:boolean}){
  const box=useInbox(),talk=isTalk(id)?talkById(box,id):undefined,l=byId(box).get(id),last=useRef<Letter>(undefined)
  if(l)last.current=l
  return <Guard name="letter">{talk?<TalkPage talk={talk} old={old}/>:l?<LetterPage l={l} old={old}/>:<Gone old={old} was={last.current}/>}</Guard>
}
/** Deleted somewhere else while it was open. */
function Gone({old,was}:{old:boolean,was?:Letter}){
  const box=useInbox(),who=was&&whoOf(was,talkFor(box,was)),now=useView(s=>s.now)
  return <article className={clsx('tk-page',old&&'is-old')}><header className="tk-letter-head"><h1>{was?shownSubject(was)||tr('(no subject)'):tr('This one is gone')}</h1></header>
    <div className="tk-scroll"><div className="tk-letter-in">{was&&who&&<div className="tk-from"><Face who={who} size={40}/><p><b>{who.name}</b><span>{was.address}</span></p><time>{rowTime(was.time,now)}</time></div>}<Broken where="is-letter" icon="Trash" title={tr('This one is gone')} text={tr('It was deleted somewhere else, maybe on your phone.')}>
      <Btn onClick={home}>{tr('Take it off the list')}</Btn><Btn tone="quiet" onClick={()=>go('trash')}>{tr('Look in the trash')}</Btn></Broken></div></div></article>
}
function Lines({name,ids,tasks}:{name:string,ids:string[],tasks?:Map<string,Task>}){
  return <>{name&&<div className="tk-group" data-f={'side-g-'+name}>{name}<Count n={ids.length}/></div>}{ids.map(id=><SideRow key={id} id={id} task={tasks?.get(id)}/>)}</>
}
function SideRow({id,task}:{id:string,task?:Task}){
  const {open:current,back,from}=useView(),box=useInbox(),l=byId(box).get(id),over=from==='done'||from==='over'
  const line=useLine(id,over)
  if(!line)return null
  const cur=id===current||id===back,ok=['do','wait','inbox','papers'].includes(from)||isTopicId(from)
  const kind=task?.kind??line.kind,top=over?line.title:task?task.title:line.from,paper=l&&isPaper(l)&&!task
  const under=over||task?line.from:paper?headline(l):line.title,at=task?task.kind==='renew'?dayOf(task):task.when:line.at
  const fresh=!task&&!over&&line.fresh
  return <div className={clsx('tk-row',task||over?'is-task':fresh&&'is-new')} aria-current={cur||undefined} data-row={id} data-f={'side-'+id} onContextMenu={e=>lineMenu(e,id)}>
    <button className="tk-hitbox" type="button" aria-label={tr('Open: {0}',line.title)} onClick={()=>open(id)}/>
    <span className="tk-who" data-f={'who-'+id} data-fit=""><Face who={line.who} size={40}/>{kind&&<Badge kind={kind} cast={task?.cast??line.cast}/>}</span>
    <span className="tk-row-t"><span className="tk-row-a"><b>{top}</b>{fresh&&line.news===undefined&&<i className="tk-dot" role="img" aria-label={tr('New')}/>}<time className={task?.soon?'tk-soon':undefined}>{at}</time></span><Under news={line.news}>{under}{line.how&&<span className="tk-how">{tr(', {0}',line.how.text)}</span>}</Under></span>
    {ok&&(l?canTick(l):true)&&<Ib icon="Check" className="is-tick tk-row-ok" label={tr('Finished')} hot="E" onClick={()=>tick(id)}/>}
    {over&&l&&isDone(l)&&!isAuto(l)&&<Ib icon="InboxArrowDown" className="is-back tk-row-ok" label={tr('Put back')} hot="E" onClick={()=>putBack(id)}/>}
  </div>
}
/** The badge already says what the day is for. */
const dayOf=(task:Task)=>{const t=momentOf(task.spec.due);return t===undefined?task.when:dayWord(t,look().now)}
export const headline=(l:Letter)=>l.highlight||l.plan?.title||l.summary||l.subject
/** The card under the letter. It can be pulled up and pushed down. */
function DockCard(){
  const {dock}=useView(),ref=useRef<HTMLDivElement>(null),was=useRef<number>(undefined),off=useRef(0)
  useLayoutEffect(()=>{
    const el=ref.current
    if(was.current===undefined||!el)return
    grow(el,was.current)
    if(off.current)play(el,[{transform:`translateY(${off.current}px)`},{transform:'none'}],beat.pop)
    was.current=undefined
  },[dock])
  const flip=(to:boolean,dy=0)=>{
    const el=ref.current!
    was.current=el.offsetHeight
    off.current=to===dock?Math.max(-24,dy):0
    if(to===dock){if(off.current)play(el,[{transform:`translateY(${off.current}px)`},{transform:'none'}],beat.pop);was.current=undefined}
    else view({dock:to})
  }
  const grab=(e:Press<HTMLButtonElement>)=>{
    const el=ref.current!,y0=e.clientY
    let dy=0
    const move=(q:PointerEvent)=>{dy=q.clientY-y0;el.style.transform=`translateY(${Math.max(-24,dy)}px)`}
    const end=()=>{
      removeEventListener('pointermove',move)
      for(const type of ['pointerup','pointercancel'] as const)removeEventListener(type,end)
      el.style.transform=''
      flip(Math.abs(dy)<6?!dock:dy<-20?true:dy>40?false:dock,dy)
    }
    addEventListener('pointermove',move)
    for(const type of ['pointerup','pointercancel'] as const)addEventListener(type,end)
  }
  return <div className={clsx('tk-dock-card',!dock&&'is-low')} ref={ref}>
    <button className="tk-pull" type="button" aria-label={dock?tr('Push the card down'):tr('Pull the card up')} aria-expanded={dock} onPointerDown={grab} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();flip(!dock)}}}/>
    <DeskContent docked/></div>
}
