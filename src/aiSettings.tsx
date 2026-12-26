import { tr, known, qty } from './i18n.ts'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { connectAI, cancelConnection, disconnectAI, resumeAI, startChange, cancelChange } from './assistant.ts'
import { dismiss, useAI, useData, useView } from './store.ts'
import { ASTRA_MODEL, eligible, providerNames } from './prepared.ts'
import type { AccountState, APISelection } from './prepared.ts'
import { Button, Field, SelectBox, Sheet } from './ui.tsx'
import { ArrowLeft, ArrowRight, Check, ChevronRight, CircleCheck, ExternalLink, ShieldCheck, SmartMail } from './icons.ts'
import logo from '@lobehub/icons-static-svg/icons/openai.svg'

const problem:Record<NonNullable<AccountState['error']>,string>={
  denied:'Sign-in was declined. Access to your ChatGPT plan is still off.',
  login:'This connection needs to be renewed. Check your account or reconnect with a valid key.',
  offline:'The provider is unreachable. We’ll retry briefly and when your connection returns.',
  expired:'Key verification expired. Please check your key again.',
  limit:'Astra usage limit reached. AI is paused until you resume it. Local codes still work.',
  scope:'Your ChatGPT account has not granted plan usage. Allow plan access to prepare cards.',
  storage:'Protected storage is unavailable. AI actions are off. Check your Windows profile and restart Tudo Mail.',
  connection:'Couldn’t finish connecting. Return to Tudo Mail and try again.',
  unconfirmed:'Signed out on this device. We couldn’t confirm revocation. Remove Tudo Mail in your ChatGPT settings.',
  unavailable:'GPT-6.3 Astra is unavailable. AI is paused and will not switch models.',
  blocked:'OpenAI returned a web page instead of sign-in data (HTTP 403). Check your network or system proxy.',
  policy:'OpenAI denied access. Check your ChatGPT account and workspace permissions.',
  catalog:'GPT-6.3 Astra is unavailable for this ChatGPT account. Check access to this model.',
  legacy:'This connection is paused. Switch to a ChatGPT plan or OpenAI API key with access to GPT-6.3 Astra.',
}
const keyErrors={
  focus:'Return to Tudo Mail and check the key again.',
  key:'OpenAI rejected this API key. Check it and try again.',
  models:'This API key does not list GPT-6.3 Astra. Check model access.',
  endpoint:'Use an OpenAI API key with access to GPT-6.3 Astra.',
  offline:'Couldn’t reach your provider. Check your connection and try again.',
  limit:'This provider is limiting requests. Check your usage before trying again.',
  cancelled:'',expired:problem.expired,
}

function ModelInfo(){
  return <div className="fixed-model">
    <div className="model-name"><span>{tr('Model')}</span><strong>{ASTRA_MODEL}</strong></div>
    <p>{tr('Summaries, actions and custom tools use only GPT-6.3 Astra. Verification and pickup codes stay on this device.')}</p>
  </div>
}

function ChatGPTButton({run}:{run:()=>void}){
  return <Button className="chatgpt-login" onClick={run}><img src={logo} alt=""/>{tr('Continue with ChatGPT')}</Button>
}
function direct(url:string){
  void window.breeze?.visit(url).then(open=>{if(!open)toast.error(tr('Couldn’t open your browser.'))})
}

function PlanTest(){
  const {progress,busy,account,designing}=useAI()
  const [running,setRunning]=useState(false)
  const [result,setResult]=useState<{ok:boolean,text:string}>()
  async function run(){
    if(running||busy||progress.size||designing||account.provider!=='chatgpt'||account.error)return
    setRunning(true)
    setResult(undefined)
    try{
      const answer=await window.breeze!.ai.prepare({
        subject:'Workshop reminder',text:'Please bring your notebook and a pencil to the workshop tomorrow.',
        arrived:Date.now(),lang:useData.getState().lang,
      })
      if('card' in answer&&answer.card){
        setResult({ok:true,text:tr('Sample action created · {0}',answer.card.title)})
        return
      }
      const issue='error' in answer?answer.error:'invalid'
      const text=issue==='invalid'?tr('ChatGPT responded, but the sample did not produce a valid action.'):
        issue==='disabled'||issue==='cancelled'?tr('Couldn’t finish connecting. Return to Tudo Mail and try again.'):known(problem[issue])
      setResult({ok:false,text})
      if(issue==='login'||issue==='limit'||issue==='unavailable'){
        const latest=await window.breeze!.ai.status()
        if(useAI.getState().account===account&&latest.error)useAI.setState({account:latest})
      }
    }catch{setResult({ok:false,text:tr('Couldn’t reach your provider. Check your connection and try again.')})}
    finally{setRunning(false)}
  }
  return <div className="plan-test">
    <Button tone="soft" busy={running} disabled={!!busy||!!progress.size||!!designing} onClick={()=>void run()}>{tr('Test with a sample email')}</Button>
    <p role="status" className={result&&!result.ok?'danger-text':undefined}>{result?.text||tr('Sends only a built-in sample to OpenAI and uses a small amount of your plan.')}</p>
  </div>
}

function Connected({account,change}:{account:AccountState,change:(reuse:boolean)=>void}){
  const {provider,error}=account
  const {progress,busy}=useAI()
  const [confirm,setConfirm]=useState(false)
  const welcome=!!account.welcome
  const plan=provider==='chatgpt'
  const usage=plan?'https://chatgpt.com/settings/usage':provider==='openai'?'https://platform.openai.com/usage':undefined
  const title=plan?(error?tr('ChatGPT plan'):tr('Using ChatGPT plan')):provider==='compatible'?tr('Compatible API'):providerNames[provider!]+' API'
  const detail=plan?account.account:account.base
  const renew=error==='login'||error==='scope'
  if(plan && !error && welcome)return <>
    <section className="sheet-scroll ai-form">
      <div className="ai-summary"><CircleCheck size={22}/><div><h3>{tr('You’re using your ChatGPT plan')}</h3>
        <p>{tr('Summaries appear in Inbox and actions in Today.')}</p></div></div>
      <ModelInfo/>
      <PlanTest/>
    </section>
    <footer className="sheet-foot"><Button tone="quiet" onClick={()=>direct(usage!)}>{tr('Manage usage')}<ExternalLink size={15}/></Button>
      <i/><Button tone="main" onClick={()=>useAI.setState({account:{...account,welcome:false}})}>{tr('Got it')}</Button></footer>
  </>
  return <>
    <section className="sheet-scroll ai-form">
      <div className="ai-summary">
        {plan?<img src={logo} alt=""/>:<ShieldCheck size={22}/>}
        <div><h3>{title}</h3><p>{detail}</p></div>
        <span className={'ai-status'+(error?' paused':'')}>{error?tr('Paused'):tr('Connected')}</span>
      </div>
      <ModelInfo/>
      {!!error && <p className="notice danger-text" role="alert">{known(problem[error])}</p>}
      {!error&&!!progress.size&&<p role="status">{tr('Checking {0}…',qty(progress.size,'message'))}</p>}
      {plan&&!error&&!confirm&&<PlanTest/>}
      {error==='legacy'&&provider==='openai'&&<button className="text-link" disabled={!!busy} onClick={()=>change(true)}>{tr('Check Astra access with saved key')}</button>}
      {error!=='legacy'&&<div className="ai-manage">
        <button className="text-link" disabled={!!busy} onClick={()=>change(false)}>{tr('Change connection')}<ArrowRight size={14}/></button>
        {usage&&<button className="text-link" onClick={()=>direct(usage)}>{tr('Manage usage')} <ExternalLink size={14}/></button>}
      </div>}
      {error!=='legacy'&&<details className="mail-details"><summary>{tr('Data sharing')}<ChevronRight size={14}/></summary>
        <p>{tr('{0} will receive email subjects and text for summaries and actions.',account.base||known(providerNames[provider!]))} {tr('Up to 6,000 characters of text and four short excerpts from earlier messages from the same source. Attachments and detected codes stay on this device.')} {tr('The message date and processing time help interpret deadlines.')}</p>
        <p>{tr('Custom actions also share your request. Interactive tools run locally. Their inputs stay on this device.')}</p>
      </details>}
      {confirm&&<p className="notice" role="status">{tr('Disconnect this {0} and stop sending mail to {1}? Existing cards and drafts will stay on this device.',tr(plan?'account':'key'),known(providerNames[provider!]))}</p>}
    </section>
    <footer className="sheet-foot">
      {confirm?<><Button onClick={()=>setConfirm(false)} disabled={!!busy}>{tr('Cancel')}</Button><i/><Button tone="danger" busy={!!busy} onClick={()=>void disconnectAI()}>{tr('Disconnect AI')}</Button></>:
        busy?<><span>{tr('Waiting for sign-in…')}</span><i/><Button onClick={cancelConnection}>{tr('Cancel')}</Button></>:
        <><Button tone="quiet" onClick={()=>setConfirm(true)}>{tr('Disconnect')}</Button><i/>
          {plan&&renew?<ChatGPTButton run={()=>void connectAI({provider:'chatgpt',returning:true,includeExisting:!account.since})}/>:
            error==='legacy'?<Button tone="main" onClick={()=>change(false)}>{tr('Switch connection')}</Button>:
            error&&!renew?<Button tone="main" onClick={()=>void resumeAI()}>{tr('Resume')}</Button>:<Button tone="main" onClick={dismiss}>{tr('Finish')}</Button>}</>}
    </footer>
  </>
}

export function AISettings(){
  const {account,busy,previous}=useAI()
  const saved=useView(s=>s.saved)
  const total=useData(s=>s.local.letters.filter(l=>eligible(l,s.local)).length)
  const [include,setInclude]=useState(false)
  const [api,setAPI]=useState(false)
  const provider='openai' as const
  const [ready,setReady]=useState(false)
  const [selection,setSelection]=useState<APISelection>()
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
    setSelection(undefined);setReuse(false);setReady(false)
    setAPI(false);warn('');setReturning(true)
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
    // Preserve any pause before clearing errors on the new connection form.
    startChange()
    reset()
    setInclude(false)
    setAPI(keepKey||account.provider==='chatgpt')
    if(keepKey&&account.provider==='openai')void verify(true)
  }
  async function verify(current=false){
    const value=key.current?.value.trim()||''
    if((!value&&!current)||pending.current)return
    pending.current=true
    setChecking(true);warn('')
    try {
      const result=await ai.checkKey({provider,key:value,
        replace:!!useAI.getState().previous,reuse:!!current})
      if(!pending.current)return
      if('error' in result){warn(known(keyErrors[result.error]));key.current?.focus();return}
      if(key.current)key.current.value=''
      setSelection(result);setReuse(!!current);setReady(false)
      if(!result.models.includes(ASTRA_MODEL)){reset();warn(known(keyErrors.models))}
    }catch{warn(known(keyErrors.offline))}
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
  const destination=api?selection?.base||'OpenAI':'OpenAI'
  const notice=problemText||(error==='offline'?tr('Couldn’t reach your provider. Check your connection and try again.'):error?known(problem[error]):'')
  useEffect(()=>{if(notice)alert.current?.scrollIntoView({block:'nearest'})},[notice])
  const blocked=error==='storage'||!saved
  return <Sheet title={tr('AI actions')} headingIcon={<SmartMail size={35} color="#4088ff"/>} className="ai-settings"
    onClose={exit} lock={busy==='disconnecting'}>
    {account.provider?<Connected account={account} change={change}/>:<>
      <section className="sheet-scroll ai-form">
        {previous&&<p>{tr('New requests are paused. Your current connection stays saved until you confirm the change.')}</p>}
        <div className="segments ai-method" role="group" aria-label={tr('Connection method')}>
          <button aria-pressed={!api} disabled={waiting||checking} onClick={()=>{if(api){reset();setAPI(false)}}}>{tr('Subscription')}</button>
          <button aria-pressed={api} disabled={waiting||checking} onClick={()=>{if(!api){reset();setAPI(true)}}}>{tr('API key')}</button>
        </div>
        {!api?<div className="ai-fields" key="plan">
          <div className="ai-summary">
            <img src={logo} alt=""/>
            <div><h3>ChatGPT</h3><p>{tr('Uses your plan or credits')}</p></div>
          </div>
          {account.returning&&<Field label={tr('ChatGPT account')}><select value={returning?'saved':'new'} disabled={waiting} onChange={e=>setReturning(e.target.value==='saved')}>
            <option value="saved">{account.returning===tr('Saved account')?tr('Saved account'):account.returning}</option><option value="new">{tr('Use a different account')}</option>
          </select></Field>}
        </div>:selection?<div className="ai-fields" key="models">
          <div className="ai-verified"><Check size={16}/><span>{tr('GPT-6.3 Astra is available')}</span><button className="text-link" onClick={reset}>{tr('Change key')}</button></div>
          <p>{tr('Your provider bills API usage.')}</p>
        </div>:<form id="verify-key" key="api" className="ai-fields" onSubmit={e=>{e.preventDefault();void verify()}}>
          <Field label={tr('OpenAI API key')}><input ref={key} type="password" placeholder={tr('Paste your API key')} autoComplete="off" spellCheck={false} disabled={checking} maxLength={1024}
            onChange={e=>{warn('');setReady(!!e.target.value.trim())}} required/></Field>
        </form>}
        <ModelInfo/>
        {(!api||selection)&&<>
          {!reuse&&total>0&&<button className="ai-include" role="checkbox" aria-checked={include} onClick={()=>setInclude(!include)} disabled={waiting}>
            <SelectBox active={include}/>{tr('Also include {0}',qty(total,'message'))}</button>}
          <details className="mail-details">
            <summary>{tr('Share email subjects and text with {0}',destination)}<ChevronRight size={14}/></summary>
            <p>{tr('Up to 6,000 characters of text and four short excerpts from earlier messages from the same source. Attachments and detected codes stay on this device.')} {tr('The message date and processing time help interpret deadlines.')}</p>
            <p>{tr('Custom actions also share your request. Interactive tools run locally. Their inputs stay on this device.')}</p>
          </details>
        </>}
        {!!notice&&<p ref={alert} className="notice danger-text" role="alert">{notice}</p>}
        {waiting&&!api&&<p role="status">{tr('Finish signing in with ChatGPT in your browser.')}</p>}
      </section>
      <footer className="sheet-foot">
        {checking||waiting?<><Button tone="quiet" onClick={stop}>{tr('Cancel')}</Button><i/><Button busy>{checking?tr('Checking key'):tr('Connecting')}</Button></>:
        <><Button tone="quiet" onClick={selection&&!reuse?reset:exit}><ArrowLeft size={15}/>{tr('Back')}</Button><i/>
          {blocked?null:!api?<ChatGPTButton run={()=>void connectAI({provider:'chatgpt',returning,includeExisting:include})}/>:
            selection?<Button tone="main" onClick={()=>void connectAI({provider,id:selection.id,model:ASTRA_MODEL,includeExisting:include})}>{reuse?tr('Use GPT-6.3 Astra'):previous?tr('Switch connection'):tr('Connect API key')}</Button>:
            <Button type="submit" form="verify-key" tone="main" disabled={!ready}>{tr('Check key')}<ArrowRight size={15}/></Button>}
        </>}
      </footer>
    </>}
  </Sheet>
}
export function AIRow({open}:{open:()=>void}){
  const {account}=useAI()
  return <button className="setting" onClick={open}><SmartMail size={18} trigger="parent"/><span>{tr('AI actions')}</span>
    <small>{account.error&&account.provider?tr('Paused'):account.provider?known(providerNames[account.provider]):tr('Connect')}</small><ChevronRight size={16}/></button>
}
