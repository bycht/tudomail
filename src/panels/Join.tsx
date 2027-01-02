import {useEffect,useRef,useState} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib,Mark,Spin,Switch} from '../ui/parts.tsx'
import {serviceMark} from '../ui/Face.tsx'
import {Linked} from '../ui/Linked.tsx'
import {play} from '../design/motion.ts'
import {detectService,needsMicrosoftLogin,services,type MailProblem,type Service} from '../mailAccounts.ts'
import {titleOf} from '../mailboxes.ts'
import {isAddress} from '../recipients.ts'
import {mailProblem,saveAccount,saveAlias,useMail} from '../sync.ts'
import {pref,useAI,useData,useOwnName} from '../store.ts'
import {useView,view,type Join} from '../view.ts'
import {choiceMenu} from '../menus.ts'
import {closeOver} from '../stage.ts'
import {go,showSample} from '../nav.ts'
import {visit} from '../links.ts'
import {toast} from '../toast.ts'
import {spacedEnd} from '../cards/words.ts'
import {Over} from './Over.tsx'
import {onShut} from './shut.ts'

// Connecting a mailbox: pick where it is, fill in two fields, watch the three checks.
type Kind=Service|'self'
type Step='pick'|'more'|'outlook'|'form'|'done'
const others:(keyof typeof services)[]=['tencent','alibaba','feishu','business','fastmail','zoho']
const serviceOf=(host:string):Kind=>(Object.keys(services) as (keyof typeof services)[]).find(k=>services[k].imapHost===host)??'self'
const shut=()=>closeOver('join',()=>view({join:undefined}))
export function JoinBox(){
  const join=useView(s=>s.join)
  return join?<Box key={(join.id||'')+(join.why||'')} join={join}/>:null
}
function Box({join}:{join:Join}){
  const accounts=useMail(s=>s.accounts),old=accounts.find(a=>a.id===join.id),demo=useData(s=>s.box==='demo'),profile=useOwnName(),connected=useAI(s=>!!s.account.provider)
  const [step,go]=useState<Step>(old||join.service?'form':'pick'),[kind,choose]=useState<Kind>(old?serviceOf(old.imapHost):(join.service as Kind)||'custom')
  const [address,setAddress]=useState(old?.email||join.address||''),[password,setPassword]=useState(''),[login,setLogin]=useState(old&&old.login!==old.email?old.login:'')
  const [imap,setImap]=useState(old?.imapHost||''),[smtp,setSmtp]=useState(old?.smtpHost||''),[imapPort,setImapPort]=useState<993|143>(old?.imapPort||993),[smtpPort,setSmtpPort]=useState<465|587>(old?.smtpPort||465)
  const [two,setTwo]=useState(!!old?.separatePassword),[smtpLogin,setSmtpLogin]=useState(old?.separatePassword?old.smtpLogin:''),[smtpPassword,setSmtpPassword]=useState('')
  const [open,setOpen]=useState(!!old&&join.why!=='login'),[finding,find]=useState(false),[at,setAt]=useState<number>(),[problem,setProblem]=useState<{at:-2|-1|0|1|2,text:string}>(),busy=at!==undefined&&!problem
  const field=useRef<HTMLSpanElement>(null),turn=useRef(0),timers=useRef<ReturnType<typeof setTimeout>[]>([])
  const known=kind!=='custom'&&kind!=='self'?services[kind]:undefined,own=kind==='custom'||kind==='self',domain=address.trim().toLowerCase().split('@')[1]||''
  const host=imap||known?.imapHost||'',out=smtp||known?.smtpHost||'',title=known?titleOf(kind as keyof typeof services):''
  const twin=old?undefined:accounts.find(a=>a.email.toLowerCase()===address.trim().toLowerCase())
  const keyName=kind==='gmail'?tr('App password'):kind==='icloud'?tr('App-specific password'):kind==='qq'||kind==='netease'?tr('Authorization code'):tr('Password or authorization code')
  const stop=()=>{turn.current++;timers.current.forEach(clearTimeout);if(busy)window.breeze?.mail.cancel();setAt(undefined);setProblem(undefined)}
  const leave=()=>{stop();void shut()}
  useEffect(()=>onShut('join',leave))
  useEffect(()=>()=>{turn.current++;timers.current.forEach(clearTimeout)},[])
  const pick=(next:Kind)=>{choose(next);setImap('');setSmtp('');setImapPort(993);setSmtpPort(next!=='custom'&&next!=='self'?services[next].smtpPort as 465|587:465);setLogin('');setTwo(false);setOpen(next==='self');setAt(undefined);setProblem(undefined);go('form')}
  const up=()=>{stop();if(old)void shut();else go(step==='form'&&(others.includes(kind as never)||kind==='self')?'more':'pick')}
  // Well-known addresses lead to their service, other domains are looked up.
  const look=async()=>{
    if(old||!isAddress(address))return
    if(needsMicrosoftLogin(domain)){go('outlook');return}
    const found=detectService(address)
    if(found!=='custom'&&own&&!open){pick(found);return}
    if(kind==='icloud'){setLogin(address.trim().split('@')[0]);setTwo(false);return}
    if(kind!=='custom'||host||open)return
    const token=++turn.current
    find(true)
    const hint=await window.breeze?.mail.discover?.(domain).catch(()=>undefined)
    if(token!==turn.current)return
    find(false)
    if(!hint){setOpen(true);return}
    setImap(hint.imapHost);setSmtp(hint.smtpHost);setImapPort(hint.imapPort);setSmtpPort(hint.smtpPort)
    const local=address.trim().split('@')[0]
    if(hint.localLogin)setLogin(local)
    if(!!hint.localLogin!==!!hint.localSMTP){setTwo(true);setSmtpLogin(hint.localSMTP?local:address.trim())}
  }
  const off=!isAddress(address)||!password.trim()&&!old||!host||!out||busy||finding
  const connect=async()=>{
    if(off)return
    if(!window.breeze?.mail){toast(demo||!window.breeze?tr('Mail can only be received in the desktop app'):mailProblem('unavailable'),{icon:'Envelope'});return}
    if(twin){setProblem({at:-1,text:tr('This address is already here')});return}
    const token=++turn.current
    setProblem(undefined)
    setAt(0)
    timers.current=[setTimeout(()=>{if(turn.current===token)setAt(1)},700),setTimeout(()=>{if(turn.current===token)setAt(2)},2600)]
    const mail=address.trim(),name=old?.name||profile.trim(),icloud=host===services.icloud.imapHost
    const error=await saveAccount({id:old?.id,email:mail,name,password,login:login.trim()||mail,smtpLogin:two?smtpLogin.trim():icloud?mail:'',smtpPassword:two?smtpPassword:undefined,imapHost:host.trim(),smtpHost:out.trim(),imapPort,smtpPort})
    if(turn.current!==token)return
    timers.current.forEach(clearTimeout)
    if(error){if(error==='cancelled')setAt(undefined);else fail(error);return}
    setAt(3)
    setPassword('')
    pref({welcomed:true})
    if(old){toast(tr('Saved'),{icon:'Check'});void shut()}
    else go('done')
  }
  const fail=(error:MailProblem)=>{
    // -2 is nothing that was typed here, for example a system that does not keep passwords.
    const where=error==='incoming'||error==='offline'?0:error==='login'?1:error==='outgoing'||error==='smtpLogin'?2:error==='duplicate'||error==='invalid'?-1:-2
    setAt(where<0?undefined:where)
    setProblem({at:where,text:error==='login'?kind==='gmail'?tr('Wrong password. It wants the 16-letter app password, not your sign-in password'):tr('{0} does not match. Check it once more',keyName):
      error==='incoming'?tr('This server does not answer. Check the name and the port'):error==='offline'?tr('No connection to the server. Check your network'):error==='outgoing'?tr('Receiving works. The sending server does not answer, check its name and port'):
      error==='smtpLogin'?tr('Receiving works. Sending wants another login, turn on “Sending has its own account”'):error==='duplicate'?tr('This address is already here'):error==='storage'?tr('The system could not keep the password, so nothing was saved. Restart the app and try again'):mailProblem(error)})
    if(where===0||error==='smtpLogin'||where===2&&own)setOpen(true)
    requestAnimationFrame(()=>play(field.current?.closest('.tk-join')?.querySelector('.tk-field.is-bad'),[0,-5,5,-3,3,0].map(x=>({transform:`translateX(${x}px)`})),{duration:360,easing:'ease-in-out'}))
  }
  const bad=(n:number)=>problem?.at===n?problem.text:'',help=(text:string)=><span className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{text}</span>
  const head=step==='pick'?tr('Add a mailbox'):step==='more'?tr('Other mailboxes'):step==='outlook'?'Outlook':step==='done'?title||address:old?tr('Change {0}',old.email):own?tr('Use your own domain'):tr('Connect{0}',spacedEnd(title))
  const brand=(k:Kind,name:string,mark=serviceMark(name))=><button key={k} type="button" onClick={()=>pick(k)}><span className="tk-av is-32 is-org" aria-hidden="true">{mark}</span><span>{name}</span></button>
  const link=kind==='gmail'?{text:tr('Make one at Google'),url:'https://myaccount.google.com/apppasswords'}:kind==='icloud'?{text:tr('Make one at Apple'),url:'https://account.apple.com/account/manage'}:undefined
  const ports=(el:Element,list:[993|143|465|587,string][],value:number,set:(n:never)=>void,name:string)=>choiceMenu(el,list.map(([n,sub])=>({value:n as number,label:String(n),sub})),value,n=>set(n as never),152,name)
  const steps=[tr('Find the server'),tr('Try receiving'),tr('Try sending')]
  return <Over name="join" shut={tr('Close')} onShut={leave} z={52} step={step}><section className="tk-dialog tk-join" role="dialog" aria-label={head} data-box="">
    <header>{step!=='pick'&&step!=='done'&&!old&&<Ib icon="ArrowLeft" label={tr('Back')} tip={false} style={{marginLeft:-8}} onClick={up}/>}<h2>{head}</h2><Ib icon="XMark" label={tr('Close')} tip={false} onClick={leave}/></header>
    {step==='pick'&&<><div className="tk-brands">{brand('gmail','Gmail')}{brand('icloud','iCloud')}{brand('qq',titleOf('qq'))}{brand('netease',titleOf('netease'))}{brand('custom',tr('Your own domain'),'@')}<button type="button" onClick={()=>go('more')}><span className="tk-av is-32 is-org" aria-hidden="true">…</span><span>{tr('Other mailboxes')}</span></button></div>
      <p className="tk-sub">{tr('It takes the “app password” of your mailbox. Only IMAP and SMTP with a password work.')}</p></>}
    {step==='more'&&<div className="tk-picks">{others.map(k=><button key={k} className="tk-mi" type="button" onClick={()=>pick(k)}><span className="tk-av is-28 is-org" aria-hidden="true">{serviceMark(titleOf(k))}</span><span>{titleOf(k)}</span><small>{services[k].imapHost}</small><Icon name="ChevronRight" size={14}/></button>)}
      <button className="tk-mi" type="button" onClick={()=>go('outlook')}><span className="tk-av is-28 is-org" aria-hidden="true">O</span><span>Outlook</span><small>{tr('not yet')}</small><Icon name="ChevronRight" size={14}/></button>
      <button className="tk-mi" type="button" onClick={()=>pick('self')}><span className="tk-av is-28 is-org" aria-hidden="true">…</span><span>{tr('None of these, I know the servers')}</span><small/><Icon name="ChevronRight" size={14}/></button></div>}
    {step==='outlook'&&<><div className="tk-note"><Icon name="ExclamationTriangle"/><span>{tr('Outlook needs a Microsoft sign-in, which does not work here yet')}</span></div><p className="tk-dim">{tr('You can have Outlook forward your mail, and add the mailbox that receives it.')}</p><footer><Btn onClick={()=>{setAddress('');go('pick')}}>{tr('Take another mailbox')}</Btn></footer></>}
    {step==='form'&&<form onSubmit={e=>{e.preventDefault();void connect()}} style={{display:'contents'}} autoComplete="off"><label className="tk-label"><span>{tr('Email address')}</span><span className={clsx('tk-field',bad(-1)&&'is-bad')} ref={field}><input type="text" inputMode="email" value={address} readOnly={!!old||busy} maxLength={254} spellCheck={false} autoComplete="off" aria-label={tr('Email address')}
        placeholder={kind==='gmail'?'you@gmail.com':kind==='icloud'?'you@icloud.com':kind==='qq'?'123456@qq.com':kind==='netease'?'you@163.com':'you@example.com'} onChange={e=>{turn.current++;find(false);setAddress(e.target.value);setProblem(undefined);if(own&&!open){setImap('');setSmtp('')}}} onBlur={()=>void look()}/></span>{bad(-1)&&<span className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{bad(-1)}{twin&&<button className="tk-link" type="button" onClick={()=>void shut().then(()=>view({welcome:false,settings:'box',mailboxOpen:twin.id}))}>{tr('Have a look')}</button>}</span>}</label>
      <label className="tk-label"><span className="tk-line">{keyName}{link&&<button className="tk-link" type="button" style={{marginLeft:'auto'}} onClick={()=>void visit(link.url)}>{link.text}</button>}</span><span className={clsx('tk-field',bad(1)&&'is-bad')}><input type="password" value={password} placeholder={old?tr('Leave it empty to keep the one you have'):undefined} maxLength={512} autoComplete="new-password" readOnly={busy} data-first={old?'':undefined} aria-label={keyName} onChange={e=>{setPassword(e.target.value);setProblem(undefined);if(at!==undefined)setAt(undefined)}}/></span>
        {bad(1)?help(bad(1)):<span className="tk-help">{kind==='gmail'?tr('Not your sign-in password, 16 letters'):kind==='qq'||kind==='netease'?tr('Turn on IMAP in the settings of the web mail and it gives you one'):own||others.includes(kind as never)?tr('If you don’t know it, ask whoever runs the mail'):tr('Not your sign-in password. Make one in your account settings')}</span>}</label>
      {finding?<div className="tk-host"><Spin/><span>{tr('Looking for the servers of {0}',domain)}</span></div>:!open&&<div className="tk-host"><Icon name="ServerStack"/><span>{host||tr('The servers are found once the address is there')}</span><button className="tk-link" type="button" onClick={()=>{setImap(host);setSmtp(out);setOpen(true)}}>{host?tr('Change'):tr('Fill in yourself')}</button></div>}
      {open&&<div className="tk-hosts"><div><span>{tr('Incoming')}</span><label className={clsx('tk-field',bad(0)&&'is-bad')}><input type="text" value={imap||known?.imapHost||''} placeholder="imap.example.com" spellCheck={false} maxLength={253} onChange={e=>setImap(e.target.value)} aria-label={tr('Receiving server')}/></label><button className="tk-field is-pick" type="button" aria-label={tr('Receiving port')} onClick={e=>ports(e.currentTarget,[[993,'TLS'],[143,'STARTTLS']],imapPort,setImapPort,tr('Receiving port'))}><span>{imapPort}</span><Icon name="ChevronDown" size={14}/></button></div>
        {bad(0)&&<p className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{bad(0)}</p>}
        <div><span>{tr('Outgoing')}</span><label className="tk-field"><input type="text" value={smtp||known?.smtpHost||''} placeholder="smtp.example.com" spellCheck={false} maxLength={253} onChange={e=>setSmtp(e.target.value)} aria-label={tr('Sending server')}/></label><button className="tk-field is-pick" type="button" aria-label={tr('Sending port')} onClick={e=>ports(e.currentTarget,[[465,'TLS'],[587,'STARTTLS']],smtpPort,setSmtpPort,tr('Sending port'))}><span>{smtpPort}</span><Icon name="ChevronDown" size={14}/></button></div>
        <div><span>{tr('Login')}</span><label className="tk-field"><input type="text" value={login} placeholder={tr('Empty means the whole address')} spellCheck={false} maxLength={254} onChange={e=>setLogin(e.target.value)} aria-label={tr('Login')}/></label></div>
        <div><span>{tr('Sending has its own account')}</span><span className="tk-grow"/><Switch on={two} label={tr('Sending has its own account')} onFlip={()=>setTwo(!two)}/></div>
        {two&&<div><span>{tr('Sending login')}</span><label className="tk-field"><input type="text" value={smtpLogin} placeholder={tr('Login')} spellCheck={false} maxLength={254} onChange={e=>setSmtpLogin(e.target.value)} aria-label={tr('Sending login')}/></label><label className="tk-field"><input type="password" value={smtpPassword} placeholder={tr('Password')} maxLength={512} autoComplete="new-password" onChange={e=>setSmtpPassword(e.target.value)} aria-label={tr('Sending password')}/></label></div>}</div>}
      {at!==undefined&&<ul className="tk-tasks">{steps.map((label,i)=>{const wrong=problem?.at===i;return <li key={label} className={i>at?'is-off':undefined}>{i<at?<Mark ok/>:i>at?<Mark off>{i+1}</Mark>:wrong?<span className="tk-num" style={{background:'var(--tk-red)',color:'var(--tk-on-pri)'}}><Icon name="XMark" size={12}/></span>:<span className="tk-spin" style={{margin:'0 2px'}}/>}<span>{label}</span><span className="tk-sub">{i===0&&at>0?host:''}</span></li>})}</ul>}
      {(bad(2)||bad(-2))&&<p className="tk-help is-bad" role="alert"><Icon name="ExclamationTriangle" size={14}/>{bad(2)||bad(-2)}</p>}
      <footer><Btn tone="quiet" onClick={up}>{old?tr('Cancel'):tr('Back')}</Btn><button className="tk-btn is-pri" type="submit" disabled={off}><span>{busy?tr('Connecting'):problem?tr('Try once more'):old?tr('Save'):tr('Connect it')}</span></button></footer></form>}
    {step==='done'&&<><div className="tk-empty" style={{padding:'12px 0'}}><Linked on>{known?serviceMark(title):'@'}</Linked><div><b>{tr('You are connected')}</b><p>{tr('The latest 50 emails come first. What needs doing shows up on Today by itself.')}</p></div></div>
      <footer><Btn tone="quiet" onClick={()=>void shut().then(start)}>{tr('Back to Today')}</Btn>{!connected&&<Btn tone="pri" onClick={()=>void shut().then(()=>{start();view({ai:true})})}>{tr('Connect AI next')}</Btn>}</footer></>}
  </section></Over>
}
function start(){
  view({settings:undefined,welcome:false})
  if(useData.getState().box==='demo')showSample(false)
  else go('today')
}
/** Another address the same mailbox may send from. */
export function AliasBox(){
  const alias=useView(s=>s.alias)
  return alias?<Alias key={alias.account+alias.id} alias={alias}/>:null
}
function Alias({alias}:{alias:NonNullable<ReturnType<typeof useView.getState>['alias']>}){
  const owner=useMail(s=>s.accounts).find(a=>a.id===alias.account),old=owner?.aliases?.find(a=>a.id===alias.id),profile=useOwnName(),demo=useData(s=>s.box==='demo')
  const [address,setAddress]=useState(old?.email||(demo&&alias.id?alias.id:'')),[name,setName]=useState(old?.name||profile),[own,setOwn]=useState(!!old?.server),[host,setHost]=useState(old?.server?.smtpHost||''),[port,setPort]=useState<465|587>(old?.server?.smtpPort||465)
  const [login,setLogin]=useState(old?.server?.smtpLogin||''),[password,setPassword]=useState(''),[problem,setProblem]=useState(''),[busy,setBusy]=useState(false),turn=useRef(0)
  const leave=()=>{turn.current++;if(busy)window.breeze?.mail.cancel();void closeOver('alias',()=>view({alias:undefined}))}
  useEffect(()=>onShut('alias',leave))
  const off=!isAddress(address)||busy||own&&(!host.trim()||!password.trim())
  const save=async()=>{
    if(off)return
    if(demo){void closeOver('alias',()=>view({alias:undefined}));toast(tr('Not in the sample'),{icon:'Envelope'});return}
    const token=++turn.current
    setBusy(true)
    const error=await saveAlias({id:old?.id,accountId:alias.account,email:address.trim(),name:name.trim(),server:own?{smtpHost:host.trim(),smtpPort:port,smtpLogin:login.trim(),password}:undefined})
    if(turn.current!==token)return
    setBusy(false)
    if(error){if(error!=='cancelled')setProblem(mailProblem(error));return}
    void closeOver('alias',()=>view({alias:undefined}))
    toast(old?tr('Saved'):tr('Added. You can pick it while writing'),{icon:'PaperAirplane'})
  }
  const title=old||alias.id?tr('Change the address'):tr('Add an address to send from')
  return <Over name="alias" shut={tr('Close')} onShut={leave} z={53}><section className="tk-dialog tk-join" role="dialog" aria-label={title} data-box=""><header><h2>{title}</h2><Ib icon="XMark" label={tr('Close')} tip={false} onClick={leave}/></header>
    <label className="tk-label"><span>{tr('Address')}</span><span className={clsx('tk-field',problem&&'is-bad')}><input type="text" inputMode="email" value={address} readOnly={!!old} placeholder="hello@example.com" spellCheck={false} maxLength={254} onChange={e=>{setAddress(e.target.value);setProblem('')}} aria-label={tr('Address')}/></span>{problem?<span className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{problem}</span>:<span className="tk-help">{tr('One your mailbox allows you to send from')}</span>}</label>
    <label className="tk-label"><span>{tr('The name they see')}</span><span className="tk-field"><input type="text" value={name} maxLength={80} onChange={e=>setName(e.target.value)} aria-label={tr('The name they see')}/></span></label>
    <div className="tk-hosts"><div><span>{tr('Send through another server')}</span><span className="tk-grow"/><Switch on={own} label={tr('Send through another server')} onFlip={()=>setOwn(!own)}/></div>
      {own&&<><div><span>{tr('Outgoing')}</span><label className="tk-field"><input type="text" value={host} placeholder="smtp.example.com" spellCheck={false} maxLength={253} onChange={e=>setHost(e.target.value)} aria-label={tr('Sending server')}/></label><button className="tk-field is-pick" type="button" aria-label={tr('Sending port')} onClick={e=>choiceMenu(e.currentTarget,[{value:465 as 465|587,label:'465',sub:'TLS'},{value:587 as 465|587,label:'587',sub:'STARTTLS'}],port,setPort,152,tr('Sending port'))}><span>{port}</span><Icon name="ChevronDown" size={14}/></button></div>
        <div><span>{tr('Sign-in')}</span><label className="tk-field"><input type="text" value={login} placeholder={tr('Login')} spellCheck={false} maxLength={254} onChange={e=>setLogin(e.target.value)} aria-label={tr('Login')}/></label><label className="tk-field"><input type="password" value={password} placeholder={tr('Password')} maxLength={512} autoComplete="new-password" onChange={e=>setPassword(e.target.value)} aria-label={tr('Password')}/></label></div></>}</div>
    <footer><Btn tone="quiet" onClick={leave}>{tr('Cancel')}</Btn><Btn tone="pri" disabled={off} onClick={()=>void save()}>{busy?tr('Checking it'):old?tr('Save'):tr('Add')}</Btn></footer></section></Over>
}
