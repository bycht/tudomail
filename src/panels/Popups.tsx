import {Fragment,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type ReactNode} from 'react'
import clsx from 'clsx'
import {formatTime,tr} from '../i18n.ts'
import {Icon} from '../design/icons.tsx'
import {Badge,Btn,Ib,Seg} from '../ui/parts.tsx'
import {placeNear,unfold,type Placed} from '../ui/Menu.tsx'
import {useView,view,type Anchor,type Popup} from '../view.ts'
import {choiceMenu} from '../menus.ts'
import {now} from '../clock.ts'
import {calendarDay} from '../schedule.ts'
import {clockOf,dayAndWeek,dayWord,monthWords} from '../when.ts'
import {byId,isDone} from '../lists.ts'
import {shownInbox,useInbox} from '../store.ts'
import {taskOf} from '../board.ts'
import {kindGroups,kindName,kindWords} from '../cards/kinds.ts'
import {hasClock,momentOf,type CardKind} from '../cards/spec.ts'
import {recast} from '../recast.ts'
import {finishCard} from '../done.ts'
import {copyAndSay,hostOf,saveCalendar,visit} from '../links.ts'
import {toast} from '../toast.ts'
import {sameSite} from '../senderDomain.ts'
import {shutPopup} from './shut.ts'

// Small panels that grow out of the button they belong to.
export function Popups(){
  const p=useView(s=>s.popup)
  if(!p)return null
  return <div key={p.kind+p.at.x+p.at.y}><button className="tk-catch" type="button" tabIndex={-1} aria-label={tr('Close')} onClick={shutPopup}/>
    {p.kind==='when'?<When p={p}/>:p.kind==='kind'?<Kinds p={p}/>:p.kind==='link'?<Peek p={p}/>:<CalBox p={p}/>}</div>
}
function Pop({at,width,height,label,className,children}:{at:Anchor,width:number,height:number,label:string,className:string,children:ReactNode}){
  const ref=useRef<HTMLElement>(null),[style,set]=useState<Placed>(()=>placeNear(at,width,height))
  useLayoutEffect(()=>{
    const el=ref.current!
    set(placeNear(at,width,el.offsetHeight))
    unfold(el)
    const last=document.activeElement
    ;(el.querySelector<HTMLElement>('input, [aria-pressed="true"]')??el.querySelector<HTMLElement>('button'))?.focus({preventScroll:true})
    return ()=>{if(last instanceof HTMLElement&&last.isConnected)last.focus({preventScroll:true})}
  },[])
  return <section className={clsx('tk-pop',className)} role="dialog" aria-label={label} ref={ref} style={style}>{children}</section>
}
type Of<K extends Popup['kind']>=Extract<Popup,{kind:K}>
const two=(n:number)=>String(n).padStart(2,'0')
/** A month, a clock, and the day said out loud. */
function When({p}:{p:Of<'when'>}){
  const t=now(),[at,set]=useState(()=>{
    if(p.value)return new Date(p.value)
    const d=new Date(calendarDay(t,new Date(t).getDay()===1?4:1))
    d.setHours(9)
    return d
  })
  const [shown,show]=useState(()=>new Date(at.getFullYear(),at.getMonth(),1)),today=calendarDay(t)
  const put=(patch:{y?:number,mon?:number,d?:number,h?:number,m?:number})=>set(new Date(patch.y??at.getFullYear(),patch.mon??at.getMonth(),patch.d??at.getDate(),patch.h??at.getHours(),patch.m??at.getMinutes()))
  const days=new Date(shown.getFullYear(),shown.getMonth()+1,0).getDate(),gaps=(shown.getDay()+6)%7,late=+at<=t
  const turn=(n:number)=>show(new Date(shown.getFullYear(),shown.getMonth()+n,1)),first=+shown<=+new Date(new Date(t).getFullYear(),new Date(t).getMonth(),1)
  const field=(value:number,top:number,by:number,key:'h'|'m',label:string)=><label className="tk-field"><input type="text" inputMode="numeric" value={two(value)} aria-label={label}
    onChange={e=>put({[key]:Math.min(top-1,+(e.target.value.replace(/\D/g,'').slice(-2)||0))})} onKeyDown={(e:KeyboardEvent)=>{
      const d=e.key==='ArrowUp'?by:e.key==='ArrowDown'?-by:0
      if(d){e.preventDefault();put({[key]:(value+d+top)%top})}
      if(e.key==='Enter'&&!late){e.preventDefault();done()}}}/></label>
  const done=()=>{view({popup:undefined});p.go(+at)}
  const quick=[9,14,20],week=Array.from({length:7},(_,i)=>formatTime(+new Date(2027,0,4+i),{weekday:'narrow'}))
  const near=['Today','Tomorrow'].some(w=>dayWord(+at,t)===tr(w as 'Today'))
  return <Pop at={p.at} width={288} height={440} label={p.title} className="tk-when"><div className="tk-cal"><header><span>{monthWords(+shown,t)}</span>
    <Ib icon="ChevronLeft" label={tr('The month before')} tip={false} disabled={first} onClick={()=>turn(-1)}/><Ib icon="ChevronRight" label={tr('The month after')} tip={false} onClick={()=>turn(1)}/></header>
    <div className="tk-cal-grid">{week.map((w,i)=><small key={i}>{w}</small>)}{Array.from({length:gaps},(_,i)=><span key={'g'+i}/>)}{Array.from({length:days},(_,i)=>{
      const d=new Date(shown.getFullYear(),shown.getMonth(),i+1),on=d.toDateString()===at.toDateString()
      return <button key={i} type="button" className={+d===today?'is-today':undefined} disabled={+d<today} aria-pressed={on} aria-label={formatTime(+d,{month:'long',day:'numeric'})} onClick={()=>put({y:d.getFullYear(),mon:d.getMonth(),d:i+1})}>{i+1}</button>
    })}</div></div>
    <div className="tk-clock">{field(at.getHours(),24,1,'h',tr('Hour'))}<b>:</b>{field(at.getMinutes(),60,5,'m',tr('Minute'))}<Seg small label={tr('Common times')} value={at.getMinutes()?undefined:at.getHours()} onPick={h=>put({h,m:0})} options={quick.map(h=>({key:h,label:h+':00'}))}/></div>
    <footer><span className={late?'is-bad':undefined}>{late?tr('This time has passed'):(near?dayWord(+at,t):dayAndWeek(+at))+' '+clockOf(+at)}</span><Btn tone="pri" disabled={late} onClick={done}>{p.ok||tr('Remind')}</Btn></footer></Pop>
}
/** What this really is about, when the card got it wrong. */
function Kinds({p}:{p:Of<'kind'>}){
  const box=useInbox(),l=byId(box).get(p.id),[q,type]=useState(''),t=now()
  const current=l&&(l.cast??taskOf({...l,later:undefined},t)?.kind),word=q.trim().toLowerCase()
  const groups=kindGroups().map(g=>({...g,list:g.list.filter(k=>!word||kindName(k).toLowerCase().includes(word)||kindWords(k).some(w=>w.toLowerCase().includes(word)))})).filter(g=>g.list.length)
  const pick=(kind:CardKind)=>{view({popup:undefined});recast(p.id,kind)}
  const keys=(e:KeyboardEvent)=>{if(e.key==='Enter'&&word&&groups[0]){e.preventDefault();pick(groups[0].list[0])}}
  return <Pop at={p.at} width={336} height={468} label={tr('Another kind of card')} className="tk-kinds"><label className="tk-field"><Icon name="MagnifyingGlass"/><input type="text" value={q} placeholder={tr('What is it really about')} aria-label={tr('What is it really about')} onChange={e=>type(e.target.value)} onKeyDown={keys}/></label>
    {groups.map(g=><Fragment key={g.name}><h3>{g.name}</h3><div role="listbox" aria-label={g.name}>{g.list.map(k=><button key={k} className="tk-mi" type="button" role="option" aria-selected={k===current} onClick={()=>pick(k)}><Badge kind={k} free/><span>{kindName(k)}</span></button>)}</div></Fragment>)}
    {!groups.length&&<p className="tk-kinds-none">{tr('There is no such kind. Use “Added by me” for now')}</p>}
    <hr className="tk-hr"/><button className="tk-mi" type="button" onClick={()=>{view({popup:undefined});if(l&&!isDone(l))finishCard(p.id,tr('nothing to do'))}}><Icon name="XMark"/><span>{tr('None of these, nothing to do here')}</span></button></Pop>
}
/** Where a link really goes. */
function Peek({p}:{p:Of<'link'>}){
  const host=hostOf(p.url),open=useView(s=>s.open),l=open?byId(useInbox()).get(open):undefined
  const said=p.text.match(/(?:https?:\/\/)?((?:[\w-]+\.)+[a-z]{2,})(?:[/?#]|$)/i)?.[1]?.replace(/^www\./,'').toLowerCase()
  const bad=!!said&&said!==host&&!sameSite(said,host),kin=!!l&&sameSite(host,l.address.split('@')[1]||'')
  const go=()=>{shutPopup();void visit(p.url).then(ok=>{if(ok)toast(tr('Opened in the browser'),{icon:'ArrowTopRightOnSquare'})})}
  return <Pop at={p.at} width={340} height={bad?200:172} label={tr('Where this link goes')} className={clsx('tk-peek',bad&&'is-bad')}><header className="tk-line"><Icon name="Link"/><b className="tk-cut">{host}</b>{!bad&&kin&&<span className="tk-tag is-ok">{tr('Same house as the sender')}</span>}</header>
    {bad&&<p className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{tr('The email says {0}, but it really goes here',said)}</p>}<p className="tk-url">{p.url}</p>
    <footer className="tk-line">{bad?<><Btn tone="pri" onClick={shutPopup}>{tr('Don’t open it')}</Btn><Btn tone="quiet" onClick={go}>{tr('Open it anyway')}</Btn></>:
      <><Btn tone="pri" icon="ArrowTopRightOnSquare" onClick={go}>{tr('Open')}</Btn><Btn icon="Square2Stack" onClick={()=>{shutPopup();void copyAndSay(p.url,tr('Copied the link'))}}>{tr('Copy')}</Btn></>}</footer></Pop>
}
/** A day and a time for the calendar, filled in from the card. */
function CalBox({p}:{p:Of<'calendar'>}){
  const l=useMemo(()=>byId(shownInbox()).get(p.id),[p.id]),spec=l?.plan?.spec,at=spec?.start??spec?.due,t=now()
  const begin=momentOf(at)??calendarDay(t,1),timed=hasClock(at),end=momentOf(spec?.end)
  const [title,name]=useState(l?.plan?.title||l?.subject||''),[day,pick]=useState(calendarDay(begin))
  const [from,setFrom]=useState(timed?clockWords(begin):''),[to,setTo]=useState(timed&&end?clockWords(end):'')
  const a=minutesOf(from),b=minutesOf(to),bad=a!==undefined&&b!==undefined&&b<=a,odd=!!from.trim()&&a===undefined||!!to.trim()&&b===undefined,allDay=!from.trim()&&!to.trim()
  const days=Array.from({length:14},(_,i)=>calendarDay(t,i)),list=days.includes(day)?days:[day,...days]
  const add=()=>{
    const start=a===undefined?day:day+a*60_000
    void saveCalendar([{title:title.trim(),start,end:b===undefined?undefined:day+b*60_000,allDay:a===undefined}]).then(ok=>{
      if(ok)toast(tr('Saved as a calendar file. Open it and it is in your calendar'),{icon:'CalendarDays'})
      else if(window.breeze)toast(tr('Nothing was added to the calendar'),{icon:'CalendarDays'})
    })
    view({popup:undefined})
  }
  return <Pop at={p.at} width={320} height={268} label={tr('Add to calendar')} className="tk-calbox"><b>{tr('Add to calendar')}</b><label className="tk-field"><input type="text" value={title} maxLength={200} onChange={e=>name(e.target.value)} aria-label={tr('What it is called')}/></label>
    <div className="tk-line"><button className="tk-field is-pick" type="button" style={{flex:1}} onClick={e=>choiceMenu(e.currentTarget,list.map(d=>({value:d,label:dayAndWeek(d)})),day,pick,168,tr('Which day'),true)}><Icon name="CalendarDays"/><span>{dayAndWeek(day)}</span></button>
      <label className="tk-field is-time"><input type="text" value={from} onChange={e=>setFrom(e.target.value)} placeholder={tr('Time')} aria-label={tr('Starts at')}/></label><span className="tk-dim">{tr('to')}</span><label className={clsx('tk-field is-time',(bad||odd)&&'is-bad')}><input type="text" value={to} onChange={e=>setTo(e.target.value)} placeholder={tr('Time')} aria-label={tr('Ends at')}/></label></div>
    {bad?<p className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{tr('It has to end after it starts')}</p>:odd?<p className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{tr('Write a time like 14:30')}</p>:<p className="tk-help">{allDay?tr('No time, so it takes the whole day'):tr('Saved as a file. Open it and it is in the calendar you use')}</p>}
    <footer className="tk-line"><span className="tk-grow"/><Btn tone="quiet" onClick={shutPopup}>{tr('Cancel')}</Btn><Btn tone="pri" disabled={bad||odd||!title.trim()} onClick={add}>{tr('Add')}</Btn></footer></Pop>
}
const clockWords=(t:number)=>two(new Date(t).getHours())+':'+two(new Date(t).getMinutes())
function minutesOf(text:string){
  const [,h,m='0',half]=text.trim().match(/^(\d{1,2})(?:[:：.点時](\d{0,2}))?\s*(am|pm)?/i)||[]
  if(h===undefined)return
  const hour=(+h%(half?12:24))+(half?.toLowerCase()==='pm'?12:0),minute=+(m||0)
  return hour<24&&minute<60?hour*60+minute:undefined
}
