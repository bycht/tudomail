import {useEffect,useRef,useState} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib,Spin} from '../ui/parts.tsx'
import {Linked} from '../ui/Linked.tsx'
import {inbox,useAI,useData} from '../store.ts'
import {useView,view} from '../view.ts'
import {closeOver} from '../stage.ts'
import {cancelConnection,connectAI,isConnected,lookBack} from '../assistant.ts'
import {ASTRA_MODEL,eligible,type APIResult} from '../prepared.ts'
import {aiTrouble} from '../aiState.ts'
import {toast} from '../toast.ts'
import {AiWays} from './Settings.tsx'
import {Over} from './Over.tsx'
import {onShut} from './shut.ts'

// Connecting the reader's own AI. Nothing is sent before this, and it says what will be.
type Step='pick'|'wait'|'key'|'done'
const shut=()=>closeOver('net',()=>view({ai:undefined,aiStep:undefined}))
export function ConnectBox(){
  return useView(s=>s.ai)?<Box/>:null
}
const keyTrouble=(error:Extract<APIResult,{error:string}>['error'])=>error==='key'?tr('OpenAI says this key is wrong. See whether a piece is missing'):error==='models'?tr('This key cannot use GPT-6.3 Astra'):error==='limit'?tr('OpenAI is limiting this key right now'):
  error==='endpoint'?tr('Only a key from OpenAI works here'):error==='focus'||error==='expired'?tr('Check it once more'):tr('Can’t reach OpenAI. Check your network')
function Box(){
  const first=useView(s=>s.aiStep),{account,busy}=useAI(),[step,go]=useState<Step>(first==='key'?'key':'pick'),[key,setKey]=useState(''),[bad,setBad]=useState(''),[checking,check]=useState(false),[old,setOld]=useState(true),turn=useRef(0),welcome=useRef(useView.getState().welcome)
  const letters=useData(s=>s.local.letters),earlier=letters.filter(l=>l.history&&eligible(l,inbox())).length,wrong=aiTrouble(account)
  const leave=()=>{turn.current++;if(busy==='connecting')cancelConnection();window.breeze?.ai.clearKey();void shut()}
  useEffect(()=>onShut('net',leave))
  const desktop=()=>{
    if(window.breeze?.ai)return true
    toast(tr('AI can only be connected in the desktop app'),{icon:'Sparkles'})
    return false
  }
  const plan=async()=>{
    if(!desktop())return
    const token=++turn.current
    setBad('')
    go('wait')
    const error=await connectAI({provider:'chatgpt',returning:!!useAI.getState().account.returning,includeExisting:false})
    if(token!==turn.current)return
    if(!error)go('done')
    else{setBad(aiTrouble({provider:'chatgpt',error})?.text||tr('It was not connected. Try once more'));go('pick')}
  }
  const verify=async()=>{
    const ai=window.breeze?.ai
    if(!key.trim()||checking||!desktop()||!ai)return
    const token=++turn.current
    check(true)
    setBad('')
    const result=await ai.checkKey({provider:'openai',key:key.trim(),replace:await isConnected()}).catch(()=>({error:'offline' as const}))
    if(token!==turn.current)return
    if('error' in result){check(false);setBad(keyTrouble(result.error));return}
    if(!result.models.includes(ASTRA_MODEL)){check(false);setBad(keyTrouble('models'));return}
    const error=await connectAI({provider:'openai',id:result.id,model:ASTRA_MODEL,includeExisting:false})
    if(token!==turn.current)return
    check(false)
    if(error){setBad(aiTrouble({provider:'openai',error})?.text||tr('It was not connected. Try once more'));return}
    setKey('')
    go('done')
  }
  useEffect(()=>{if(first==='plan')void plan()},[])
  const done=step==='done',planned=account.provider==='chatgpt',via=planned?'ChatGPT':'OpenAI API key',name=step==='pick'?tr('Let AI read along'):step==='wait'?tr('Sign in in the browser'):step==='key'?tr('Enter an API key'):via
  return <Over name="net" shut={tr('Close')} onShut={leave} z={52} step={step}><section className="tk-dialog tk-join" role="dialog" aria-label={name} data-box="">
    <header>{(step==='wait'||step==='key')&&<Ib icon="ArrowLeft" label={tr('Back')} tip={false} style={{marginLeft:-8}} onClick={()=>{turn.current++;cancelConnection();check(false);setBad('');go('pick')}}/>}<h2>{name}</h2><Ib icon="XMark" label={tr('Close')} tip={false} onClick={leave}/></header>
    {step==='pick'&&<><p className="tk-dim">{tr('Once connected, it reads new mail for you and turns what needs doing into cards.')}</p>{(bad||wrong)&&<div className="tk-note is-bad"><Icon name="ExclamationTriangle"/><span>{bad||wrong!.text}</span></div>}<AiWays pick={way=>{if(way==='plan')void plan();else{setBad('');go('key')}}}/>
      <p className="tk-sub">{tr('Only the subject and the first 6,000 characters are sent, and mail in another language in full to translate it. Attachments, codes and pickup numbers never are.')}</p><footer><Btn tone="quiet" onClick={leave}>{welcome.current?tr('Not now'):tr('Cancel')}</Btn></footer></>}
    {(step==='wait'||done)&&<div className="tk-empty" style={{padding:'12px 0'}}><Linked on={done}><Icon name={done&&!planned?'Key':'ChatBubbleLeftRight'}/></Linked>{done?<div><b>{tr('All connected')}</b><p>{planned?account.account?tr('Using the plan of {0}',account.account):tr('Using your ChatGPT plan'):tr('Paid by use, the bill is with OpenAI')}</p></div>:
      <div><b>{tr('ChatGPT is open in the browser')}</b><p>{tr('Agree over there, then come back here.')}</p></div>}</div>}
    {step==='wait'&&<footer><Btn tone="quiet" onClick={()=>{turn.current++;cancelConnection();go('pick')}}>{tr('Don’t sign in')}</Btn><Btn icon="ArrowTopRightOnSquare" onClick={()=>{turn.current++;cancelConnection();void plan()}}>{tr('Open it again')}</Btn></footer>}
    {step==='key'&&<form onSubmit={e=>{e.preventDefault();void verify()}} style={{display:'contents'}} autoComplete="off"><label className="tk-label"><span>OpenAI API key</span><span className={clsx('tk-field',bad&&'is-bad')}><input type="password" value={key} placeholder="sk-" maxLength={1024} autoComplete="off" spellCheck={false} readOnly={checking} onChange={e=>{setKey(e.target.value);setBad('')}} aria-label="OpenAI API key"/></span>
        {bad?<span className="tk-help is-bad"><Icon name="ExclamationTriangle" size={14}/>{bad}</span>:<span className="tk-help">{tr('One that may use GPT-6.3 Astra. It stays on this computer, encrypted by the system')}</span>}</label>
      <footer><Btn tone="quiet" onClick={()=>{turn.current++;window.breeze?.ai.cancel();check(false);go('pick')}}>{tr('Back')}</Btn><button className="tk-btn is-pri" type="submit" disabled={!key.trim()||checking}>{checking&&<Spin/>}<span>{checking?tr('Checking it'):tr('Check it')}</span></button></footer></form>}
    {done&&<>{earlier>0&&<label className="tk-check tk-host" style={{cursor:'pointer'}}><input className="tk-box" type="checkbox" checked={old} onChange={()=>setOld(!old)}/><span>{earlier===1?tr('Read the email that is already here too'):tr('Read the {0} emails that are already here too',earlier)}</span></label>}
      <footer><Btn tone="pri" onClick={()=>{if(old)void lookBack();void shut()}}>{tr('Start reading')}</Btn></footer></>}
  </section></Over>
}
