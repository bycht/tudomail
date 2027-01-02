import {Fragment,useEffect,useMemo,useRef,type KeyboardEvent,type ReactNode} from 'react'
import {tr} from '../i18n.ts'
import {bareSubject,matchMail,searchName,type Inbox,type Letter} from '../model.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Ib,Spin} from '../ui/parts.tsx'
import {Face,whoOf,type Who} from '../ui/Face.tsx'
import {pref,useAI,useData,useInbox,useStorage} from '../store.ts'
import {places,useView,view,type Place,type SettingsPart} from '../view.ts'
import {useStage} from '../stage.ts'
import {go,reveal} from '../nav.ts'
import {talkFor} from '../lists.ts'
import {tasksOn} from '../board.ts'
import {kindName} from '../cards/kinds.ts'
import {now} from '../clock.ts'
import {spacedEnd} from '../cards/words.ts'
import {monthWords,rowTime} from '../when.ts'
import {placeLooks} from '../shell/Side.tsx'
import {shownSubject} from '../translation.ts'
import {newPen} from '../pen.ts'
import {useDark} from '../theme.ts'
import {useOnline} from '../banner.ts'
import {useMail} from '../sync.ts'
import {isPicture} from '../reader/Clips.tsx'
import {calledLike,knownPeople} from './people.ts'
import {Over} from './Over.tsx'
import {onShut,shutFind} from './shut.ts'


// One box for everything: things to do, mail, people, files, places and switches.
type Hit={key:string,who?:Who,icon?:IconName,text:string,sub?:string,at?:string,run:()=>void}
type Section={name:string,rows:Hit[]}
export function FindBox(){
  const find=useView(s=>s.find)
  return find?<Box/>:null
}
function Box(){
  const {query,hit}=useView(s=>s.find!),box=useInbox(),dark=useDark(),phone=useStage(s=>s.width==='phone'),online=useOnline(),filling=useMail(s=>Object.values(s.status).some(x=>x.busy&&!x.at)),again=useStorage(s=>s.again),demo=useData(s=>s.box==='demo'),ai=useAI(s=>!!s.account.provider)
  const words=query.trim().toLowerCase(),t=now(),list=useRef<HTMLDivElement>(null)
  const sections=useMemo(()=>results(box,words,t,dark,ai),[box,words,dark,ai]),flat=sections.flatMap(s=>s.rows),at=Math.min(hit,Math.max(0,flat.length-1))
  useEffect(()=>onShut('find',()=>void shutFind()),[])
  useEffect(()=>{list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'})},[at,sections])
  const keys=(e:KeyboardEvent)=>{
    if(e.nativeEvent.isComposing)return
    if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();view({find:{query,hit:(at+(e.key==='ArrowDown'?1:-1)+flat.length)%Math.max(1,flat.length)}})}
    else if(e.key==='Enter'&&flat[at]){e.preventDefault();flat[at].run()}
  }
  let i=0
  return <Over name="find" shut={tr('Close the search')} onShut={()=>void shutFind()} top><section className="tk-find" role="dialog" aria-label={tr('Search')} data-box="" onKeyDown={keys}>
    <label className="tk-find-in"><Icon name="MagnifyingGlass" size={20}/><input type="text" value={query} placeholder={tr('People, subjects, files, or something to do')} aria-label={tr('Search')} autoComplete="off" spellCheck={false} onChange={e=>view({find:{query:e.target.value,hit:0}})}/>
      {phone?<Ib icon="XMark" size={20} label={tr('Close the search')} tip={false} style={{marginRight:-12}} onClick={()=>void shutFind()}/>:<kbd className="tk-kbd">Esc</kbd>}</label>
    {!demo&&!online?<div className="tk-find-say" role="status"><Icon name="Wifi"/><span>{tr('No connection. Searching what is on this computer')}</span></div>:!demo&&(filling||again!==undefined)&&!!words&&!!box.letters.length&&<div className="tk-find-say" role="status"><Spin/><span>{tr('Older mail is still coming in. For now this goes back to {0}',monthWords(Math.min(...box.letters.map(l=>l.time)),t))}</span>
      {!!again&&<div className="tk-prog"><i style={{width:Math.min(100,Math.round(box.letters.length/again*100))+'%'}}/></div>}</div>}
    <div className="tk-find-list" role="listbox" aria-label={tr('Search results')} ref={list}>{sections.map(s=><Fragment key={s.name}><h3>{s.name}</h3>{s.rows.map(r=>{
      const n=i++
      return <button key={r.key} className="tk-hit" type="button" role="option" aria-selected={n===at} onClick={r.run} onMouseMove={()=>{if(n!==at)view({find:{query,hit:n}})}}>{r.who?<Face who={r.who} size={36}/>:<span className="tk-ico"><Icon name={r.icon!} size={20}/></span>}
        <span className="tk-cut"><Cut text={r.text} words={words}/></span><small>{r.sub}</small><time>{r.at}</time></button>
    })}</Fragment>)}
      {!!words&&!flat.length&&<div className="tk-empty" style={{height:200}}><div><b>{tr('Nothing found for “{0}”',query.trim())}</b><p>{tr('Try a name or the name of a file.')}</p></div></div>}</div>
    {!phone&&<footer><span><kbd className="tk-kbd">↑</kbd><kbd className="tk-kbd">↓</kbd>{tr('choose')}</span><span><kbd className="tk-kbd">Enter</kbd>{tr('open')}</span></footer>}</section></Over>
}
function Cut({text,words}:{text:string,words:string}){
  const plain=text.toLowerCase(),found=words.split(/\s+/).filter(Boolean).map(w=>({at:plain.indexOf(w),end:plain.indexOf(w)+w.length})).filter(f=>f.at>=0).sort((a,b)=>a.at-b.at)
  const out:ReactNode[]=[]
  let from=0
  for(const {at,end} of found){
    if(at<from)continue
    out.push(text.slice(from,at),<mark key={at}>{text.slice(at,end)}</mark>)
    from=end
  }
  return <>{out}{text.slice(from)}</>
}
const leave=(run:()=>void)=>()=>{view({find:undefined});run()}
function results(box:Inbox,q:string,t:number,dark:boolean,ai:boolean):Section[]{
  const words=searchName(q).split(/\s+/),out:Section[]=[]
  /** Every word is in there somewhere, in any order. */
  const has=(...texts:(string|undefined)[])=>{const all=searchName(texts.filter(Boolean).join('\n'));return words.every(w=>all.includes(w))}
  const mail=(l:Letter):Hit=>({key:l.id,who:whoOf(l,talkFor(box,l)),text:shownSubject(l)||tr('(no subject)'),sub:l.folder==='sent'?tr('To{0}',spacedEnd(l.toName||l.to||'')):whoOf(l,talkFor(box,l)).name,at:rowTime(l.time,t),run:leave(()=>reveal(l.id))})
  const placed=(p:Place):Hit=>({key:'place-'+p,icon:placeLooks[p].icon,text:tr(placeLooks[p].name),run:leave(()=>go(p))})
  const put=(name:string,rows:Hit[])=>{if(rows.length)out.push({name,rows})}
  if(!q){
    put(tr('Looked at lately'),seenLately(box).map(mail))
    put(tr('Go to'),places.slice(1,5).map(placed))
    return out
  }
  const tasks=tasksOn(box.letters,t).filter(x=>has(x.title,x.letter.from,kindName(x.kind))).slice(0,4),shown=new Set(tasks.map(x=>x.id))
  put(tr('Things to do'),tasks.map(x=>({key:'task-'+x.id,who:whoOf(x.letter,talkFor(box,x.letter)),text:x.title,sub:whoOf(x.letter,talkFor(box,x.letter)).name,at:x.when,run:leave(()=>reveal(x.id))})))
  const newest=(a:Letter,b:Letter)=>b.time-a.time
  const letters=box.letters.filter(l=>!shown.has(l.id)&&l.folder!=='trash').sort(newest),found=letters.filter(l=>has(l.subject,shownSubject(l),l.from,l.toName,l.summary,talkFor(box,l)?.name)).slice(0,6)
  // What is only said somewhere in the text comes after that.
  for(const l of letters){
    if(found.length>=6)break
    if(!found.includes(l)&&matchMail(l,q))found.push(l)
  }
  put(tr('Emails'),found.map(mail))
  put(tr('People'),knownPeople(box).filter(p=>calledLike(p,q)).slice(0,3).map(p=>({key:'who-'+p.address,who:p.who,text:p.name,sub:p.address,at:tr('Write'),run:leave(()=>newPen({to:p.address}))})))
  put(tr('Attachments'),box.letters.filter(l=>l.folder!=='trash').flatMap(l=>(l.files||[]).map((name,index)=>({l,name,index})).filter(f=>!l.inlineFiles?.includes(f.index))).filter(f=>has(f.name)).sort((a,b)=>newest(a.l,b.l)).slice(0,3)
    .map(({l,name,index})=>({key:'file-'+l.id+index,icon:isPicture(name)?'Photo' as const:'DocumentText' as const,text:name,sub:[whoOf(l,talkFor(box,l)).name,bareSubject(l.subject)].filter(Boolean).join(tr(', ')),at:rowTime(l.time,t),run:leave(()=>{reveal(l.id);view({file:{id:l.id,index}})})})))
  put(tr('Go to'),places.filter(p=>has(tr(placeLooks[p].name))).map(placed))
  const set=(part:SettingsPart)=>leave(()=>view({settings:part}))
  const acts:[string,IconName,()=>void,string?][]=[[dark?tr('Switch to light'):tr('Switch to dark'),dark?'Sun':'Moon',leave(()=>pref({theme:dark?'light':'dark'}))],[tr('Write an email'),'PencilSquare',leave(()=>newPen())],[tr('Add a mailbox'),'Plus',leave(()=>view({join:{}}))],
    [tr('Import old mail'),'ArrowDownTray',leave(()=>view({drop:[]}))],[tr('Looks'),'Sun',set('look'),tr('Colours, language, motion')],[tr('Your signature'),'PencilSquare',set('reply'),tr('Answering')],[tr('Translation'),'Language',set('read'),tr('Reading mail')],[tr('Reminders'),'Bell',set('bell'),tr('When to notify')],
    [tr('Shortcuts'),'CommandLine',set('keys')],[tr('Change my picture'),'FaceSmile',leave(()=>view({panel:{kind:'face',key:'me',name:''}}))],[ai?tr('Disconnect AI'):tr('Connect AI'),'Sparkles',set('ai'),'AI']]
  put(tr('Do something'),acts.filter(([name,,,sub])=>has(name,sub)).slice(0,4).map(([text,icon,run,sub])=>({key:'act-'+text,icon,text,sub,run})))
  return out
}
// What was open lately, newest first. Kept for this session only.
const lately:string[]=[]
useView.subscribe((next,prev)=>{
  if(!next.open||next.open===prev.open||next.open.startsWith('@'))return
  const i=lately.indexOf(next.open)
  if(i>=0)lately.splice(i,1)
  lately.unshift(next.open)
  lately.length=Math.min(lately.length,12)
})
function seenLately(box:Inbox):Letter[]{
  const known=new Map(box.letters.map(l=>[l.id,l])),seen=lately.map(id=>known.get(id)).filter((l):l is Letter=>!!l&&l.folder!=='trash')
  const rest=box.letters.filter(l=>l.folder==='inbox'&&l.read&&!seen.includes(l)&&l.kind!=='newsletter').sort((a,b)=>b.time-a.time)
  return [...seen,...rest].slice(0,4)
}

