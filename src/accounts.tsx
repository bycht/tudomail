import {Fragment,useEffect,useRef,useState,type FormEvent} from 'react'
import {toast} from 'sonner'
import {tr,known} from './i18n.ts'
import {clock,isAddress} from './model.ts'
import {defaultSender,detectService,needsMicrosoftLogin,services,type Alias,type MailAccount,type Sender,type MailProblem,type Service} from './mailAccounts.ts'
import {useMail,saveAccount,saveAlias,changeAccount,mailProblem,refreshMail} from './sync.ts'
import {dismiss,go,pref,show,switchBox,useAI,useData,useDemo,useView} from './store.ts'
import {identityFor} from './identities.ts'
import {Dot,LabelEditor} from './mailboxLabel.tsx'
import {providerNames} from './prepared.ts'
import {Button,Field,IconButton,Options,Sheet,SelectBox} from './ui.tsx'
import {ArrowLeft,ArrowRight,Send,Check,ChevronRight,ExternalLink,MailPlus,Plus,Pencil,RotateCcw,Tray,Trash,Spinner,Mail,Sliders} from './icons.ts'

export function MailAccounts(){
  const {accounts,status,error,changing}=useMail()
  const demo=useDemo()
  const [remove,setRemove]=useState<Sender>()
  const [edit,setEdit]=useState<{owner:MailAccount,alias?:Alias}>()
  const labels=useData(s=>s.labels)
  const [editingLabel,editLabel]=useState<string>()
  const primary=defaultSender(accounts)
  const isAlias=!!remove&&!accounts.some(item=>item.id===remove.id)
  const active=accounts.some(a=>status[a.id]?.busy)
  if(edit)return <SendingAddress {...edit} onBack={()=>setEdit(undefined)}/>
  if(remove)return <Sheet title={isAlias?tr('Remove address'):tr('Remove account')} className="mail-accounts" onClose={()=>setRemove(undefined)} lock={changing}>
    <section className="sheet-scroll remove-account">
      <b>{tr('Remove {0} from this device?',remove.email)}</b>{!isAlias&&<p>{tr('Downloaded mail will be removed. Drafts, sent copies and server mail will stay.')}</p>}
    </section>
    <footer className="sheet-foot"><i/><Button onClick={()=>setRemove(undefined)} disabled={changing}>{tr('Cancel')}</Button>
      <Button tone="danger" busy={changing} onClick={async()=>{if(await changeAccount(remove.id,isAlias?'removeAlias':'remove'))setRemove(undefined)}}>{tr('Remove')}</Button></footer>
  </Sheet>
  return <Sheet title={tr('Mail accounts')} className="mail-accounts" headingIcon={<Tray size={33} color="#528fff"/>}
    actions={primary&&<IconButton label={tr('Sync now')} disabled={active||changing} onClick={()=>void refreshMail()}>
      {active?<Spinner className="spinner" size={17} trigger="none"/>:<RotateCcw size={17}/>}
    </IconButton>}>
    <section className="sheet-scroll">
      {error&&<p role="alert" className="notice danger-text">{mailProblem(error)}</p>}
      {accounts.map(a=>{
        const state=status[a.id]
        const {color,name}=identityFor(a,labels)
        return <Fragment key={a.id}><div className="mail-account">
          <button type="button" className="identity-mark edit-label" title={tr('Mailbox label and color')} aria-label={tr('Mailbox label and color')+' · '+a.email}
            style={{color,backgroundColor:'color-mix(in srgb, '+color+' 12%, var(--raised))'}} aria-expanded={editingLabel===a.id}
            onClick={()=>editLabel(editingLabel===a.id?undefined:a.id)}><Mail size={20}/></button>
          <div className="identity-copy">
            <b title={a.email}>{name}</b>
            {name!==a.email&&<small className="identity-email" title={a.email}>{a.email}</small>}
            <small className={state?.error?'danger-text':''}>
              {a.paused?tr('Paused'):state?.error?mailProblem(state.error):state?.busy?tr('Syncing…'):state?.at?tr('Synced {0}',clock(state.at)):tr('Connected')}
            </small>
          </div>
          {primary===a&&<span className="default-address">{tr('Default sender')}</span>}
          <Options label={a.email+' · '+tr('More actions')} items={[
            {name:tr('Mailbox label and color'),icon:<Dot color={color}/>,run:()=>editLabel(a.id)},
            ...(!a.paused&&primary!==a?[{name:tr('Set as default sender'),icon:<Check size={16}/>,run:()=>void changeAccount(a.id,'default')}]:[]),
            ...(!a.paused?[{name:tr('Add sending address'),icon:<Plus size={16}/>,run:()=>setEdit({owner:a})}]:[]),
            {name:tr('Edit account'),icon:<Pencil size={16}/>,run:()=>show({type:'mailSetup',id:a.id})},
            {name:a.paused?tr('Resume sync'):tr('Pause sync'),icon:<RotateCcw size={16}/>,run:()=>void changeAccount(a.id,a.paused?'resume':'pause')},
            {name:tr('Remove account'),icon:<Trash size={16}/>,danger:true,divider:true,run:()=>setRemove(a)},
          ]}/>
        </div>
        {editingLabel===a.id&&<LabelEditor account={a} back={()=>editLabel(undefined)}/>}
        {a.aliases?.map(item=><div key={item.id} className="mail-account mail-alias">
          <span className="identity-mark muted" style={{color}}><Send size={16}/></span>
          <div className="identity-copy"><b title={item.email}>{item.email}</b></div>
          {primary===item&&<span className="default-address">{tr('Default sender')}</span>}
          <Options label={item.email+' · '+tr('More actions')} items={[
            ...(!a.paused&&primary!==item?[{name:tr('Set as default sender'),icon:<Check size={16}/>,run:()=>void changeAccount(item.id,'default')}]:[]),
            ...(!a.paused?[{name:tr('Edit address'),icon:<Pencil size={16}/>,run:()=>setEdit({owner:a,alias:item})}]:[]),
            {name:tr('Remove address'),icon:<Trash size={16}/>,danger:true,run:()=>setRemove(item)},
          ]}/>
        </div>)}
        </Fragment>
      })}
      <button type="button" className="add-address" disabled={!!error||changing} onClick={()=>show({type:'mailSetup'})}>
        <span className="identity-mark"><Plus size={19}/></span>{tr('Add account')}<ChevronRight size={16}/>
      </button>
    </section>
    <footer className="sheet-foot">
      <Button tone="quiet" onClick={()=>switchBox(demo?'local':'demo')}>{demo?tr('Open my inbox'):tr('Open demo')}</Button>
      <i/><Button onClick={dismiss}>{tr('Close')}</Button>
    </footer>
  </Sheet>
}

function serviceOf(a:MailAccount):Service{
  return (Object.keys(services) as (keyof typeof services)[]).find(k=>services[k].imapHost===a.imapHost&&
    services[k].smtpHost===a.smtpHost&&services[k].smtpPort===a.smtpPort&&a.imapPort===993)||'custom'
}
export function MailSetupDialog({id}:{id?:string}){
  const {accounts,changing}=useMail()
  const initial=accounts.find(a=>a.id===id)
  const [address,setAddress]=useState(initial?.email||'')
  const [choice,choose]=useState<Service|undefined>(initial?serviceOf(initial):undefined)
  const [details,expand]=useState(!!initial&&choice==='custom')
  const [finding,find]=useState(false)
  const lookup=useRef(0)
  const [login,setLogin]=useState(initial?.login||'')
  const [smtpLogin,setSMTPLogin]=useState(initial?.smtpLogin||'')
  const [advanced,showAdvanced]=useState(!!initial&&(initial.login!==initial.email||initial.smtpLogin!==initial.login||!!initial.separatePassword||!!initial.name))
  const [separate,setSeparate]=useState(!!initial&&(initial.login!==initial.smtpLogin||!!initial.separatePassword))
  const [error,setError]=useState<MailProblem>()
  const [passwordReady,ready]=useState(false)
  const [submitting,submit]=useState(false)
  const [host,setHost]=useState(initial?.imapHost||'')
  const [smtp,setSMTP]=useState(initial?.smtpHost||'')
  const [imapPort,setIMAPPort]=useState<993|143>(initial?.imapPort||993)
  const [smtpPort,setSMTPPort]=useState<465|587>(initial?.smtpPort||465)
  const message=useRef<HTMLParagraphElement>(null)
  const secret=useRef<HTMLInputElement>(null)
  const attempt=useRef(0)
  const back=useView(s=>s.stack.length>0)
  const ai=useAI(s=>s.account)
  const service=choice||detectService(address)
  const manual=service==='custom'
  const valid=isAddress(address)
  const open=details
  const config=manual?{imapHost:host.trim(),smtpHost:smtp.trim(),smtpPort}:services[service]
  const gmail=config.imapHost===services.gmail.imapHost
  const passwordLabel=gmail?tr('Google app password (16 characters)'):
    valid&&manual?tr('Password or app password'):tr('App password or authorization code')
  const domain=address.trim().split('@')[1]||'example.com'
  const unsupported=!initial&&!choice&&needsMicrosoftLogin(domain)
  const servers=Array.from(new Set([config.imapHost,config.smtpHost])).filter(Boolean)
  const canSubmit=valid&&!unsupported&&!finding&&passwordReady&&!!config.imapHost&&!!config.smtpHost
  function editAddress(value:string){
    lookup.current++
    find(false)
    if(address!==value&&(!choice||valid&&address.split('@')[1]!==value.split('@')[1])){
      choose(undefined)
      setHost('');setSMTP('');setIMAPPort(993);setSMTPPort(465)
      setLogin('');setSMTPLogin('');setSeparate(false)
      expand(false)
      if(secret.current)secret.current.value=''
      ready(false)
    }
    setAddress(value)
  }
  function toggleServers(){
    lookup.current++
    find(false)
    expand(!open)
  }
  async function suggest(){
    if(id||choice||!valid||unsupported||finding||host||smtp||login||smtpLogin)return
    if(service==='icloud'){
      setLogin(address.trim().split('@')[0]);setSMTPLogin(address.trim());setSeparate(true)
      return
    }
    if(!manual||open)return
    const token=++lookup.current
    find(true)
    const hint=await window.breeze?.mail.discover?.(domain).catch(()=>undefined)
    if(token!==lookup.current)return
    find(false)
    if(!hint){expand(true);return}
    setHost(hint.imapHost);setSMTP(hint.smtpHost)
    setIMAPPort(hint.imapPort);setSMTPPort(hint.smtpPort)
    const local=address.trim().split('@')[0]
    setLogin(hint.localLogin?local:'')
    const different=!!hint.localLogin!==!!hint.localSMTP
    setSeparate(different)
    if(different)setSMTPLogin(hint.localSMTP?local:address.trim())
  }
  const destination=ai.provider&&ai.error!=='legacy'&&(ai.base||known(providerNames[ai.provider]))
  function close(){
    attempt.current++
    if(submitting)window.breeze?.mail.cancel()
    dismiss()
  }
  useEffect(()=>()=>{attempt.current++;lookup.current++},[])
  useEffect(()=>{if(error)message.current?.scrollIntoView({block:'nearest'})},[error])
  async function save(event:FormEvent<HTMLFormElement>){
    event.preventDefault()
    if(changing||submitting||!canSubmit)return
    const data=new FormData(event.currentTarget)
    const value=(key:string)=>String(data.get(key)||'')
    setError(undefined)
    const token=++attempt.current
    submit(true)
    const problem=await saveAccount({id,email:address.trim(),name:value('name'),password:value('password'),
      login:value('login'),smtpLogin:separate?value('smtpLogin'):'',smtpPassword:separate?value('smtpPassword'):undefined,
      imapHost:config.imapHost,smtpHost:config.smtpHost,imapPort:manual?imapPort:993,smtpPort:config.smtpPort})
    if(attempt.current!==token)return
    submit(false)
    if(problem){
      if(problem!=='cancelled')setError(problem)
      if(problem==='login')secret.current?.select()
      if(problem==='incoming'||problem==='outgoing')expand(true)
      if(problem==='smtpLogin'){expand(true);showAdvanced(true)}
      return
    }
    if(secret.current)secret.current.value=''
    toast.success(id?tr('Account updated'):tr('Account added'))
    if(id)dismiss()
    else{pref({box:'local'});go('all')}
  }
  return <Sheet title={id?tr('Edit account'):tr('Add account')} className="mail-setup" headingIcon={<MailPlus size={34} color="#498bff"/>} autofocus onClose={close}>
    <form id="add-mail" className="sheet-scroll" autoComplete="off" onSubmit={save} onChange={()=>setError(undefined)} noValidate>
      <fieldset disabled={submitting}>
        <Field label={tr('Email address')}>
          <input type="email" name="address" data-focus={id?undefined:''} spellCheck={false} inputMode="email" placeholder="you@example.com" readOnly={!!id}
            autoComplete="off" required value={address} onChange={e=>editAddress(e.target.value)} onBlur={()=>void suggest()} maxLength={254}/>
        </Field>
        {unsupported?<p className="notice" role="status">{tr('Outlook requires Microsoft sign-in. It isn’t available in Tudo Mail yet.')}</p>:<Field label={passwordLabel}>
          <input ref={secret} data-focus={id?'':undefined} name="password" type="password" autoComplete="new-password" spellCheck={false}
            placeholder="••••••••••••" required maxLength={512} onChange={e=>ready(!!e.target.value.trim())}/>
        </Field>}
        {gmail&&!unsupported&&window.breeze&&<button type="button" className="google-password" onClick={()=>void window.breeze!.visit('https://myaccount.google.com/apppasswords').then(ok=>{
          if(!ok)toast.error(tr('Couldn’t open your browser.'))
        })}>{tr('Create an app password at Google')}<ExternalLink size={14}/></button>}
        <button type="button" className="server-switch" onClick={toggleServers} aria-expanded={open} aria-controls="mail-servers">
          <Sliders size={16}/><span>{tr('Server settings')}</span><i/>
          <small role="status">{finding?<><Spinner className="spinner" size={13} trigger="none"/>{tr('Finding settings…')}</>:
            valid&&(unsupported?'Outlook':manual?!open&&servers.length?servers.map(host=><span key={host}>{host}</span>):tr('Custom domain'):known(services[service].title))}</small>
          <ChevronRight size={15}/>
        </button>
        <div id="mail-servers" hidden={!open} className="server-fields">
          <Field label={tr('Mail service')}>
            <select value={service} onChange={e=>{
              const service=e.target.value as Service
              choose(service);expand(true)
              if(service==='custom'&&!manual){
                setHost(config.imapHost);setSMTP(config.smtpHost);setIMAPPort(993);setSMTPPort(config.smtpPort)
              }
              setLogin('');setSMTPLogin('');setSeparate(false)
            }}>
              {Object.entries(services).map(([k,p])=><option key={k} value={k}>{known(p.title)}</option>)}<option value="custom">{tr('Other (IMAP)')}</option>
            </select>
          </Field>
          {manual&&<>
            <div className="server-line">
              <Field label={tr('Incoming (IMAP)')}><input spellCheck={false} autoCapitalize="off" maxLength={253} placeholder={'imap.'+domain} value={host} onChange={e=>{choose('custom');setHost(e.target.value)}}/></Field>
              <select aria-label={tr('IMAP port')} value={imapPort} onChange={e=>setIMAPPort(+e.target.value as 993|143)}><option value={993}>993 · TLS</option><option value={143}>143 · STARTTLS</option></select>
            </div>
            <div className="server-line">
              <Field label={tr('Outgoing (SMTP)')}><input spellCheck={false} autoCapitalize="off" maxLength={253} placeholder={'smtp.'+domain} value={smtp} onChange={e=>{choose('custom');setSMTP(e.target.value)}}/></Field>
              <select aria-label={tr('SMTP port')} value={smtpPort} onChange={e=>setSMTPPort(+e.target.value as 465|587)}><option value={465}>465 · TLS</option><option value={587}>587 · STARTTLS</option></select>
            </div>
          </>}
          <button type="button" className="server-switch extra-settings" aria-expanded={advanced} aria-controls="extra-login" onClick={()=>showAdvanced(!advanced)}>
            {tr('Login and sender')}<i/><ChevronRight size={15}/>
          </button>
          <div className="extra-login" id="extra-login" hidden={!advanced}>
          <div className="login-fields">
            <Field label={tr('Username')}><input name="login" value={login} onChange={e=>setLogin(e.target.value)} placeholder={address||'you@example.com'} spellCheck={false} maxLength={254}/></Field>
            <Field label={tr('Sender name')}><input name="name" defaultValue={initial?.name} placeholder={tr('Optional')} maxLength={80}/></Field>
          </div>
          <button type="button" className="ai-include" role="checkbox" aria-checked={separate} onClick={()=>setSeparate(!separate)}>
            <SelectBox active={separate}/>{tr('Separate SMTP login')}
          </button>
          {separate&&<div className="login-fields">
            <Field label={tr('SMTP username')}><input name="smtpLogin" value={smtpLogin} onChange={e=>setSMTPLogin(e.target.value)} placeholder={address||'you@example.com'} spellCheck={false} maxLength={254}/></Field>
            <Field label={tr('SMTP password')}><input name="smtpPassword" type="password" autoComplete="new-password" placeholder={tr('Use the same password')} maxLength={512}/></Field>
          </div>}
          </div>
        </div>
        {destination&&!id&&<details className="mail-details">
          <summary>{tr('Generate actions with {0}',destination)}<ChevronRight size={14}/></summary>
          <p>{tr('{0} will receive email subjects and text for summaries and actions.',destination)} {tr('Up to 6,000 characters of text and four short excerpts from earlier messages from the same source. Attachments and detected codes stay on this device.')}</p>
        </details>}
        {error&&<p className="notice danger-text" role="alert" ref={message}>{gmail&&error==='login'?
          tr('Gmail sign-in failed. Check the account and use a 16-character app password generated with 2-Step Verification enabled.'):mailProblem(error)}</p>}
      </fieldset>
    </form>
    <footer className="sheet-foot">
      {back&&!submitting?<Button tone="quiet" onClick={close}><ArrowLeft size={15}/>{tr('Back')}</Button>:<Button tone="quiet" onClick={close}>{tr('Cancel')}</Button>}
      <i/><Button type="submit" form="add-mail" tone="main" busy={submitting} disabled={!canSubmit||changing}>
        {submitting?tr('Checking connection…'):id?tr('Save changes'):tr('Connect account')}{!submitting&&<ArrowRight size={15}/>}
      </Button>
    </footer>
  </Sheet>
}

function SendingAddress({owner,alias,onBack}:{owner:MailAccount,alias?:Alias,onBack:()=>void}){
  const [email,setEmail]=useState(alias?.email||'')
  const [own,custom]=useState(!!alias?.server)
  const [smtpHost,host]=useState(alias?.server?.smtpHost||'')
  const [busy,working]=useState(false)
  const [passwordReady,ready]=useState(false)
  const [error,report]=useState<MailProblem>()
  const attempt=useRef(0)
  const message=useRef<HTMLParagraphElement>(null)
  useEffect(()=>()=>{attempt.current++},[])
  useEffect(()=>{if(error)message.current?.scrollIntoView({block:'nearest'})},[error])
  const valid=isAddress(email)&&(!own||!!smtpHost.trim()&&passwordReady)
  function close(){
    attempt.current++
    if(busy)window.breeze?.mail.cancel()
    onBack()
  }
  async function submit(e:FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(!valid||busy)return
    const token=++attempt.current
    const data=new FormData(e.currentTarget)
    const field=(key:string)=>String(data.get(key)||'')
    working(true)
    const problem=await saveAlias({id:alias?.id,accountId:owner.id,email:email.trim(),name:field('name'),
      server:own?{smtpHost:smtpHost.trim(),smtpPort:Number(field('port')) as 465|587,smtpLogin:field('login'),password:field('password')}:undefined,
    })
    if(token!==attempt.current)return
    working(false)
    if(problem){report(problem);return}
    onBack()
  }
  return <Sheet className="mail-setup" title={alias?tr('Edit address'):tr('Add sending address')} autofocus
    headingIcon={<MailPlus size={34} color="#498bff"/>} onClose={close}>
    <form id="add-sender" className="sheet-scroll" autoComplete="off" onSubmit={submit} onChange={()=>report(undefined)} noValidate>
      <fieldset disabled={busy}>
        <Field label={tr('Email address')}>
          <input type="email" inputMode="email" value={email} autoComplete="off" maxLength={254} placeholder="hello@example.com"
            data-focus={alias?undefined:''} spellCheck={false} required readOnly={!!alias} onChange={e=>setEmail(e.target.value)}/>
        </Field>
        <Field label={tr('Sender name')}>
          <input name="name" data-focus={alias?'':undefined} defaultValue={alias?.name} placeholder={tr('Optional')} maxLength={80}/>
        </Field>
        <Field label={tr('Send with')}>
          <select value={own?'other':'same'} onChange={e=>{custom(e.target.value==='other');ready(false)}}>
            <option value="same">{owner.email}</option><option value="other">{tr('Other SMTP server')}</option>
          </select>
        </Field>
        {own?<div className="custom-sender">
          <div className="server-line">
            <Field label={tr('Outgoing (SMTP)')}><input spellCheck={false} placeholder="smtp.example.com" value={smtpHost} maxLength={253} required onChange={e=>host(e.target.value)}/></Field>
            <select name="port" aria-label={tr('SMTP port')} defaultValue={alias?.server?.smtpPort||465}>
              <option value={465}>465 · TLS</option><option value={587}>587 · STARTTLS</option>
            </select>
          </div>
          <Field label={tr('SMTP username')}><input name="login" spellCheck={false} placeholder={email||'you@example.com'} defaultValue={alias?.server?.smtpLogin} maxLength={254}/></Field>
          <Field label={tr('SMTP password')}><input name="password" required type="password" autoComplete="new-password" placeholder="••••••••••••" maxLength={512} onChange={e=>ready(!!e.target.value.trim())}/></Field>
        </div>:<small className="alias-hint">{tr('Use an address your provider allows you to send from.')}</small>}
        {error&&<p className="notice danger-text" ref={message} role="alert">{mailProblem(error)}</p>}
      </fieldset>
    </form>
    <footer className="sheet-foot">
      <Button tone="quiet" onClick={close}><ArrowLeft size={15}/>{busy?tr('Cancel'):tr('Back')}</Button><i/>
      <Button type="submit" form="add-sender" tone="main" busy={busy} disabled={!valid}>{busy?tr('Checking connection…'):alias?tr('Save changes'):tr('Add address')}</Button>
    </footer>
  </Sheet>
}
