import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Badge,Bone,Btn,Count,Spin} from '../ui/parts.tsx'
import {Face,useWho,whoOf} from '../ui/Face.tsx'
import {Guard} from '../ui/Guard.tsx'
import {IdleOctopus,Octopus} from '../brand/Octopus.tsx'
import {kindName} from '../cards/kinds.ts'
import {Card} from '../cards/Card.tsx'
import {useAI,useInbox} from '../store.ts'
import {useView,view} from '../view.ts'
import {useStage} from '../stage.ts'
import {byId,counts,isDone,isPaper,isTalk,talkById,talkFor} from '../lists.ts'
import {deskOf,isWait,tasksOn,type Task} from '../board.ts'
import {home,open,go,showTab} from '../nav.ts'
import {putBack,star} from '../done.ts'
import {replyTo} from '../pen.ts'
import {rowTime} from '../when.ts'
import {askQuit,hasQuit,quitMany} from '../quit.ts'
import {sourceKey} from '../model.ts'
import {howOf} from '../views/Row.tsx'
import {Spot} from '../views/Today.tsx'
import {splitQuote} from './Text.tsx'
import {Points} from './Letter.tsx'
import {PersonCard} from './Person.tsx'
import {NoteCard} from './Note.tsx'
import {Make} from '../live/Make.tsx'
import {useRecast} from '../recast.ts'

// What belongs to the open letter: its card, or what became of it, and what comes next.
type Desk={l?:Letter,talk:boolean,task?:Task,past:boolean,fin:boolean,redo:boolean,note:boolean,paper:boolean,tool:boolean,person:boolean}
function useDesk():Desk|undefined{
  const s=useView(),box=useInbox(),progress=useAI(a=>a.progress),making=useRecast(r=>r.id)
  if(!s.open)return
  if(isTalk(s.open))return {talk:true,past:false,fin:false,redo:false,note:false,paper:false,tool:false,person:!!s.person&&!!talkById(box,s.open)}
  const l=byId(box).get(s.open)
  if(!l)return
  const redo=making===l.id||progress.has(l.id)&&l.reviewed===undefined&&!l.history&&!!l.cast&&!l.plan,task=redo?undefined:deskOf(box.letters,l.id,s.now)
  const paper=isPaper(l)&&!task&&l.folder!=='trash'
  // Finished through its card, so the card shows how.
  const past=!task&&!redo&&!s.over&&isDone(l)&&l.finished!==undefined&&!!(l.plan?.spec||l.code||l.added)&&!paper&&!!l.how
  return {l,talk:false,task,past,fin:!!s.over&&!task&&!redo,redo,note:!!l.note||s.note===l.id,paper,tool:!!s.tool||!!l.live,person:false}
}
export function useAside(){
  const d=useDesk(),wide=useStage(s=>s.width==='wide')
  return !!d&&(!!d.task||d.past||d.fin||d.redo||d.note||d.person||d.tool||wide&&d.paper&&!!(d.l?.points?.length||d.l?.past?.issues.length||d.l?.unsubscribe))
}
export function Aside(){
  return <aside className="tk-aside" aria-label={tr('What to do')}><Guard name="letter"><DeskContent/></Guard></aside>
}
export function DeskContent({docked}:{docked?:boolean}){
  const d=useDesk(),s=useView(),box=useInbox()
  if(!d)return null
  if(d.person)return <PersonCard talk={talkById(box,s.open!)!}/>
  const {l,task}=d
  if(!l)return null
  const cards=s.from==='do'||s.from==='wait'
  const flow=cards&&!docked?tasksOn(box.letters,s.now).filter(t=>isWait(t)===(s.from==='wait')):[]
  const order=columnsFlat(flow),at=order.findIndex(t=>t.id===l.id),rest=[...order.slice(at+1),...order.slice(0,Math.max(0,at))]
  return <>
    {d.redo&&<Redo l={l}/>}
    {d.past&&<Past l={l}/>}
    {d.fin&&<Fin/>}
    {d.note&&<NoteCard l={l}/>}
    {task&&(docked?<Card task={task} docked flat/>:<Spot task={task} docked/>)}
    {!docked&&!d.fin&&!d.tool&&rest[0]&&<Next task={rest[0]}/>}
    {!docked&&!d.fin&&!d.tool&&rest.length>1&&<i className="tk-third" aria-hidden="true"/>}
    {!docked&&d.paper&&<Issue l={l}/>}
    {d.tool&&<Make key={l.id} l={l}/>}
    {!docked&&!d.tool&&!d.fin&&!d.redo&&!d.paper&&<button className="tk-entry" type="button" onClick={()=>view({tool:'ask'})}><Octopus/><span>{tr('Make a tool')}</span><Icon name="ChevronRight" size={14}/></button>}
  </>
}
const rank={today:0,week:1,later:2,person:0,parcel:1,money:2}
const columnsFlat=(tasks:Task[])=>[...tasks].sort((a,b)=>rank[a.column]-rank[b.column]||a.order-b.order)
function Next({task}:{task:Task}){
  const who=useWho(task.letter)
  return <button className="tk-next" type="button" data-deck="" onClick={()=>open(task.id)}><span className="tk-who"><Face who={who} size={28}/><Badge kind={task.kind} cast={task.cast}/></span>
    <span className="tk-sub">{tr('Next')}</span><b>{task.title}</b><span className="tk-sub">{task.when}</span><Icon name="ArrowRight"/></button>
}
function Redo({l}:{l:Letter}){
  const who=useWho(l),kind=useRecast(r=>r.kind)??l.cast!
  return <section className="tk-card is-ghost" aria-busy="true"><header className="tk-top"><span className="tk-who"><Face who={who} size={36}/></span><Bone w="58%" style={{gridArea:'t',alignSelf:'center'}}/><Bone w="30%" h={10} style={{gridArea:'f',alignSelf:'center'}}/></header>
    <Bone h={96} style={{marginTop:16,borderRadius:12}}/><p className="tk-away"><Spin/><span>{tr('Making this one again as “{0}”',kindName(kind))}</span></p></section>
}
function Past({l}:{l:Letter}){
  const box=useInbox(),who=whoOf(l,talkFor(box,l)),sent=l.result==='Replied',answer=sent?box.letters.find(x=>x.folder==='sent'&&x.reference===l.id)??undefined:undefined
  const text=answer&&splitQuote(answer.authored?.text??answer.text)[0],how=howOf(l)
  return <section className="tk-card"><header className="tk-top"><span className="tk-who"><Face who={who} size={36}/><i className="tk-badge is-none" role="img" aria-label={tr('Finished')} title={tr('Finished')}><Icon name="Check" size={12}/></i></span><h2>{l.plan?.title||l.subject}</h2><time className="tk-dim">{how.length>12?tr(sent?'replied':'Finished'):how}</time><p>{who.name}</p></header>
    {(text||how.length>12)&&<div className="tk-talk" style={{marginTop:14}}><div className="tk-turn is-mine"><p>{text||how}</p></div></div>}
    <footer className="tk-foot">{sent?<Btn icon="ArrowUturnLeft" onClick={()=>replyTo(l)}>{tr('Reply once more')}</Btn>:<Btn icon="InboxArrowDown" onClick={()=>putBack(l.id)}>{tr('Put back')}</Btn>}</footer></section>
}
function Fin(){
  const box=useInbox(),now=useView(s=>s.now),waits=counts(box,now).wait
  return <div className="tk-empty tk-fin"><IdleOctopus size={168}/><div><b>{tr('All that had to be done is done')}</b><p>{tr('When something new comes in, the octopus will call you.')}</p></div><div className="tk-line"><Btn onClick={home}>{tr('Back to Today')}</Btn>
    {waits>0&&<Btn tone="quiet" onClick={()=>{go('today');showTab('wait')}} after={<Count n={waits}/>}>{tr('See what is on hold')}</Btn>}</div></div>
}
function Issue({l}:{l:Letter}){
  const box=useInbox(),now=useView(s=>s.now),quit=hasQuit([l])||!!l.unsubscribeStatus&&l.unsubscribeStatus!=='failed',key=sourceKey(l)
  const older=box.letters.filter(x=>x.id!==l.id&&x.kind==='newsletter'&&x.folder!=='trash'&&x.time<l.time&&sourceKey(x)===key).sort((a,b)=>b.time-a.time).slice(0,3).map(x=>({title:x.subject,time:x.time,go:()=>open(x.id)}))
  const list=older.length?older:(l.past?.issues||[]).map(x=>({...x,go:undefined}))
  return <>
    {(!!l.points?.length||!!l.unsubscribe||!!l.past)&&<section className="tk-card" data-f="points"><header className="tk-line" style={{marginBottom:10}}><Octopus className="tk-octo-s"/><b style={{fontSize:16,fontWeight:700}}>{tr('What is in this issue')}</b></header>
      {l.points?.length?<Points list={l.points}/>:<p className="tk-dim">{tr('Nothing stood out here. Have a look at the headlines')}</p>}
      <footer className="tk-foot"><Btn icon="Star" onClick={()=>star(l.id)}>{l.star?tr('Kept in Starred'):tr('Keep this one')}</Btn>
        <Btn tone="bad" disabled={quit} onClick={()=>askQuit([key],[l.from],()=>void quitMany([key]))}>{quit?tr('Request sent'):tr('Unsubscribe')}</Btn></footer></section>}
    {!!list.length&&<section className="tk-card tk-pasts"><b>{tr('Earlier issues')}</b>{list.map((p,i)=><button key={i} type="button" disabled={!p.go} onClick={p.go}><span>{p.title}</span><time>{rowTime(p.time,now)}</time></button>)}</section>}
  </>
}
