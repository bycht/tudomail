import {useEffect,useLayoutEffect,useRef,useState,type ClipboardEvent,type DragEvent,type KeyboardEvent} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {Draft} from '../model.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Bone,Btn,Ib,Spin} from '../ui/parts.tsx'
import {Face} from '../ui/Face.tsx'
import {Octopus} from '../brand/Octopus.tsx'
import {beat,fade,leave,play} from '../design/motion.ts'
import {dropDraft,inbox,retryStorage,saveDraft,useDemo,useInbox,useStorage} from '../store.ts'
import {closePen,openPen,setWriting,useView,view,type Pen} from '../view.ts'
import {anchor,choiceMenu,moments,openMenu} from '../menus.ts'
import {isPhone} from '../stage.ts'
import {isAddress,sendsOnly} from '../recipients.ts'
import {senderFor,sendingAddresses} from '../mailAccounts.ts'
import {mailboxesOf,useMailboxes} from '../mailboxes.ts'
import {mailProblem,useMail} from '../sync.ts'
import {exitFor,openInMailApp,pickFiles,readFiles,sizeOf,type TooBig} from '../outgoing.ts'
import {queueDelivery,takeBack} from '../delivery.ts'
import {missingAttachment} from '../attachmentHint.ts'
import {useReplyFlow} from '../replyFlow.ts'
import {foreignTo,languageLabel,writtenLabel} from '../translationCore.ts'
import {rewriteText,translationConnected} from '../translation.ts'
import {shortName} from '../board.ts'
import {clockOf,inText,moment} from '../when.ts'
import {now} from '../clock.ts'
import {go} from '../nav.ts'
import {toast} from '../toast.ts'
import {fileSize} from '../cards/bodies.tsx'
import {cardSpec} from '../cards/older.ts'
import {spacedEnd} from '../cards/words.ts'
import {matchPeople,personOf,split} from './people.ts'
import {onShut} from './shut.ts'

// Writing. The panel stays beside the mail, every change is kept, and closing it makes a draft.
export function PenPanel(){
  const pen=useView(s=>s.pen)
  return pen?<Panel key={pen.draft.id} pen={pen}/>:null
}
type Field='to'|'cc'|'bcc'
type Fixed={was:string,did:string}
const limit=10
function Panel({pen}:{pen:Pen}){
  const box=useInbox(),demo=useDemo(),accounts=useMail(s=>s.accounts),status=useMail(s=>s.status),storage=useStorage(s=>s.failed),menu=useView(s=>s.menu?.name)
  const parent=pen.draft.parent?box.letters.find(l=>l.id===pen.draft.parent):undefined
  const [draft,set]=useState(pen.draft),latest=useRef(draft),root=useRef<HTMLElement>(null),field=useRef<HTMLTextAreaElement>(null)
  const [typing,type]=useState<Record<Field,string>>({to:'',cc:'',bcc:''}),[copies,openCopies]=useState(!!(draft.cc||draft.bcc)),[composing,compose]=useState(false)
  const [back,setBack]=useState(pen.partial||[]),[big,setBig]=useState<TooBig>(),[lost,setLost]=useState<string[]>([]),[over,setOver]=useState(false),[fixed,setFixed]=useState<Fixed>(),[fixing,setFixing]=useState<'busy'|'bad'>(),again=useRef<()=>void>(undefined)
  const boxes=useMailboxes(),exit=exitFor(draft,parent),sender=demo?undefined:senderFor(draft,parent,accounts)
  const flow=useReplyFlow(draft,parent,composing),files=draft.files||[]
  const put=(patch:Partial<Draft>)=>{
    const next={...latest.current,...patch}
    if('to' in patch||'cc' in patch||'bcc' in patch)delete next.replyLanguage
    if(next.failed&&!('failed' in patch))delete next.failed
    latest.current=next
    set(next)
    saveDraft(next)
  }
  useEffect(()=>{
    if(draft.parent)setWriting(draft.parent,true)
    return ()=>{if(draft.parent)setWriting(draft.parent,false)}
  },[])
  useLayoutEffect(()=>{
    play(root.current,isPhone()?[{transform:'translateY(100%)'},{transform:'none'}]:[{transform:'translateX(60px)',opacity:0},{transform:'none',opacity:1}],beat.page)
    const el=draft.to?field.current:root.current!.querySelector<HTMLInputElement>('.tk-to input')
    el?.focus({preventScroll:true})
    if(el===field.current&&el)el.setSelectionRange(draft.parent?0:el.value.length,draft.parent?0:el.value.length)
  },[])

  // ---- people ----
  const people={to:split(draft.to),cc:split(draft.cc),bcc:split(draft.bcc)},everyone=[...people.to,...people.cc,...people.bcc]
  const match=matchPeople(box,typing.to,everyone),broken=everyone.find(a=>!isAddress(a)),silent=everyone.find(a=>isAddress(a)&&sendsOnly(a))
  const add=(key:Field,value:string)=>{
    const list=value.split(/[,;，；\s]+/).map(s=>s.replace(/^.*<|>.*$/g,'').trim()).filter(Boolean).filter(a=>!everyone.some(e=>e.toLowerCase()===a.toLowerCase()))
    type(t=>({...t,[key]:''}))
    if(list.length)put({[key]:[...people[key],...list].join(', ')})
  }
  const cut=(key:Field,value:string)=>{put({[key]:people[key].filter(a=>a!==value).join(', ')});setBack(list=>list.filter(a=>a!==value))}
  const keys=(key:Field)=>(e:KeyboardEvent)=>{
    if(e.nativeEvent.isComposing)return
    const value=typing[key].trim(),hit=key==='to'?match[0]:matchPeople(box,value,everyone)[0]
    if((e.key==='Enter'||e.key===','||e.key==='，'||e.key===';'||e.key==='Tab'&&value)&&value){e.preventDefault();add(key,hit&&!value.includes('@')?hit.address:hit?.address.startsWith(value.toLowerCase())?hit.address:value)}
    else if(e.key==='Enter')e.preventDefault()
    else if(e.key==='Backspace'&&!typing[key]&&people[key].length)cut(key,people[key].at(-1)!)
  }
  const line=(key:Field,label:string,last?:React.ReactNode)=><div className="tk-compose-row" style={key==='to'?{zIndex:3}:undefined}><span>{label}</span><div className="tk-to">{people[key].map(a=>{
    const known=personOf(box,a),bad=!isAddress(a)||back.includes(a)
    return <span key={a} className={clsx('tk-person',bad&&'is-bad')} title={a}><Face who={known?.who??{name:a,address:isAddress(a)?a:undefined}} size={18}/>{known?.name??a}<button type="button" aria-label={tr('Remove {0}',known?.name??a)} onClick={()=>cut(key,a)}><Icon name="XMark" size={12}/></button></span>
  })}<input type="text" value={typing[key]} placeholder={key==='to'&&!people.to.length?tr('Name or address'):undefined} aria-label={label} autoComplete="off" spellCheck={false} onChange={e=>type(t=>({...t,[key]:e.target.value}))} onKeyDown={keys(key)}
    onPaste={(e:ClipboardEvent<HTMLInputElement>)=>{const text=e.clipboardData.getData('text');if(/@.*[,;，；\n]/.test(text)){e.preventDefault();add(key,text)}}} onBlur={()=>{if(typing[key].includes('@'))add(key,typing[key])}}/></div>{last}
    {key==='to'&&!!match.length&&<div className="tk-pop tk-menu tk-match" role="listbox">{match.map((p,i)=><button key={p.address} className="tk-mi" type="button" role="option" aria-selected={i===0} onMouseDown={e=>e.preventDefault()} onClick={()=>add('to',p.address)}><Face who={p.who} size={24}/><span>{p.name}</span><small>{p.address}</small></button>)}</div>}</div>

  // ---- from ----
  const owner=sender&&accounts.find(a=>a.id===sender.id||a.aliases?.some(x=>x.id===sender.id)),from=demo?boxes[0]?.label:boxes.find(b=>b.id===owner?.id)?.label||sender?.email
  const wrong=owner&&status[owner.id]?.error,blocked=wrong==='login'
  const fromMenu=(el:Element)=>openMenu(el,[...(demo?mailboxesOf(true,[],{},{}).map((b,i)=>({label:b.email,sub:b.label,on:i===0,go:()=>{}})):sendingAddresses(accounts).map(a=>{
    const mine=accounts.find(x=>x.id===a.id||x.aliases?.some(y=>y.id===a.id))!,label=boxes.find(b=>b.id===mine.id)?.label||''
    return {label:a.email,sub:mine.id===a.id?label:tr('{0}, alias',label),on:a.id===sender?.id,go:()=>put({accountId:a.id})}
  })),{rule:true as const},{label:tr('Add an address to send from'),icon:'Plus',go:()=>view(accounts.length?{settings:'box',join:undefined}:{join:{}})}],{width:288,name:tr('Which mailbox sends it')})

  // ---- files ----
  const attach=async(list:File[])=>{
    setBig(undefined)
    const {files:read,big:tooBig,failed}=await readFiles(list.slice(0,limit-files.length),sizeOf(latest.current.files))
    if(tooBig)setBig(tooBig)
    if(failed)setLost(list=>[...list.filter(n=>n!==failed),failed])
    if(read.length)put({files:[...latest.current.files||[],...read]})
  }
  const choose=()=>void pickFiles().then(list=>{if(list.length)void attach(list)})
  const findAgain=(name:string)=>void pickFiles(false).then(list=>{if(list.length){setLost(l=>l.filter(n=>n!==name));void attach(list)}})
  const dropped=(e:DragEvent)=>{
    if(!e.dataTransfer.types.includes('Files'))return
    e.preventDefault()
    e.stopPropagation()
    setOver(e.type==='dragover'||e.type==='dragenter')
    if(e.type==='drop')void attach([...e.dataTransfer.files])
  }

  // ---- leaving ----
  const filled=!!(draft.text.trim()||draft.subject.trim()||draft.to.trim()||files.length)
  const gone=(then:()=>void)=>{
    const el=root.current
    void leave(el,isPhone()?[{transform:'none'},{transform:'translateY(100%)'}]:[{transform:'none',opacity:1},{transform:'translateX(40px)',opacity:0}]).then(()=>{closePen();then()})
  }
  const shut=()=>{
    const d=latest.current,keep=inbox().drafts.some(x=>x.id===d.id)&&(d.text.trim()||d.subject&&!d.parent||d.files?.length)
    if(!keep)dropDraft(d.id)
    gone(()=>{if(keep)toast(tr('Kept as a draft'),{icon:'DocumentText',action:{label:tr('Keep writing'),onClick:()=>openPen(d)}})})
  }
  useEffect(()=>onShut('pen',shut))
  const toss=()=>{
    const d=latest.current
    dropDraft(d.id)
    gone(()=>{if(filled)toast(tr('Threw away a draft'),{icon:'Trash',undo:()=>{saveDraft(d);openPen(d)}})})
  }

  // ---- sending ----
  const off=!!lost.length||!people.to.length&&!people.cc.length&&!people.bcc.length||!!broken||!draft.text.trim()&&!files.length||blocked||flow.blocked||exit.way==='stuck'
  const first=everyone[0]||'',name=personOf(box,first)?.name??first.split('@')[0],whom=everyone.length>1?tr('{0} and {1} others',name,everyone.length-1):name
  const post=(when?:number)=>{
    if(off)return
    const d={...latest.current,text:latest.current.text.trimEnd()},out={...flow.outgoing,text:flow.outgoing.text.trimEnd(),files:d.files,followDays:d.followDays}
    const said=()=>{
      if(when===undefined)return
      saveDraft({...d,sendAt:when,failed:undefined,...(flow.authored?{authored:{wire:out.text,language:flow.authored.language}}:{authored:undefined})})
      toast(tr('Goes to{0}, {1}',spacedEnd(whom),inText(moment(when,now()))),{icon:'PaperAirplane',undo:()=>{saveDraft({...d,sendAt:undefined});openPen({...d,sendAt:undefined})}})
    }
    if(when!==undefined){gone(said);return}
    if(exit.way==='app'){void openInMailApp(out).then(ok=>{if(ok)shut()});return}
    const mail=exit.way==='mail'?exit:undefined
    gone(()=>{
      const undo=()=>{if(!takeBack(d.id))toast(tr('Too late to take back, it has been sent'),{icon:'PaperAirplane'})}
      void queueDelivery(out,parent,()=>{},mail?.sender,mail?.owner,flow.authored,{how:parent?d.text.trim().replace(/\s+/g,' ').slice(0,40):undefined})
      toast(tr('Sent to{0}',spacedEnd(whom)),{icon:'PaperAirplane',undo})
    })
  }
  const timer=(el:Element)=>{
    const at=anchor(el)
    openMenu(el,[...moments().map(({label,time})=>({label,sub:clockOf(time),go:()=>post(time)})),{rule:true as const},{label:tr('Pick a time'),icon:'CalendarDays',go:()=>view({menu:undefined,popup:{kind:'when',at,title:tr('Send at a time'),ok:tr('Set it'),go:post}})}],{width:184,name:tr('Send at a time')})
  }

  // ---- help from the assistant ----
  const rewrite=async(style:'short'|'kind'|'en',did:string)=>{
    const was=latest.current.text
    if(!demo&&!translationConnected()){view({ai:true});return}
    again.current=()=>void rewrite(style,did)
    setFixing('busy')
    try{
      const text=await rewriteText(was,style)
      if(latest.current.text!==was)return
      put({text})
      setFixed(f=>({was:f?.was??was,did}))
      setFixing(undefined)
      fade(field.current)
    }catch(e){
      if(e instanceof Error&&e.message==='sample'){setFixing(undefined);toast(tr('The sample has no AI. Connect yours to have it rewritten'),{icon:'Sparkles',action:{label:tr('Connect'),onClick:()=>view({ai:true})}})}
      else setFixing('bad')
    }
  }
  const spec=parent&&parent.folder!=='sent'?cardSpec(parent):undefined
  const ideas=(spec?.answers?.map(a=>({label:a.label,text:a.text}))??parent?.suggestions?.map((text,i)=>({label:[tr('See you then'),tr('Another time'),tr('Can’t make it')][i]||text,text}))??[]).slice(0,3)
  const plain=draft.text.trim(),ideal=!!ideas.length&&(!plain||ideas.some(i=>i.text===plain))

  const notes:{icon:IconName,text:string,tone?:string,acts?:[string,()=>void][]}[]=[]
  if(blocked)notes.push({icon:'Key',tone:'is-bad',text:tr('The password of {0} no longer works, so nothing can be sent',from||''),acts:[...(sendingAddresses(accounts).length>1?[[tr('Use another'),()=>{const other=sendingAddresses(accounts).find(a=>a.id!==sender?.id);if(other)put({accountId:other.id})}] as [string,()=>void]]:[]),[tr('Enter it again'),()=>view({join:{id:owner!.id,why:'login'}})]]})
  if(back.length)notes.push({icon:'ExclamationTriangle',tone:'is-bad',text:tr('Some people got it. {0} was sent back, fix the address and send again',back.map(a=>personOf(box,a)?.name??a).join(', '))})
  else if(draft.failed)notes.push({icon:'ExclamationTriangle',tone:'is-bad',text:draft.failed,...(draft.failed===mailProblem('uncertain')?{acts:[[tr('Take a look'),()=>{shut();go('sent')}]] as [string,()=>void][]}:{})})
  if(big)notes.push({icon:'PaperClip',tone:'is-bad',text:tr('“{0}” is {1}. One email holds 15 MB',big.name,fileSize(big.size)),acts:[[tr('OK'),()=>setBig(undefined)]]})
  if(storage)notes.push({icon:'ExclamationTriangle',tone:'is-bad',text:tr('The draft is not saved. Keep this window open'),acts:[[tr('Save again'),()=>void retryStorage()]]})
  if(fixing==='bad')notes.push({icon:'Sparkles',tone:'is-plain',text:tr('It could not be rewritten. What you wrote is all here'),acts:[[tr('Try again'),()=>again.current?.()]]})
  if(fixed)notes.push({icon:'Sparkles',tone:'is-plain',text:fixed.did,acts:[[tr('Undo that'),()=>{put({text:fixed.was});setFixed(undefined)}]]})
  if(missingAttachment(draft)&&exit.way!=='app')notes.push({icon:'PaperClip',text:tr('You mention an attachment, none is added yet'),acts:[[tr('Attach'),choose]]})
  if(silent&&!broken)notes.push({icon:'NoSymbol',text:tr('{0} does not take answers',silent)})
  const wire=flow.language??foreignTo(flow.heard),reader=shortName(name)
  const languages=(el:Element)=>choiceMenu(el,[...['en','ja','ko','fr'].map(code=>({value:code,label:languageLabel(code),sub:code===flow.follow?tr('like their email'):''})),{value:'raw',label:tr('Don’t translate')}],flow.mode==='raw'?'raw':flow.language,code=>put({replyLanguage:code}),200,tr('Which language it goes out in'))
  return <section className="tk-compose tk-pen" role="dialog" aria-label={tr('Write')} ref={root} onDragEnter={dropped} onDragOver={dropped} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver(false)}} onDrop={dropped}
    onKeyDown={e=>{if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing){e.preventDefault();post()}}}>
    <header><span>{parent&&!draft.subject.startsWith('Fwd')?tr('Answer'):tr('Write')}</span>{!!from&&<button className="tk-btn is-quiet is-s" type="button" aria-expanded={menu===tr('Which mailbox sends it')} aria-label={tr('Which mailbox sends it')} onClick={e=>fromMenu(e.currentTarget)}><span>{tr('From “{0}”',from)}</span><Icon name="ChevronDown" size={12}/></button>}
      <Ib icon="Trash" label={tr('Throw away')} onClick={toss}/><Ib icon="XMark" label={tr('Close and keep as a draft')} tip={tr('Keep as a draft')} hot="Esc" onClick={shut}/></header>
    {line('to',tr('To'),!copies&&exit.way!=='app'&&<button className="tk-link tk-dim" type="button" onClick={()=>openCopies(true)}>{tr('Cc')}</button>)}
    {broken&&<p className="tk-help is-bad" style={{margin:'6px 20px 0 76px'}}><Icon name="ExclamationTriangle" size={14}/>{broken.includes('@')?tr('“{0}” is missing its second half',broken):tr('“{0}” is not an address, and nobody here has that name',broken)}</p>}
    {copies&&line('cc',tr('Cc'))}{copies&&line('bcc',tr('Bcc'))}
    <div className="tk-compose-row"><span>{tr('Subject')}</span><input type="text" value={draft.subject} maxLength={320} aria-label={tr('Subject')} onChange={e=>put({subject:e.target.value})}/></div>
    {ideal&&<div className="tk-sug" role="group" aria-label={tr('Three answers drafted by AI')}><Octopus/>{ideas.map(i=><button key={i.label} type="button" aria-pressed={plain===i.text} onClick={()=>{put({text:i.text});field.current?.focus()}}>{i.label}</button>)}</div>}
    <textarea ref={field} value={draft.text} placeholder={tr('Write something')} aria-label={tr('Text')} maxLength={65000} onChange={e=>{put({text:e.target.value});if(fixed)setFixed(undefined)}} onCompositionStart={()=>compose(true)} onCompositionEnd={()=>compose(false)}/>
    {!!(files.length||lost.length)&&<div className="tk-pen-clips"><div className="tk-clips">{lost.map(name=><span key={'lost-'+name} className="tk-clip is-bad"><button className="tk-hitbox" type="button" aria-label={tr('Choose {0} again',name)} onClick={()=>findAgain(name)}/><span className="tk-doc"><Icon name="DocumentText"/></span>
      <span><b title={name}>{name}</b><small>{tr('Not found. Click to choose it again')}</small></span><Ib icon="XMark" size={14} label={tr('Remove {0}',name)} tip={false} style={{marginRight:-8}} onClick={()=>setLost(l=>l.filter(n=>n!==name))}/></span>)}{files.map((f,i)=><span key={i} className="tk-clip"><span className="tk-doc"><Icon name={/\.(?:png|jpe?g|gif|webp|heic)$/i.test(f.name)?'Photo':'DocumentText'}/></span><span><b title={f.name}>{f.name}</b><small>{fileSize(f.bytes.byteLength)}</small></span>
      <Ib icon="XMark" size={14} label={tr('Remove {0}',f.name)} tip={false} style={{marginRight:-8}} onClick={()=>put({files:files.filter((_,k)=>k!==i)})}/></span>)}</div>{files.length>1&&<p className="tk-sub">{tr('{0} in total, 15 MB at most',fileSize(sizeOf(files)))}</p>}</div>}
    {notes.slice(0,2).map(n=><div key={n.text} className={clsx('tk-note',n.tone)} style={{margin:'0 12px 6px'}}><Icon name={n.icon}/><span>{n.text}</span>{n.acts?.map(([label,run])=><Btn key={label} size="s" onClick={run}>{label}</Btn>)}</div>)}
    {flow.state!=='plain'&&<div className="tk-heard" style={{margin:'0 20px 4px'}}><small className="tk-line"><button className="tk-line tk-heard-by" type="button" aria-expanded={menu===tr('Which language it goes out in')} onClick={e=>languages(e.currentTarget)}>{wire?tr('What {0} gets, in {1}',reader,writtenLabel(wire)):tr('What {0} gets',reader)}<Icon name="ChevronDown" size={12}/></button>{flow.state==='busy'&&<Spin/>}</small>
      {flow.state==='ready'?<span style={{whiteSpace:'pre-line'}}>{flow.heard}</span>:flow.state==='later'?<span>{tr('Translated once you stop typing')}</span>:flow.state==='busy'?<><Bone w="92%" style={{margin:'5px 0'}}/><Bone w="48%" style={{margin:'4px 0 5px'}}/></>:
        flow.state==='choose'?<span className="tk-line"><span>{tr('Pick the language they read')}</span></span>:<span className="tk-line"><span className="tk-soon">{tr('Not translated. What you wrote is still here')}</span><span className="tk-grow"/><button className="tk-link" type="button" onClick={flow.retry}>{tr('Try again')}</button><button className="tk-link" type="button" onClick={()=>put({replyLanguage:'raw'})}>{tr('Send as written')}</button></span>}</div>}
    {flow.state==='plain'&&draft.replyLanguage==='raw'&&!!parent&&!!plain&&<button className="tk-line tk-heard-by tk-sub" type="button" onClick={e=>languages(e.currentTarget)} style={{margin:'0 20px 6px'}}><Icon name="Language" size={14}/>{tr('Goes out as written, not translated')}<Icon name="ChevronDown" size={12}/></button>}
    <footer><Btn tone="quiet" icon="Sparkles" aria-expanded={menu===tr('Rewrite')} disabled={!plain||fixing==='busy'} onClick={e=>openMenu(e.currentTarget,[{label:tr('Shorter'),go:()=>void rewrite('short',tr('AI made it shorter'))},{label:tr('Kinder'),go:()=>void rewrite('kind',tr('AI made it kinder'))},{label:tr('In English'),go:()=>void rewrite('en',tr('AI put it into English'))}],{width:152,name:tr('Rewrite')})}>{fixing==='busy'?tr('Rewriting'):tr('Rewrite')}</Btn>
      {exit.way!=='app'&&<><Ib icon="PaperClip" label={tr('Attach')} disabled={files.length>=limit} onClick={choose}/><Ib icon="Bell" className={draft.followDays?'is-on':undefined} aria-pressed={!!draft.followDays} label={tr('Remind me without an answer')} tip={draft.followDays?draft.followDays===1?tr('Reminds you after 1 day'):tr('Reminds you after {0} days',draft.followDays):undefined}
        onClick={e=>choiceMenu(e.currentTarget,[{value:0,label:tr('No reminder')},...([1,3,7] as const).map(n=>({value:n,label:n===1?tr('After 1 day without an answer'):tr('After {0} days without an answer',n)}))],draft.followDays||0,n=>put({followDays:(n||undefined) as Draft['followDays']}),184,tr('Reminder'))}/></>}
      <span className="tk-grow"/>{exit.way!=='app'&&<Ib icon="Clock" label={tr('Send at a time')} disabled={off} onClick={e=>timer(e.currentTarget)}/>}
      <Btn tone="pri" icon={exit.way==='app'?'ArrowTopRightOnSquare':'PaperAirplane'} disabled={off} onClick={()=>post()}>{exit.way==='app'?tr('Open in your mail program'):tr('Send')}</Btn></footer>
    {over&&<div className="tk-pen-drop"><Icon name="PaperClip" size={22}/><b>{tr('Let go to attach')}</b><span>{tr('At most 10 files, 15 MB together')}</span></div>}
  </section>
}
