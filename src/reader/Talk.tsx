import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import {bareSubject,type Letter} from '../model.ts'
import {answerRoute,type Conversation} from '../contacts.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib,Seg} from '../ui/parts.tsx'
import {Face,talkWho} from '../ui/Face.tsx'
import {Octopus} from '../brand/Octopus.tsx'
import {useData,useInbox} from '../store.ts'
import {useMail} from '../sync.ts'
import {useView,view} from '../view.ts'
import {useStage} from '../stage.ts'
import {home,markRead,open} from '../nav.ts'
import {canTick,putBack,tick} from '../done.ts'
import {choiceMenu,moreMenu} from '../menus.ts'
import {isDone,isSelf,mattersOf,within} from '../lists.ts'
import {partName,shortName,spoken} from '../board.ts'
import {clockOf,dayHead} from '../when.ts'
import {spacedEnd} from '../cards/words.ts'
import {useDisplay} from './display.ts'
import {patchShown,useShown} from './state.ts'
import {Line,splitQuote} from './Text.tsx'
import {Quick,usePending} from './Quick.tsx'
import {impostorOf} from '../impostor.ts'
import {useEarlier,useSentMail} from '../sentMail.ts'
import {toSelf} from '../selfMail.ts'
import {Older} from '../views/List.tsx'

const batch=40,wholeOf=(key:string)=>'@'+key
/** Everything between two people, as one talk. */
export function TalkPage({talk,old}:{talk:Conversation,old?:boolean}){
  const box=useInbox(),now=useView(s=>s.now),person=useView(s=>s.person),more=useView(s=>s.menu?.name===tr('More')),width=useStage(s=>s.width),outbox=useMail(s=>s.outbox)
  const id='@'+talk.key,self=isSelf(talk),mine=useData(s=>s.face),who=talkWho(talk,self,mine)
  const [topic,setTopic]=useState(''),[limit,setLimit]=useState(batch),[answering,answer]=useState<Letter>(),[to,setTo]=useState<string>(),[fresh,setFresh]=useState(0)
  const originals=!!useShown(s=>s[wholeOf(talk.key)]?.raw),list=useRef<HTMLDivElement>(null)
  const matters=mattersOf(box),earlier=useEarlier(false)
  useSentMail(!old,true)
  const topicOf=useMemo(()=>{
    const names=new Map<string,string>()
    for(const m of matters)for(const l of m.letters)names.set(l.id,m.name)
    return (l:Letter)=>names.get(l.id)||''
  },[matters])
  const topics=[...new Set(talk.letters.map(topicOf).filter(Boolean))].slice(-3)
  const letters=topic?talk.letters.filter(l=>topicOf(l)===topic):talk.letters,hidden=Math.max(0,letters.length-limit),turns=letters.slice(hidden)
  const pending=usePending(s=>s[id]),foreign=talk.letters.some(l=>l.translation?.pairs.length||l.authored)
  const incoming=talk.letters.findLast(l=>l.folder!=='sent'&&l.previous!=='sent'&&(!to||l.address.toLowerCase()===to))
  const parent=answering??(self?undefined:incoming??talk.letters.at(-1))
  const latest=talk.letters.findLast(l=>l.folder!=='sent'&&l.summary)?.summary
  const live=within(box,id,now),filed=!live.length&&talk.letters.some(isDone)
  const end=(smooth=false)=>list.current?.scrollTo({top:list.current.scrollHeight,behavior:smooth?'smooth':'auto'})
  // Starts at the newest line, and stays there unless the reader went up.
  const last=turns.at(-1)?.id,atEnd=useRef(true),seen=useRef(last)
  // What arrives while the conversation is open and in view has been seen. An email marked as unread by hand stays so.
  const since=useRef(talk.letters.at(-1)?.time??0),seeing=useRef(()=>{})
  seeing.current=()=>{
    if(old||!atEnd.current||!document.hasFocus())return
    const come=turns.filter(l=>l.time>since.current)
    if(!come.length)return
    since.current=come.at(-1)!.time
    markRead(come)
  }
  useEffect(()=>{
    const see=()=>seeing.current()
    see()
    addEventListener('focus',see)
    return ()=>removeEventListener('focus',see)
  },[last])
  useLayoutEffect(()=>{end()},[talk.key,topic])
  useLayoutEffect(()=>{
    if(seen.current===last)return
    seen.current=last
    if(atEnd.current||turns.at(-1)?.folder==='sent')end(true)
    else setFresh(n=>n+1)
  },[last])
  useEffect(()=>{if(pending)end(true)},[pending?.id])
  const many=!self&&talk.members.length>1,address=to??incoming?.address.toLowerCase()??talk.primary.address,member=talk.members.find(m=>m.address===address)??talk.primary
  const route=answerRoute(parent,talk,self?talk.primary.address:to),fake=!self&&!!parent&&!!impostorOf(parent)
  let day=''
  return <article className={clsx('tk-page is-talk',old&&'is-old')} data-page={id}>
    <header className="tk-letter-head">
      {(width==='phone'||width==='narrow')&&<Ib icon="ArrowLeft" size={width==='phone'?20:undefined} label={tr('Back')} tip={false} onClick={home} style={width==='narrow'?{margin:'0 6px 0 -14px'}:undefined}/>}
      <Face who={who} size={32} f={old?undefined:'talk-face'}/><h1 style={{marginLeft:12}}>{self?tr('Notes to self'):talk.name}</h1>
      {foreign&&<Ib icon="Language" className={originals?'is-on':undefined} label={originals?tr('Show translation'):tr('Show original')} aria-pressed={originals} onClick={()=>patchShown(wholeOf(talk.key),{raw:!originals})}/>}
      {!self&&<Ib icon="User" className={person?'is-on':undefined} label={tr('See contact')} aria-pressed={!!person} onClick={()=>view({person:!person})}/>}
      {live.some(canTick)&&<Ib icon="Check" label={tr('Finished')} hot="E" onClick={()=>tick(id)}/>}
      {filed&&<Ib icon="InboxArrowDown" label={tr('Put back')} hot="E" onClick={()=>putBack(talk.letters.filter(isDone).slice(-1).map(l=>l.id))}/>}
      {!self&&<Ib icon="EllipsisHorizontal" label={tr('More')} aria-expanded={more&&!old} data-more="" onClick={e=>moreMenu(e.currentTarget,id)}/>}
    </header>
    <div className="tk-scroll" ref={list} onScroll={e=>{const el=e.currentTarget;atEnd.current=el.scrollHeight-el.scrollTop-el.clientHeight<60;if(atEnd.current){if(fresh)setFresh(0);seeing.current()}}}>
      <div className="tk-letter-in" style={{gap:16}}>
        {latest&&<div className="tk-gist"><Octopus/><p>{latest}</p></div>}
        {topics.length>1&&<Seg style={{alignSelf:'flex-start',maxWidth:'100%'}} label={tr('Only one topic')} value={topic} onPick={t=>{setTopic(t);setLimit(batch)}} options={[{key:'',label:tr('Everything')},...topics.map(t=>({key:t,label:t}))]}/>}
        <div className="tk-talk">
          {hidden>0&&<div className="tk-older"><Btn tone="quiet" onClick={()=>setLimit(n=>n+batch)}>{hidden===1?tr('1 earlier email'):tr('{0} earlier emails',hidden)}</Btn></div>}
          {!hidden&&!topic&&!self&&<Older older={earlier} text/>}
          {turns.map(l=>{
            const word=dayHead(l.time,now),head=word!==day
            day=word
            return <Turn key={l.id} l={l} day={head?word:''} who={shortName(l.folder==='sent'?'':talk.members.length>1?partName(l.from,talk.name):talk.name)} originals={originals} hit={answering?.id===l.id} answer={self?undefined:()=>answer(l)}/>
          })}
          {pending&&outbox.includes(pending.id)&&<div className="tk-turn is-mine"><small>{tr('Just now')}</small><p>{pending.text}</p></div>}
        </div>
      </div>
    </div>
    {fresh>0&&<Btn className="tk-fresh" icon="ArrowDown" onClick={()=>{end(true);setFresh(0)}}>{fresh===1?tr('1 new line'):tr('{0} new lines',fresh)}</Btn>}
    {fake||route.deaf?<p className="tk-quick is-off"><Icon name="NoSymbol"/>{fake?tr('Do not answer this address'):tr('This address does not take answers')}</p>:
    <Quick key={id+(parent?.id||'')} box={id} parent={parent} to={route.to} aside={route.elsewhere&&tr('Your answer goes to {0}, not to the address this came from',route.elsewhere)} placeholder={self?tr('Note something for yourself'):answering?tr('Answer this line'):tr('Answer{0}',spacedEnd(many?partName(member.from||'',talk.name)||member.address.split('@')[0]:talk.name))}
      answering={answering&&{who:shortName(answering.from),text:splitQuote(answering.text)[0].replace(/\s+/g,' ').slice(0,120),shut:()=>answer(undefined)}}
      pick={many&&<button className="tk-person" type="button" style={{alignSelf:'center',padding:'0 8px 0 10px'}} onClick={e=>{e.preventDefault();choiceMenu(e.currentTarget,talk.members.map(m=>({value:m.address,label:m.address,sub:m.from})),address,setTo,268,tr('Send to which address'))}}>{address.split('@')[0]}<Icon name="ChevronDown" size={12}/></button>}/>}
  </article>
}
function Turn({l,day,who,originals,hit,answer}:{l:Letter,day:string,who:string,originals:boolean,hit:boolean,answer?:()=>void}){
  const {letter}=useDisplay(l,'chat',originals),mine=l.folder==='sent'||l.previous==='sent'||toSelf(l),text=spoken(splitQuote(letter.text)[0],l.from)
  const long=text.length>600||text.split('\n').length>14,at=clockOf(l.time)
  return <>{day&&<time>{day}</time>}<div className={clsx('tk-turn',mine&&'is-mine',hit&&'is-hit')}><small>{mine?at:who+' '+at}</small>
    <p>{text?<Line text={long?text.slice(0,420).trimEnd()+'…':text}/>:bareSubject(letter.subject)||tr('(no subject)')}{long&&<button className="tk-go tk-turn-all" type="button" onClick={()=>open(l.id)}>{tr('Read all of it')}</button>}</p>
    {answer&&!mine&&!!text&&<Ib icon="ArrowUturnLeft" className="tk-turn-do" label={tr('Answer this line')} onClick={answer}/>}</div></>
}
