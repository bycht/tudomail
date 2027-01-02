import {useEffect,useRef,useState} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import {bareSubject,type Letter} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib} from '../ui/parts.tsx'
import {Face,useWho} from '../ui/Face.tsx'
import {Octopus} from '../brand/Octopus.tsx'
import {Poster} from '../demo/Poster.tsx'
import {useData,useInbox} from '../store.ts'
import {mailProblem,useMail} from '../sync.ts'
import {useView} from '../view.ts'
import {useStage} from '../stage.ts'
import {home,openTalk} from '../nav.ts'
import {addToday,canTick,putBack,star,tick} from '../done.ts'
import {moreMenu} from '../menus.ts'
import {isDone,isPaper,talkFor} from '../lists.ts'
import {deskOf} from '../board.ts'
import {rowTime} from '../when.ts'
import {spaced,spacedEnd} from '../cards/words.ts'
import {sendsOnly} from '../recipients.ts'
import {flipQuoted,useShown} from './state.ts'
import {useDisplay} from './display.ts'
import {LanguageStrip,Note,Strips} from './Strips.tsx'
import {Paragraphs,splitQuote} from './Text.tsx'
import {Rich,useLayoutOf} from './Rich.tsx'
import {Clips,clipsOf} from './Clips.tsx'
import {Quick,usePending} from './Quick.tsx'
import {impostorOf} from '../impostor.ts'
import {reread,sourceOf,unread} from '../reread.ts'
import {useOnline} from '../banner.ts'
import {Broken} from '../ui/Guard.tsx'
import {toast} from '../toast.ts'

export function LetterPage({l,old}:{l:Letter,old?:boolean}){
  const box=useInbox(),now=useView(s=>s.now),width=useStage(s=>s.width),more=useView(s=>s.menu?.name===tr('More'))
  const marks=useData(s=>s.marks),shown=useShown(s=>s[l.id]),who=useWho(l),outbox=useMail(s=>s.outbox)
  const {letter,strip,words,collect,busy,raw}=useDisplay(l)
  const layout=useLayoutOf(l),[blank,setBlank]=useState<object>()
  useEffect(()=>setBlank(undefined),[l.id])
  const sent=l.folder==='sent'||l.previous==='sent',done=isDone(l),paper=isPaper(l),trashed=l.folder==='trash'
  const task=deskOf(box.letters,l.id,now),mine=sent&&!!l.authored
  const subject=bareSubject(letter.subject),phone=width==='phone',wordsOfSender=l.marks
  const talk=talkFor(box,l),talked=!sent&&talk&&!paper&&talk.letters.length>1?talk.letters.length:0
  const deaf=!sent&&sendsOnly(l.replyTo||l.address)
  const quick=!task&&!paper&&!sent&&!trashed&&!deaf&&!impostorOf(l)
  const [text,quotedText]=splitQuote(letter.text),quoted=l.quoted?.map(q=>({who:q.from+(q.time?' '+spaced(rowTime(q.time,now)):''),text:q.text}))??(quotedText?[{who:'',text:quotedText}]:[])
  const rich=layout&&layout!==blank&&!shown?.plain&&!(mine&&!raw)&&!(!trashed&&!sent&&impostorOf(l))
  // Answers that went out from here, and one that is on its way.
  const pending=usePending(s=>s[l.id]),past=!!l.how&&done,just=useRef('')
  // What was just written stays in sight. Later the line on top says it.
  useEffect(()=>{if(pending)just.current=l.id},[pending,l.id])
  const said=box.letters.filter(x=>x.folder==='sent'&&x.reference===l.id).sort((a,b)=>a.time-b.time).map(x=>({id:x.id,text:splitQuote(x.authored?.text??x.text)[0],at:now-x.time<60_000?tr('Just now'):rowTime(x.time,now)}))
  const turns=[...(past&&said.length===1&&!pending&&just.current!==l.id?[]:said),...(pending&&outbox.includes(pending.id)?[{id:pending.id,text:pending.text,at:tr('Just now')}]:[])]
  const files=clipsOf(l).length,fake=!trashed&&!sent&&!!impostorOf(l),locked=l.trouble==='locked',missing=unread(l)
  return <article className={clsx('tk-page',old&&'is-old')} data-page={l.id}>
    <header className="tk-letter-head">
      {phone&&<Ib icon="ArrowLeft" size={20} label={tr('Back')} tip={false} onClick={home}/>}
      {width==='narrow'&&<Ib icon="ArrowLeft" label={tr('Back')} tip={false} onClick={home} style={{margin:'0 6px 0 -14px'}}/>}
      <h1 className={subject?undefined:'is-faint'}>{subject||tr('(no subject)')}</h1>
      {!task&&!done&&!paper&&!sent&&!trashed&&!fake&&<Btn tone="quiet" icon="Plus" onClick={()=>addToday(l.id)}>{tr('Add to Today')}</Btn>}
      {!trashed&&<Ib icon="Star" className={l.star?'is-star':undefined} solid={l.star} label={tr('Star')} hot="S" aria-pressed={!!l.star} onClick={()=>star(l.id)}/>}
      {canTick(l)&&<Ib icon="Check" label={tr('Finished')} hot="E" onClick={()=>tick(l.id)}/>}
      {done&&<Ib icon="InboxArrowDown" label={tr('Put back')} hot="E" onClick={()=>putBack(l.id)}/>}
      <Ib icon="EllipsisHorizontal" label={tr('More')} aria-expanded={more&&!old} data-more="" onClick={e=>moreMenu(e.currentTarget,l.id)}/>
    </header>
    <div className="tk-scroll"><div className="tk-letter-in">
      {phone&&<h1>{subject||tr('(no subject)')}</h1>}
      <div className="tk-from"><Face who={sent?{...who,name:l.from,me:true,avatar:useData.getState().face}:who} size={40}/><p><b>{sent?l.to===l.address?tr('A note to yourself'):tr('{0}, to{1}',useData.getState().name||l.from,spacedEnd(who.name)):who.name}</b><span>{sent?l.to:l.address}</span></p>
        {!!talked&&<button className="tk-btn tk-pile" type="button" onClick={()=>openTalk(talk!.key)}>{talked===2?tr('2 emails with them'):tr('{0} emails with them',talked)}</button>}<time>{rowTime(l.time,now)}</time></div>
      {strip&&<LanguageStrip strip={strip}/>}
      <Strips l={l} old={old}/>
      {paper&&width!=='wide'&&!!l.points?.length&&<div className="tk-gist"><Octopus/><Points list={l.points}/></div>}
      {subject.length>34&&<p className="tk-long-subject">{subject}</p>}
      {locked?<Broken where="is-letter" icon="LockClosed" title={tr('This one is encrypted')} text={tr('It cannot be opened here. Save it and open it with a mail program that has your certificate.')}>{sourceOf(l)&&<Btn onClick={()=>void saveWhole(l)}>{tr('Save it')}</Btn>}</Broken>:
        missing?<Missing l={l}/>:rich?<Rich body={layout} words={words} marks={marks&&!raw?wordsOfSender:undefined} hasText={!!letter.text.trim()} collect={collect} onBlank={()=>setBlank(layout)} alone={!letter.text.trim()&&!task&&!done&&!sent&&!trashed?()=>addToday(l.id):undefined}/>:
        <div className={clsx('tk-body',busy&&'is-wait')}>{text.trim()?<Paragraphs text={text} marks={marks&&!raw?wordsOfSender:undefined} dead={fake}/>:
          <p className="is-faint">{files===1?tr('Nothing was written, there is only an attachment.'):files?tr('Nothing was written, there are only {0} attachments.',files):tr('There is no text in this email')}</p>}</div>}
      {!!l.pictures?.length&&!shown?.plain&&<div className="tk-pics" style={{maxWidth:420}}>{l.pictures.map(p=><span key={p} className="tk-pic" style={{padding:0}}><Poster name={p}/></span>)}</div>}
      {!rich&&!!quoted.length&&<div className="tk-quoted"><button className="tk-dots" type="button" aria-expanded={!!shown?.quoted} aria-label={shown?.quoted?tr('Hide the older emails'):tr('Show the older emails')} data-tip={shown?.quoted?tr('Hide the older emails'):tr('Show the older emails')} onClick={()=>flipQuoted(l.id)}><i/><i/><i/></button>
        {shown?.quoted&&<blockquote>{quoted.map((q,i)=><p key={i}>{q.who&&<small>{q.who}</small>}{q.text}</p>)}</blockquote>}</div>}
      {(!l.pictures?.length||shown?.plain)&&!locked&&<Clips l={l}/>}
      {!!turns.length&&<div className="tk-talk">{turns.map(t=><div key={t.id} className="tk-turn is-mine"><small>{t.at}</small><p>{t.text}</p></div>)}</div>}
    </div></div>
    {(deaf&&!task&&!paper&&!trashed||fake)&&<p className="tk-quick is-off"><Icon name="NoSymbol"/>{fake?tr('Do not answer this address'):tr('This address does not take answers')}</p>}
    {quick&&<Quick key={l.id} box={l.id} parent={l} placeholder={tr('Answer{0}',spacedEnd(who.name))}/>}
  </article>
}
async function saveWhole(l:Letter){
  const source=sourceOf(l)
  if(!source)return
  const result=await window.breeze!.mail.download({accountId:source.accountId!,uid:source.uid,validity:source.validity,sent:source.sent,index:-1,key:l.id+':-1'}).catch(()=>({error:'offline' as const}))
  if(result.error)toast.error(mailProblem(result.error))
  else toast(tr('Saved to Downloads'),{icon:'ArrowDownTray'})
}
const lines=[['38%'],['94%',1],['88%'],['62%'],['91%',1],['46%']] as const
/** Only the header arrived. The words are fetched now, and again once there is a connection. */
function Missing({l}:{l:Letter}){
  const online=useOnline(),[problem,set]=useState<string>(),[n,again]=useState(0)
  useEffect(()=>{
    let here=true
    set(undefined)
    if(!online){set('offline');return}
    void reread(l).then(error=>{if(here&&error)set(error)})
    return ()=>{here=false}
  },[l.id,online,n])
  return <>{problem&&<Note icon={problem==='offline'?'Wifi':'ExclamationTriangle'} text={problem==='offline'?tr('No connection, so the text has not arrived. It comes as soon as you are back online'):problem==='gone'?tr('The text never arrived, and the email is no longer in the mailbox'):tr('The text did not come through')}
      acts={problem==='gone'?[]:[[tr('Try again'),()=>{if(navigator.onLine)again(n+1);else toast(tr('Still no connection'),{icon:'Wifi'})}]]}/>}
    <div className="tk-wait-body" aria-busy={!problem}>{lines.map(([w,gap],i)=><i key={i} className={clsx('tk-bone',gap&&'is-gap')} style={{width:w}}/>)}</div></>
}
export function Points({list}:{list:string[]}){
  return <ol className="tk-points">{list.map((text,i)=><li key={i}><span className="tk-num is-off">{i+1}</span><span>{text}</span></li>)}</ol>
}
