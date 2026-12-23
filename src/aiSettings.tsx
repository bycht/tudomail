import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { connectAI, cancelConnection, disconnectAI, resumeAI, startChange, cancelChange } from './assistant.ts'
import { dismiss, useAI, useData, useView } from './store.ts'
import { eligible, providerNames } from './prepared.ts'
import type { AccountState, APIProvider, APISelection } from './prepared.ts'
import { Button, Field, SelectBox, Sheet } from './ui.tsx'
import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleCheck, ExternalLink, Lock, ShieldCheck, SmartMail } from './icons.ts'
import logo from '@lobehub/icons-static-svg/icons/openai.svg'

const problem:Record<NonNullable<AccountState['error']>,string>={
  denied:'Sign-in was declined. Access to your ChatGPT plan is still off.',
  login:'This connection needs to be renewed. Check your account or reconnect with a valid key.',
  offline:'The provider is unreachable. We’ll retry briefly and when your connection returns.',
  expired:'Key verification expired. Please check your key again.',
  limit:'Your provider reported a usage limit. New requests are paused. Review your usage before resuming.',
  scope:'Your ChatGPT account has not granted plan usage. Allow plan access to prepare cards.',
  storage:'Protected storage is unavailable. AI actions are off. Check your Windows profile and restart Breeze Mail.',
  connection:'Couldn’t finish connecting. Return to Breeze Mail and try again.',
  unconfirmed:'Signed out on this device. We couldn’t confirm revocation. Remove Breeze Mail in your ChatGPT settings.',
  unavailable:'This model or account can’t process requests right now. Check access or choose another connection.',
}
const keyErrors={
  focus:'Return to Breeze Mail and check the key again.',
  key:'The key was rejected. Check the key and the selected provider.',
  models:'No supported chat models were found. Check the endpoint and model permissions.',
  endpoint:'Enter an HTTPS base URL without credentials or query parameters. Local servers can use HTTP.',
  offline:'Couldn’t reach this provider. Check your connection and the base URL.',
  limit:'This provider is limiting requests. Check your usage before trying again.',
  cancelled:'',expired:problem.expired,
}

function ChatGPTButton({run}:{run:()=>void}){
  return <Button className="chatgpt-login" onClick={run}><img src={logo} alt=""/>Continue with ChatGPT</Button>
}
function direct(url:string){
  void window.breeze?.visit(url).then(open=>{if(!open)toast.error('Couldn’t open your browser.')})
}

function Connected({account,change}:{account:AccountState,change:(reuse:boolean)=>void}){
  const {provider,model,error}=account
  const {progress,busy}=useAI()
  const [confirm,setConfirm]=useState(false)
  const welcome=!!account.welcome
  const plan=provider==='chatgpt'
  const usage=plan?'https://chatgpt.com/settings/usage':provider==='openai'?'https://platform.openai.com/usage':
    provider==='claude'?'https://platform.claude.com/usage':undefined
  const title=plan?(error?'ChatGPT plan':'Using ChatGPT plan'):provider==='compatible'?'Compatible API':providerNames[provider!]+' API'
  const detail=plan?account.account:account.base
  const renew=error==='login'||error==='scope'
  if(plan && !error && welcome)return <>
    <section className="sheet-scroll ai-form">
      <div className="ai-summary"><CircleCheck size={22}/><div><h3>You’re using your ChatGPT plan</h3>
        <p>Eligible requests use your ChatGPT plan or credits. Manage limits in ChatGPT settings.</p></div></div>
      <p>New cards will appear in Today as mail arrives in your local inbox. You review replies before sending.</p>
    </section>
    <footer className="sheet-foot"><Button tone="quiet" onClick={()=>direct(usage!)}>Manage usage<ExternalLink size={15}/></Button>
      <i/><Button tone="main" onClick={()=>useAI.setState({account:{...account,welcome:false}})}>Got it</Button></footer>
  </>
  return <>
    <section className="sheet-scroll ai-form">
      <div className="ai-summary">
        {plan?<img src={logo} alt=""/>:<ShieldCheck size={22}/>}
        <div><h3>{title}</h3><p>{detail}</p></div>
        <span className={'ai-status'+(error?' paused':'')}>{error?'Paused':'Connected'}</span>
      </div>
      {model&&<div className="model-name"><span>Model</span> <strong>{model}</strong>
        {!plan&&<button className="text-link" disabled={!!busy} onClick={()=>change(true)}>Change model</button>}
      </div>}
      {!!error && <p className="notice danger-text" role="alert">{problem[error]}</p>}
      {!error&&<p role="status">{progress.size?`Checking ${progress.size} ${progress.size===1?'message':'messages'}…`:'New mail is checked automatically.'} Prepared cards appear in Today. {plan?'Eligible requests use your ChatGPT plan or credits.':'Your API provider bills requests to this key.'}</p>}
      <div className="ai-manage">
        <button className="text-link" disabled={!!busy} onClick={()=>change(false)}>Change connection<ArrowRight size={14}/></button>
        {usage&&<button className="text-link" onClick={()=>direct(usage)}>Manage usage <ExternalLink size={14}/></button>}
      </div>
      <div className="hint-row"><ShieldCheck size={16}/>Only subject lines and trimmed message text are shared. Attachments and detected sign-in codes stay on this device. You approve every reply.</div>
      {confirm&&<p className="notice" role="status">Disconnect this {plan?'account':'key'} and stop sending mail to {providerNames[provider!]}? Existing cards and drafts will stay on this device.</p>}
    </section>
    <footer className="sheet-foot">
      {confirm?<><Button onClick={()=>setConfirm(false)} disabled={!!busy}>Cancel</Button><i/><Button tone="danger" busy={!!busy} onClick={()=>void disconnectAI()}>Disconnect AI</Button></>:
        busy?<><span>Waiting for sign-in…</span><i/><Button onClick={cancelConnection}>Cancel</Button></>:
        <><Button tone="quiet" onClick={()=>setConfirm(true)}>Disconnect</Button><i/>
          {plan&&renew?<ChatGPTButton run={()=>void connectAI({provider:'chatgpt',returning:true,includeExisting:!account.since})}/>:
            error&&!renew?<Button tone="main" onClick={()=>void resumeAI()}>Resume</Button>:<Button tone="main" onClick={dismiss}>Done</Button>}</>}
    </footer>
  </>
}

export function AISettings(){
  const {account,busy,previous}=useAI()
  const saved=useView(s=>s.saved)
  const total=useData(s=>s.local.letters.filter(l=>eligible(l,s.local)).length)
  const [include,setInclude]=useState(false)
  const [api,setAPI]=useState(false)
  const [provider,setProvider]=useState<APIProvider>('openai')
  const [base,setBase]=useState('')
  const [ready,setReady]=useState(false)
  const [selection,setSelection]=useState<APISelection>()
  const [model,setModel]=useState('')
  const [returning,setReturning]=useState(true)
  const [problemText,warn]=useState('')
  const [checking,setChecking]=useState(false)
  const [reuse,setReuse]=useState(false)
  const key=useRef<HTMLInputElement>(null)
  const pending=useRef(false)
  const alert=useRef<HTMLParagraphElement>(null)
  const waiting=busy==='connecting'
  const ai=window.breeze!.ai
  useEffect(()=>{
    if(!account.provider)return
    setSelection(undefined);setModel('');setReuse(false);setReady(false)
    setAPI(false);setProvider('openai');setBase('');warn('');setReturning(true)
  },[account.provider])
  useEffect(()=>()=>{
    if(pending.current)ai.cancel()
    cancelConnection()
    ai.clearKey()
    cancelChange()
    useAI.setState(s=>({account:{...s.account,welcome:false}}))
  },[ai])
  function reset(){
    if(key.current)key.current.value=''
    setSelection(undefined);setReady(false);warn('');setReuse(false)
    ai.clearKey()
    useAI.setState(s=>s.account.error!=='storage'?{account:{...s.account,error:undefined}}:s)
  }
  function change(keepKey:boolean){
    reset()
    startChange()
    setInclude(false)
    setAPI(keepKey||account.provider==='chatgpt')
    if(keepKey&&account.provider&&account.provider!=='chatgpt'){
      setProvider(account.provider)
      setBase(account.base||'')
      void verify(account.provider)
    }
  }
  async function verify(current?:APIProvider){
    const value=key.current?.value.trim()||''
    if((!value&&!current)||pending.current)return
    pending.current=true
    setChecking(true);warn('')
    try {
      const result=await ai.checkKey({provider:current||provider,key:value,base:provider==='compatible'?base.trim():undefined,
        replace:!!useAI.getState().previous,reuse:!!current})
      if(!pending.current)return
      if('error' in result){warn(keyErrors[result.error]);key.current?.focus();return}
      if(key.current)key.current.value=''
      setSelection(result);setReuse(!!current);setReady(false)
      setModel(current&&account.model&&result.models.includes(account.model)?account.model:result.models[0])
    }catch{warn(keyErrors.offline)}
    finally{pending.current=false;setChecking(false)}
  }
  function stop(){
    if(checking){pending.current=false;ai.cancel();setChecking(false)}
    else cancelConnection()
  }
  function exit(){
    if(checking||waiting)stop()
    if(previous){reset();cancelChange();return}
    dismiss()
  }
  const {error}=account
  const destination=api?selection?.base||providerNames[provider]:'OpenAI'
  const notice=problemText||(error==='offline'?'Couldn’t reach your provider. Check your connection and try again.':error?problem[error]:'')
  useEffect(()=>{if(notice)alert.current?.scrollIntoView({block:'nearest'})},[notice])
  const blocked=error==='storage'||!saved
  return <Sheet title="AI actions" subtitle="Prepare action cards automatically in Today." headingIcon={<SmartMail size={35} color="#4088ff"/>} className="ai-settings"
    onClose={exit} lock={busy==='disconnecting'}>
    {account.provider?<Connected account={account} change={change}/>:<>
      <section className="sheet-scroll ai-form">
        {previous&&<p>New requests are paused. Your current connection stays saved until you confirm the change.</p>}
        <div className="segments ai-method" role="group" aria-label="Connection method">
          <button aria-pressed={!api} disabled={waiting||checking} onClick={()=>{if(api){reset();setAPI(false)}}}>Subscription</button>
          <button aria-pressed={api} disabled={waiting||checking} onClick={()=>{if(!api){reset();setAPI(true)}}}>API key</button>
        </div>
        {!api?<div className="ai-fields" key="plan">
          <div className="ai-summary">
            <img src={logo} alt=""/>
            <div><h3>ChatGPT</h3><p>Use your eligible plan or credits. Sign in securely in your browser.</p></div>
          </div>
          {account.returning&&<Field label="ChatGPT account"><select value={returning?'saved':'new'} disabled={waiting} onChange={e=>setReturning(e.target.value==='saved')}>
            <option value="saved">{account.returning}</option><option value="new">Use a different account</option>
          </select></Field>}
          <p>For Claude, use an Anthropic API key. API usage is billed separately.</p>
        </div>:selection?<div className="ai-fields" key="models">
          <div className="ai-verified"><Check size={16}/><span>{providerNames[provider]} models available</span><button className="text-link" onClick={reset}>Change key</button></div>
          <Field label="Model"><select value={model} onChange={e=>setModel(e.target.value)}>{selection.models.map(id=><option key={id}>{id}</option>)}</select></Field>
          <p>Your provider bills requests to this API key at the selected model’s rates.</p>
        </div>:<form id="verify-key" key="api" className="ai-fields" onSubmit={e=>{e.preventDefault();void verify()}}>
          <Field label="Provider"><select value={provider} disabled={checking} onChange={e=>{reset();setProvider(e.target.value as APIProvider)}}>
            <option value="openai">OpenAI</option><option value="claude">Anthropic · Claude</option><option value="compatible">OpenAI-compatible</option>
          </select></Field>
          {provider==='compatible'&&<Field label="Base URL"><input type="url" required placeholder="https://api.example.com/v1" autoComplete="off" spellCheck={false} disabled={checking} value={base} onChange={e=>{setBase(e.target.value);warn('')}}/></Field>}
          <Field label="API key"><input ref={key} type="password" placeholder="Paste your API key" autoComplete="off" spellCheck={false} disabled={checking} maxLength={1024}
            onChange={e=>{warn('');setReady(!!e.target.value.trim())}} required/></Field>
          <p>We’ll check your model list without sending any mail. Your API provider bills usage separately.</p>
          <div className="hint-row"><Lock size={16}/>Windows encrypts the key on this device when you connect.</div>
        </form>}
        {(!api||selection)&&<>
          {!reuse&&total>0&&<button className="ai-include" role="checkbox" aria-checked={include} onClick={()=>setInclude(!include)} disabled={waiting}>
            <SelectBox active={include}/>Include {total} existing {total===1?'message':'messages'} in my local inbox</button>}
          <div className="hint-row"><ShieldCheck size={16}/><span>Breeze sends the subject and up to 6,000 characters per eligible email to <strong>{destination}</strong>. Attachments and detected sign-in codes stay here. You approve every reply.</span></div>
        </>}
        {!!notice&&<p ref={alert} className="notice danger-text" role="alert">{notice}</p>}
        {waiting&&!api&&<p role="status">Finish signing in with ChatGPT in your browser.</p>}
      </section>
      <footer className="sheet-foot">
        {checking||waiting?<><Button tone="quiet" onClick={stop}>Cancel</Button><i/><Button busy>{checking?'Checking key':'Connecting'}</Button></>:
        <><Button tone="quiet" onClick={selection&&!reuse?reset:exit}><ArrowLeft size={15}/>Back</Button><i/>
          {blocked?null:!api?<ChatGPTButton run={()=>void connectAI({provider:'chatgpt',returning,includeExisting:include})}/>:
            selection?<Button tone="main" disabled={!model} onClick={()=>void connectAI({provider,id:selection.id,model,includeExisting:include})}>{reuse?'Save model':previous?'Switch connection':'Connect API key'}</Button>:
            <Button type="submit" form="verify-key" tone="main" disabled={!ready||provider==='compatible'&&!base.trim()}>Check key<ArrowRight size={15}/></Button>}
        </>}
      </footer>
    </>}
  </Sheet>
}
export function AIRow({open}:{open:()=>void}){
  const {account}=useAI()
  return <button className="setting" onClick={open}><SmartMail size={18} trigger="parent"/><span>AI actions</span>
    <small>{account.error&&account.provider?'Paused':account.provider?providerNames[account.provider]:'Connect'}</small><ChevronRight size={16}/></button>
}
