import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {sourceKey} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib,Seg,Spin} from '../ui/parts.tsx'
import {Face,whoOf} from '../ui/Face.tsx'
import {Guard} from '../ui/Guard.tsx'
import {Idle} from './Today.tsx'
import {routeSubscriptions,shownInbox,useInbox} from '../store.ts'
import {useView,view} from '../view.ts'
import {change,useStage} from '../stage.ts'
import {open} from '../nav.ts'
import {readAll,star,tick} from '../done.ts'
import {issues,subscriptions,talkFor,type Route,type Subscription} from '../lists.ts'
import {habitOf,isIdle,type Habit} from '../papers.ts'
import {askQuit,confirmQuit,hasQuit,openQuitPage,quitMany,stopQuitting,useQuit} from '../quit.ts'
import {rowTime} from '../when.ts'
import {toast} from '../toast.ts'
import {openSubs,pickable} from '../select.ts'
import {SideButton} from '../shell/phone.tsx'
import {Banner} from '../shell/Banner.tsx'
import {prepareAgain} from '../assistant.ts'
import {shownSubject} from '../translation.ts'
import {ownGist} from '../gist.ts'

// Subscriptions: the newest issue of each with what is in it, and a table to sort out the rest.
const routes:Route[]=['brief','inbox','done']
export function Papers(){
  const {sub}=useView(),box=useInbox(),list=issues(box),subs=subscriptions(box).filter(s=>s.letter.folder!=='trash'),fresh=list.filter(l=>!l.read),brief=sub==='brief'
  const show=(next:'brief'|'manage')=>{if(next!==sub)change(()=>view({sub:next,chosen:[]}),'tab:'+(next==='manage'?1:-1))}
  return <main className="tk-view" aria-label={tr('Subscriptions')}><header className="tk-head"><SideButton/><h1>{tr('Subscriptions')}</h1><p>{brief?fresh.length?fresh.length===1?tr('1 issue not read'):tr('{0} issues not read',fresh.length):tr('All read'):subs.length===1?tr('1 subscription'):tr('{0} subscriptions',subs.length)}</p>
    <div className="tk-end">{brief&&fresh.length>0&&<Btn tone="quiet" icon="Check" onClick={()=>readAll(fresh.map(l=>l.id),true)}>{tr('Mark them all read')}</Btn>}
      <Seg label={tr('Read or sort out')} value={sub} onPick={show} options={[{key:'brief',label:tr('Briefing')},{key:'manage',label:tr('Manage')}]}/></div></header>
    <Banner/>
    <Guard name="page"><div className="tk-scroll" data-scroll="">{brief?list.length?<Briefs list={list}/>:<div style={{display:'flex',height:'82%'}}><Idle title={tr('You are through with these')} text={tr('The next issue shows up here first.')}/></div>:<Manage subs={subs}/>}</div></Guard>
  </main>
}
function Briefs({list}:{list:Letter[]}){
  const width=useStage(s=>s.width),n=width==='wide'?3:width==='mid'?2:1
  return <div className="tk-briefs" data-pane="">{Array.from({length:n},(_,c)=><div key={c} className="tk-stack" style={{gap:12}}>{list.filter((_,i)=>i%n===c).map(l=><Brief key={l.id} l={l}/>)}</div>)}</div>
}
function Brief({l}:{l:Letter}){
  const box=useInbox(),{now}=useView(),habit=habitOf(box,sourceKey(l)),who=whoOf(l,talkFor(box,l)),flat=!l.highlight&&!l.points?.length&&l.reviewed!==undefined,head=l.highlight||!flat&&l.summary||shownSubject(l)||tr('(no subject)')
  const own=flat||l.summary||l.points?.length||l.highlight?'':ownGist(l),more=flat?[]:l.extra?[l.extra]:l.points?.slice(l.highlight?1:0,3)??(own&&own!==head?[own]:[]),see=()=>open(l.id,'papers')
  return <article className={clsx('tk-card tk-brief',l.read&&'is-seen')} data-f={'paper-'+l.id}><header className="tk-top"><button className="tk-hitbox" type="button" aria-label={tr('Read this issue: {0}',head)} onClick={see}/><span className="tk-who" data-f={'who-'+l.id} data-fit=""><Face who={who} size={36}/></span><h2>{who.name}</h2><time>{rowTime(l.time,now)}</time><p>{habit.rate}</p></header>
    <h3>{head}</h3>{flat&&<p className="tk-since" style={{marginTop:8}}><Icon name="Sparkles" size={14}/>{tr('Nothing stood out here. Have a look at the headlines')}<button className="tk-link" type="button" onClick={()=>prepareAgain(l.id)} style={{position:'relative',zIndex:2}}>{tr('Look once more')}</button></p>}
    {!!more.length&&<ul>{more.map((m,i)=><li key={i}>{m}</li>)}</ul>}
    <footer className="tk-foot"><Btn onClick={see}>{tr('Read this issue')}</Btn><Bars habit={habit} label={tr('Opened {0} of the last {1} issues',habit.read,habit.opened.length)}/>
      <span className="tk-tools"><Ib icon="Star" className={l.star?'is-star':undefined} solid={l.star} label={tr('Star')} aria-pressed={!!l.star} onClick={()=>star(l.id)}/><Ib icon="Check" className="is-tick" label={tr('Finished')} onClick={()=>tick(l.id)}/></span></footer></article>
}
export const Bars=({habit,label}:{habit:Habit,label?:string})=><span className="tk-mini" role={label?'img':undefined} aria-label={label}>{habit.opened.map((on,i)=><i key={i} className={on?'is-on':undefined}/>)}</span>

const routeName=(r:Route)=>r==='brief'?tr('Briefing'):r==='inbox'?tr('Inbox'):tr('Done')
function setRoute(s:Subscription,route:Route){
  if(s.route===route)return
  const undo=routeSubscriptions(s.letters,route)
  if(route==='done')toast(tr('{0} goes straight to Done from now on',s.letter.from),{icon:'ClipboardDocumentCheck',undo})
}
export function putAway(keys:string[]){
  const subs=subscriptions(shownInbox()).filter(s=>keys.includes(s.key)),undo=routeSubscriptions(subs.flatMap(s=>s.letters),'done')
  view({chosen:[]})
  toast(tr('Straight to Done from now on'),{icon:'ClipboardDocumentCheck',undo})
}
export function quitChosen(keys:string[]){
  const names=subscriptions(shownInbox()).filter(s=>keys.includes(s.key)).map(s=>s.letter.from)
  askQuit(keys,names,()=>void quitMany(keys))
}
function Manage({subs}:{subs:Subscription[]}){
  const box=useInbox(),{chosen}=useView(),round=useQuit(s=>s.round),phone=useStage(s=>s.width==='phone')
  const idle=round?[]:subs.filter(s=>!hasQuit(s.letters)&&isIdle(habitOf(box,s.key))),left=round?round.keys.length-Object.keys(round.got).length:0
  const all=openSubs(subs),some=all.some(k=>chosen.includes(k)),every=some&&all.every(k=>chosen.includes(k))
  const n=(k:string)=>round?Object.values(round.got).filter(x=>x===k).length:0
  const sum=round&&!left?[n('ok')&&(n('ok')===1?tr('1 request sent'):tr('{0} requests sent',n('ok'))),n('web')&&tr('{0} to finish on their page',n('web')),n('bad')&&tr('{0} did not go out',n('bad')),n('unsure')&&tr('{0} not sure',n('unsure'))].filter(Boolean).join(tr(', ')):''
  if(!subs.length)return <div style={{display:'flex',height:'82%'}}><Idle title={tr('No subscriptions yet')} text={tr('Newsletters that arrive are collected here by themselves.')}/></div>
  return <div className="tk-manage" data-pane="">
    {round&&<div className="tk-note is-plain">{left?<Spin/>:<Icon name="CheckCircle"/>}<span>{left?left===1?tr('Sending the requests one by one, 1 to go'):tr('Sending the requests one by one, {0} to go',left):sum}</span>
      <Btn size="s" onClick={()=>{stopQuitting();if(left)toast(tr('The rest was not sent'),{icon:'XMark'})}}>{left?tr('Stop'):tr('OK')}</Btn></div>}
    {idle.length>0&&<div className="tk-note"><Icon name="BookOpen"/><span>{idle.length===1?tr('You hardly opened {0} in the last 8 issues',idle[0].letter.from):tr('You hardly opened {0} of these in the last 8 issues',idle.length)}</span><Btn size="s" onClick={()=>view({chosen:idle.map(s=>s.key)})}>{idle.length===1?tr('Select it'):tr('Select them')}</Btn></div>}
    {phone?subs.map(s=><PhoneRow key={s.key} s={s}/>):<table className="tk-table"><thead><tr><th scope="col" style={{width:'5%'}}><input className="tk-box" type="checkbox" checked={every} disabled={!all.length} ref={el=>{if(el)el.indeterminate=some&&!every}} onChange={()=>view({chosen:every?[]:all})} aria-label={tr('Select all')} data-tip={every?tr('Clear selection'):tr('Select all')}/></th><th scope="col" style={{width:'27%'}}>{tr('Sender')}</th><th scope="col" style={{width:'10%'}}>{tr('How often')}</th><th scope="col" style={{width:'13%'}}>{tr('Last 8 issues')}</th><th scope="col" className="is-num" style={{width:'10%'}}>{tr('Opened')}</th><th scope="col" style={{width:'23%'}}>{tr('Where it goes')}</th><th scope="col" className="is-num" style={{width:'12%'}}><span className="tk-only">{tr('Unsubscribe')}</span></th></tr></thead>
      <tbody>{subs.map(s=><Line key={s.key} s={s} picked={chosen.includes(s.key)}/>)}</tbody></table>}
  </div>
}
const openedWords=(h:Habit)=>h.read?h.read===1?tr('1 issue'):tr('{0} issues',h.read):tr('none')
function Rules({s,full}:{s:Subscription,full?:boolean}){
  return <Seg small={!full} full={full} style={full?{marginTop:12}:undefined} label={tr('Where {0} goes',s.letter.from)} value={s.route} onPick={r=>setRoute(s,r)} options={routes.map(key=>({key,label:routeName(key)}))}/>
}
function Line({s,picked}:{s:Subscription,picked:boolean}){
  const box=useInbox(),round=useQuit(x=>x.round),habit=habitOf(box,s.key),who=whoOf(s.letter,talkFor(box,s.letter)),quit=hasQuit(s.letters)
  const got=round?.got[s.key],busy=!!round&&round.keys.includes(s.key)&&!got,first=round?.keys.find(k=>!round.got[k])===s.key,drop=()=>askQuit([s.key],[s.letter.from],()=>void quitMany([s.key]))
  const web=()=>{openQuitPage(s.key);toast(tr('Opened in the browser. Come back when it is done'),{icon:'ArrowTopRightOnSquare',action:{label:tr('I unsubscribed'),onClick:()=>confirmQuit(s.key)}})}
  return <tr className={quit?'is-quit':picked?'is-picked':undefined}><td><input className="tk-box" type="checkbox" checked={picked} disabled={quit} {...pickable(s.key)} aria-label={tr('Select {0}',s.letter.from)}/></td>
    <th scope="row"><span className="tk-sender"><Face who={who} size={40}/><span><b>{who.name}</b><small>{s.letter.address}</small></span></span></th><td>{habit.rate}</td><td><Bars habit={habit}/></td><td className="is-num">{openedWords(habit)}</td><td><Rules s={s}/></td>
    <td className="is-num">{busy?<span className="tk-state"><Spin/>{first?tr('Sending'):tr('In line')}</span>:got==='unsure'?<span className="tk-state" data-tip={tr('The request went out without an answer. If more arrives next week, try once more')}>{tr('Not sure')}</span>:
      got==='web'?<Btn size="s" onClick={web}>{tr('Do it there')}</Btn>:got==='bad'?<Btn size="s" onClick={()=>void quitMany([s.key])}>{tr('Retry')}</Btn>:<Btn tone={['quiet','bad']} size="s" disabled={quit} onClick={drop}>{quit?tr('Request sent'):tr('Unsubscribe')}</Btn>}</td></tr>
}
function PhoneRow({s}:{s:Subscription}){
  const box=useInbox(),habit=habitOf(box,s.key),who=whoOf(s.letter,talkFor(box,s.letter)),quit=hasQuit(s.letters)
  return <section className={clsx('tk-card',quit&&'is-quit')}><div className="tk-sender"><Face who={who} size={32}/><span style={{flex:1}}><b>{who.name}</b><small>{tr('{0}, opened {1}',habit.rate,openedWords(habit))}</small></span>
    <Btn tone={['quiet','bad']} disabled={quit} onClick={()=>askQuit([s.key],[s.letter.from],()=>void quitMany([s.key]))}>{quit?tr('Request sent'):tr('Unsubscribe')}</Btn></div><Rules s={s} full/></section>
}
