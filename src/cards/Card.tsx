import {memo,useEffect,useLayoutEffect,useRef,type KeyboardEvent,type RefObject} from 'react'
import clsx from 'clsx'
import {language,tr} from '../i18n.ts'
import {minute} from '../model.ts'
import {shortName,type Task} from '../board.ts'
import {draftFor,heldReply,keepReply,sendReply} from './reply.ts'
import {finishCard} from '../done.ts'
import {open} from '../nav.ts'
import {laterMenu} from '../menus.ts'
import {addToCalendar,copyAndSay,copyText,hostOf,saveCalendar,visit} from '../links.ts'
import {toast} from '../toast.ts'
import {updateLetters,useData,useInbox} from '../store.ts'
import {look,setWriting,useView} from '../view.ts'
import {now as clock} from '../clock.ts'
import {inText,moment,weekdayOf} from '../when.ts'
import {afterimage,all,beat,carry,fade,flip,grow,moving,play,relax,roll,slide,snapshot,unfold,wordsOf,type Snapshot,type Words} from '../design/motion.ts'
import {Icon} from '../design/icons.tsx'
import {Badge,Btn,Ib,Seg,Spin} from '../ui/parts.tsx'
import {Face,useWho} from '../ui/Face.tsx'
import {Octopus} from '../brand/Octopus.tsx'
import {useReplyFlow} from '../replyFlow.ts'
import {foreignTo,writtenLabel} from '../translationCore.ts'
import {missingAttachment} from '../attachmentHint.ts'
import {pickFiles,readFiles,sizeOf} from '../outgoing.ts'
import {hasClock,momentOf} from './spec.ts'
import {linkFor} from './link.ts'
import {bodyOf,fileSize,gistOf,type Action,type Ctx} from './bodies.tsx'
import {setCard,useCards,type Away,type CardState} from './state.ts'
import {applySample,routeAway,unsubscribeFrom} from './effects.ts'
import {Doubtful,Marked} from './Doubtful.tsx'
import {spacedEnd} from './words.ts'

// One card: who wants what, the picture, and what can be done right here. A choice opens a
// reply that is already written. Going elsewhere leaves the card waiting for the result.
type Props={task:Task,docked?:boolean,flat?:boolean,scroll?:()=>HTMLElement|null|undefined}
export const Card=memo(function Card(props:Props){
  return props.task.doubt?<Doubtful {...props}/>:<Plain {...props}/>
})
type Shot={h:number,was:Snapshot,pick:string,phase:string,words:Words,reply?:number,foot?:number,heard?:number,past?:(host:HTMLElement,mute?:boolean)=>void}
const tail='.tk-foot, .tk-write, .tk-away, .tk-sure',tabs='.tk-foot > .tk-btn, .tk-write > .tk-seg:first-child > button'
const within=(query:string)=>(el:Element)=>el.querySelector<HTMLElement>(query)
const replyOf=within('.tk-reply'),footOf=within('.tk-reply > footer'),heardOf=within('.tk-reply > .tk-heard')
function Plain({task,docked,flat}:Props){
  const {id,letter:l,spec,kind}=task
  const box=useInbox(),s=useCards(c=>c[id])??heldReply(box,id),now=useView(v=>v.now),menu=useView(v=>v.menu)
  const root=useRef<HTMLElement>(null),shot=useRef<Shot>(undefined)
  const who=useWho(l),hold=menu?.owner===id
  // Size and places before a change, so the card grows from where it was.
  const keep=(patch:Partial<CardState>,still=false)=>{
    const el=root.current
    if(!still&&el){
      const phase=(patch.phase??s.phase)!==s.phase,words=(patch.pick??s.pick)!==s.pick
      shot.current={h:el.offsetHeight,was:snapshot(el),pick:s.pick,phase:s.phase,words:wordsOf(all(tabs,el)),
        reply:replyOf(el)?.offsetHeight,foot:footOf(el)?.getBoundingClientRect().y,heard:heardOf(el)?.offsetHeight,past:phase?afterimage(el.querySelector<HTMLElement>(tail)):words?afterimage(replyOf(el)):undefined}
    }
    setCard(id,patch)
  }
  useLayoutEffect(()=>{
    const el=root.current,w=shot.current
    shot.current=undefined
    if(!el||!w)return
    const reply=replyOf(el),opens=s.phase==='write'&&w.phase!=='write',shuts=s.phase!=='write'&&w.phase==='write'
    for(const part of [el,reply,heardOf(el)])relax(part)
    const tall=el.offsetHeight,foot=footOf(el)?.getBoundingClientRect().y
    grow(el,w.h,opens?beat.page:beat.move)
    flip(el,w.was,{pick:key=>key.startsWith('act-')})
    roll(el)
    if(opens){
      unfold(reply)
      const field=reply?.querySelector('textarea')
      if(field&&matchMedia('(hover: hover)').matches&&!el.querySelector('.tk-blk:focus')){field.focus({preventScroll:true});field.setSelectionRange(field.value.length,field.value.length)}
      // The whole reply stays in view.
      const list=el.closest<HTMLElement>('[data-scroll], .tk-aside')
      if(list){
        const a=list.getBoundingClientRect(),top=el.getBoundingClientRect().top,over=top+tall-a.bottom
        if(over>-8)slide(list,Math.min(over+20,top-a.top-44))
      }
    }else if(reply&&w.reply!==undefined){
      // Another answer in the same box: old words out, new words in, the buttons ride along.
      const heard=heardOf(el),by=w.reply-reply.offsetHeight
      if(heard&&w.heard!==undefined&&Math.abs(w.heard-heard.offsetHeight-by)<1)grow(heard,w.heard)
      else{
        grow(reply,w.reply)
        if(w.foot!==undefined&&foot!==undefined&&w.foot!==foot)play(footOf(el),[{transform:`translateY(${w.foot-foot}px)`},{transform:'none'}])
      }
      if(w.pick!==s.pick)for(const part of all(':scope > textarea, :scope > .tk-heard > span',reply))play(part,[{opacity:0},{opacity:1}],beat.move,{delay:60})
    }
    const now=opens||shuts?all(tabs,el).filter(b=>w.words.has(b.textContent||'')):[]
    if(now.length){
      const track=el.querySelector('.tk-write > .tk-seg:first-child')
      carry(w.words,now,opens?beat.page:beat.move)
      if(opens&&track)play(track,[{backgroundColor:'transparent'},{backgroundColor:getComputedStyle(track).backgroundColor}])
      if(shuts)fade(el.querySelector('.tk-foot > .tk-tools'))
    }
    w.past?.(el,!!now.length)
    if(s.pick!==w.pick)all('[data-sit]',el).forEach((seat,i)=>play(seat,[{transform:'translateY(-26px) scale(.7)',opacity:0},{transform:'none',opacity:1}],beat.pop,{delay:i*60}))
    if((s.phase==='away'||s.phase==='sure')&&w.phase!==s.phase)fade(el.querySelector('.tk-away, .tk-sure'),14,0)
  },[s])
  const copied=useRef<ReturnType<typeof setTimeout>>(undefined)
  const write=(pick:string,text:string,original?:string)=>{
    keep({phase:'write',pick,text,original,ai:true,bad:undefined,kept:undefined})
    setWriting(id,true)
  }
  const back=()=>{
    keep({phase:'ask',pick:'',bad:undefined,kept:!s.ai&&s.text.trim()?{pick:s.pick,text:s.text}:undefined})
    setWriting(id,false)
  }
  const finish:Ctx['finish']=(how,result)=>{setCard(id,{phase:'ask'});finishCard(id,how,{result})}
  const url=linkFor(l,spec)
  // A page that does not open leaves the card with the address instead of a dead button.
  const visitFor=(to:string,away:Away)=>void visit(to,true).then(ok=>keep(ok?{phase:'away',away}:{phase:'stuck',stuck:{what:'web',url:to,away}}))
  const site:Ctx['site']=(label,done,how,then)=>url?{label,icon:'ArrowTopRightOnSquare',go:()=>visitFor(url,{host:hostOf(url),done,how,then})}:{label:tr('Read the email'),icon:'Envelope',go:()=>open(id,look().tab)}
  const events=()=>{
    const rows=kind==='dates'?spec.rows!.filter(r=>momentOf(r.at)!==undefined).map(r=>({title:r.label,start:momentOf(r.at)!,allDay:!hasClock(r.at)})):[]
    const at=spec.start||spec.due
    return rows.length?rows:at?[{title:task.title,start:momentOf(at)!,end:momentOf(spec.end),allDay:!hasClock(at)}]:[]
  }
  const remind=l.remindAt!==undefined&&l.remindAt>clock()
  const saveAll=()=>{
    const list=events()
    void addToCalendar(list).then(ok=>{
      if(!ok){keep({phase:'stuck',stuck:{what:'calendar',days:list.length}});return}
      keep({phase:'ask',v:{...s.v,saved:list.map(()=>true)}})
      if(kind==='dates')setTimeout(()=>finish(tr('{0} days are in the calendar',list.length)),420)
    })
  }
  const ctx:Ctx={task,spec,l,s,v:s.v,now,box,keep,write,finish,site,
    set:(patch,still)=>keep({v:{...s.v,...patch}},still),
    copy:(key,label,text)=>{
      const on=s.v.copied===key
      return {label:on?tr('Copied'):label,icon:on?'Check':'Square2Stack',on,go:()=>{
        void copyText(text).then(ok=>{
          if(!ok){toast.error(tr('Couldn’t copy. Select it and press Ctrl C'));return}
          keep({v:{...s.v,copied:key}})
          clearTimeout(copied.current)
          copied.current=setTimeout(()=>{const c=useCards.getState()[id];if(c)setCard(id,{v:{...c.v,copied:undefined}})},1800)
        })
      }}
    },
    calendar:()=>{
      const on=!!s.v.saved?.[0]
      return {label:on?tr('Added'):tr('Calendar'),icon:on?'Check':'CalendarDays',on,go:()=>{
        void addToCalendar(events()).then(ok=>keep(ok?{v:{...s.v,saved:[true]}}:{phase:'stuck',stuck:{what:'calendar'}}))
      }}
    },
    bell:()=>({label:remind?remindWords(l.remindAt!,clock()):tr('Remind'),icon:remind?'Check':'Bell',on:remind,go:()=>{updateLetters([id],{remindAt:remind?undefined:nextMorning(clock())})}}),
    addFile:i=>void pickFiles(false).then(async list=>{
      const got=[...s.v.files||[]],{files:[file],big}=await readFiles(list,sizeOf(got.filter((_,k)=>k!==i)))
      if(big)toast.error(tr('“{0}” is {1}. One email holds 15 MB',big.name,fileSize(big.size)))
      if(!file)return
      got[i]=file
      keep({v:{...s.v,files:got},...(s.phase==='write'?{phase:'ask'}:{})})
    }),
    saveDay:i=>{
      const list=events(),on=s.v.saved?.[i]
      const done=(value:boolean)=>keep({v:{...s.v,saved:list.map((_,k)=>k===i?value:!!s.v.saved?.[k])}})
      if(on)done(false)
      else void addToCalendar([list[i]]).then(ok=>{if(ok)done(true);else keep({phase:'stuck',stuck:{what:'calendar'}})})
    },
    saveDays:()=>saveAll(),
    planAt:t=>{updateLetters([id],{later:t,putOff:clock()});toast(tr('Back {0}',inText(moment(t,clock()))),{icon:'Clock'})},
    apply:()=>{
      if(useData.getState().box==='demo')applySample(id,keep,finish)
      else if(url)visitFor(url,{host:hostOf(url),done:tr('Applied'),how:tr('applied')})
      else open(id,look().tab)
    },
    unsubscribe:()=>unsubscribeFrom(l,finish),
    route:()=>routeAway(l,finish),
  }
  const body=bodyOf(ctx),writing=s.phase==='write',replies=body.answers.filter(a=>a.key)
  const half=s.phase==='ask'&&s.kept
  const press=(a:Action)=>a.sure?()=>keep({phase:'sure',sure:a.sure}):a.go??(()=>write(a.key!,a.text||'',a.original))
  const answers:Action[]=task.dead?[{label:tr('OK'),go:()=>finish(tr('called off'))}]:half?[{label:tr('Keep writing'),icon:'PencilSquare',on:true,go:()=>{
    keep({phase:'write',pick:half.pick,text:half.text,original:undefined,ai:false,kept:undefined});setWriting(id,true)}},...body.answers]:body.answers
  const post=(text:string,authored:{text:string,language:string}|undefined)=>sendReply({task,letter:l,text,authored,how:body.how||tr('replied'),
    bell:s.bell,files:[...(s.v.files||[]).filter(f=>!!f)],typed:s.text})
  const since=task.dead||(half?tr('Half written: {0}…',half.text.replace(/\n+/g,' ').slice(0,language()==='en'?28:14)):task.since)
  const sure=body.answers.find(a=>a.sure&&a.sure.text===s.sure?.text),stuck=s.phase==='stuck'?s.stuck:undefined
  const tools=<span className="tk-tools">{!docked&&<Ib icon="Envelope" className="is-see" label={tr('Read the email')} hot="Enter" onClick={()=>open(id,look().tab)}/>}
    <Ib icon="Clock" label={tr('Later')} hot="H" aria-expanded={hold&&menu?.name===tr('Later')} onClick={e=>laterMenu(e.currentTarget,[id],id)}/>
    <Ib icon="Check" className="is-tick" label={tr('Finished')} hot="E" onClick={()=>finish(tr('ticked off by you'))}/></span>
  return <section className={clsx('tk-card',hold&&'is-up',task.dead&&'is-gone',stuck&&'is-safe')} data-kind={kind} ref={root}>
    <header className="tk-top">
      {!docked&&<button className="tk-hitbox" type="button" aria-label={tr('Read the email: {0}',task.title)} onClick={()=>open(id,look().tab)}/>}
      <span className="tk-who" data-f={flat?undefined:'who-'+id} data-fit=""><Face who={who} size={36}/><Badge kind={kind} cast={task.cast}/></span>
      <h2>{task.title}</h2><time className={task.soon&&!task.dead?'tk-soon':undefined}>{body.when||task.when}</time><p>{who.name}</p>
    </header>
    {stuck?<><p className="tk-since is-bad"><Icon name="ExclamationTriangle" size={14}/>{stuck.what==='web'?tr('The browser did not open{0}',spacedEnd(stuck.away.host)):tr('Not in the calendar, it did not answer')}</p>
      <p className="tk-quote"><Marked text={gistOf(l)} marks={l.marks}/></p>
      <footer className="tk-foot">{stuck.what==='web'?<><Btn onClick={()=>visitFor(stuck.url,stuck.away)}>{tr('Open again')}</Btn><Btn onClick={()=>void copyAndSay(stuck.url,tr('Copied the link')).then(()=>keep({phase:'away',away:stuck.away}))}>{tr('Copy the address')}</Btn></>:
        <><Btn onClick={saveAll}>{tr('Try again')}</Btn><Btn onClick={()=>void saveCalendar(events()).then(ok=>{if(ok){keep({phase:'ask'});toast(tr('Saved as a calendar file. Open it and it is in your calendar'),{icon:'CalendarDays'})}})}>{tr('Save as a file')}</Btn></>}{tools}</footer></>:<>
    {since&&<p className={clsx('tk-since',task.dead?'is-bad':half?'is-main':task.tint)}><Icon name={task.dead?'XCircle':half?'PencilSquare':'Clock'} size={14}/>{since}</p>}
    {body.figure}
    {s.phase==='ask'&&<footer className="tk-foot">
      {answers.map((a,i)=><Btn key={a.label} tone={a.bad?'bad':i===0&&task.soon&&!body.soft&&!task.dead?'pri':a.on?'on':undefined} icon={a.icon} disabled={a.off} onClick={press(a)}>{a.label}</Btn>)}
      {body.hint&&<span className="tk-sub">{body.hint}</span>}
      {tools}
    </footer>}
    {writing&&<ReplyBox task={task} s={s} keep={keep} back={back} post={post} clips={body.clips}
      given={replies.find(a=>a.key===s.pick)} tabs={replies.length>1&&!body.lone?replies:undefined} write={write} reasons={body.reasons}/>}
    {s.phase==='away'&&s.away&&<div className="tk-away"><Icon name="ArrowTopRightOnSquare"/><span>{tr('Opened {0}',s.away.host)}</span>
      <Btn tone="quiet" onClick={()=>keep({phase:'ask'})}>{tr('Not done')}</Btn><Btn tone="pri" onClick={()=>{
        const {how,then}=s.away!
        if(how&&!then)finish(how)
        else keep({phase:'ask',v:{...s.v,...then}})
      }}>{s.away.done}</Btn></div>}
    {s.phase==='busy'&&<div className="tk-away"><Spin/><span>{s.busy}</span></div>}
    {s.phase==='sure'&&s.sure&&<div className="tk-sure"><span>{s.sure.text}</span><Btn tone="quiet" onClick={()=>keep({phase:'ask'})}>{tr('Back')}</Btn>
      <Btn tone={s.sure.bad?'bad':'pri'} onClick={e=>{setCard(id,{phase:'ask'});sure?.go?.(e)}}>{s.sure.ok}</Btn></div>}</>}
  </section>
}
export function nextMorning(t:number){
  const d=new Date(t)
  if(d.getHours()>=5)d.setDate(d.getDate()+1)
  d.setHours(9,0,0,0)
  return +d
}
const remindWords=(t:number,now:number)=>t===nextMorning(now)?tr('tomorrow morning'):t-now<12*60*minute?moment(t,now):weekdayOf(t)

type BoxProps={task:Task,s:CardState,keep:(patch:Partial<CardState>,still?:boolean)=>void,back:()=>void,clips?:string
  post:(text:string,authored:{text:string,language:string}|undefined)=>void,given?:Action,tabs?:Action[],write:(pick:string,text:string,original?:string)=>void
  reasons?:{label:string,on:boolean,go:()=>void}[]}
/** The tabs stay while the answer under them changes, so the chosen one can slide. */
function ReplyBox({tabs,write,reasons,...rest}:BoxProps){
  const {s,back}=rest,send=useRef<()=>void>(undefined)
  const keys=(e:KeyboardEvent)=>{
    if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();send.current?.()}
    if(e.key==='Escape'){e.stopPropagation();back()}
  }
  return <div className="tk-write" onKeyDown={keys}>
    {tabs&&<Seg label={tr('How to reply')} full value={s.pick} onPick={key=>{const a=tabs.find(x=>x.key===key)!;write(a.key!,a.text||'',a.original)}} options={tabs.map(a=>({key:a.key!,label:a.label}))}/>}
    {reasons&&<div className="tk-line"><span className="tk-sub">{tr('because')}</span><Seg label={tr('Reason')} small value={reasons.find(r=>r.on)?.label} onPick={k=>reasons.find(r=>r.label===k)!.go()} options={reasons.map(r=>({key:r.label,label:r.label}))}/></div>}
    <Reply key={s.pick} send={send} {...rest}/>
  </div>
}
function Reply({task,s,keep,back,post,given,clips,send}:Omit<BoxProps,'tabs'|'write'|'reasons'>&{send:RefObject<(()=>void)|undefined>}){
  const {letter:l}=task,name=shortName(l.folder==='sent'?l.toName||l.to||'':l.from)
  const draft=draftFor(task,s.text,s)
  const flow=useReplyFlow(draft,l,false,{text:s.ai?s.text:given?.text||'',original:s.ai?s.original:given?.original})
  const empty=!s.text.trim(),off=empty||flow.blocked
  const go=()=>{if(off)return;clearTimeout(typed.current?.timer);typed.current=undefined;post(flow.outgoing.text,flow.authored)}
  useEffect(()=>{send.current=go})
  const files=(s.v.files||[]).filter(f=>!!f),loose=task.kind!=='files'
  // Typed words are saved a moment after the last key, and when the card closes before that.
  const typed=useRef<{text:string,timer:ReturnType<typeof setTimeout>}>(undefined)
  const store=()=>{const t=typed.current;if(!t)return;clearTimeout(t.timer);typed.current=undefined;if(useCards.getState()[task.id]?.phase==='write'||t.text)keepReply(task,t.text)}
  const type=(text:string)=>{clearTimeout(typed.current?.timer);typed.current={text,timer:setTimeout(store,700)};keep({text,ai:false},true)}
  useEffect(()=>store,[])
  const attach=()=>void pickFiles().then(async list=>{
    const {files:read,big}=await readFiles(list,sizeOf(s.v.files))
    if(big)toast.error(tr('“{0}” is {1}. One email holds 15 MB',big.name,fileSize(big.size)))
    if(read.length)keep({v:{...s.v,files:[...s.v.files||[],...read]}})
  })
  // The translation comes later than the box. It makes room for it instead of jumping.
  const box=useRef<HTMLDivElement>(null),last=useRef<{s:CardState,h:number,card:number}>(undefined)
  useLayoutEffect(()=>{
    const el=box.current,card=el?.closest<HTMLElement>('.tk-card'),was=last.current
    if(!el||!card)return
    if(was?.s===s&&(moving(el)||el.offsetHeight!==was.h)){
      const from=moving(el)?el.offsetHeight:was.h,around=moving(card)?card.offsetHeight:was.card
      relax(el)
      grow(card,around)
      grow(el,from)
    }
    last.current={s,h:el.offsetHeight,card:card.offsetHeight}
  },[s,flow.state,flow.heard])
  const wire=flow.language??foreignTo(flow.heard),words=wire?writtenLabel(wire):''
  return <div className={clsx('tk-reply',s.bad&&'is-bad')} ref={box}>
      <textarea rows={2} aria-label={tr('Your reply')} value={s.text} maxLength={60000} onChange={e=>type(e.target.value)}/>
      {(clips||loose&&files.length>0)&&<p className="tk-help"><Icon name="PaperClip" size={14}/>{clips||tr('{0} attachments, {1}',files.length,fileSize(sizeOf(files)))}</p>}
      {loose&&!files.length&&missingAttachment(draft)&&<p className="tk-help"><Icon name="PaperClip" size={14}/>{tr('You mention an attachment, none is added yet')}</p>}
      {(flow.state==='ready'||flow.state==='busy'||flow.state==='later')&&<div className="tk-heard"><small>{words?tr('What {0} gets, in {1}',name,words):tr('What {0} gets',name)}</small>
        <span>{flow.state==='ready'?flow.heard:flow.state==='later'?tr('Your edit is translated again before it goes'):tr('Translating')}</span></div>}
      {(flow.state==='bad'||flow.state==='choose')&&<div className="tk-heard"><small>{tr('Not translated')}</small><span>{tr('What you wrote is still here')}<button className="tk-link" type="button" onClick={flow.retry}>{tr('Try again')}</button>
        <button className="tk-link" type="button" onClick={()=>post(s.text,undefined)}>{tr('Send as written')}</button></span></div>}
      {s.bad&&<p className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{s.bad}</p>}
      <footer>{s.ai&&<span className="tk-ai"><Octopus/>{tr('Drafted by AI')}</span>}
        {loose&&<Ib icon="PaperClip" label={tr('Attach')} onClick={attach}/>}
        <Ib icon="Bell" className={s.bell?'is-on':undefined} label={tr('Remind me without an answer')} tip={s.bell?tr('Reminds you after 3 days without an answer'):tr('Remind me without an answer')} aria-pressed={s.bell} onClick={()=>keep({bell:!s.bell},true)}/>
        <span className="tk-grow"/><Btn tone="quiet" onClick={back}>{tr('Cancel')}</Btn><Btn tone="pri" icon="PaperAirplane" disabled={off} onClick={go}>{s.bad?tr('Send again'):tr('Send')}</Btn></footer>
    </div>
}
