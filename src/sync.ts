import {create} from 'zustand'
import {toast} from './toast.ts'
import {tr,type Message} from './i18n.ts'
import {canSave,pref,useData,useStorage} from './store.ts'
import {readKept,remark} from './safe.ts'
import {useView} from './view.ts'
import {assignLabels} from './identities.ts'
import {mergePage,withoutAccount,type AccountChange,type AliasSetup,type MailAccount,type MailEvent,type MailProblem,type MailSetup} from './mailAccounts.ts'

const problems:Record<MailProblem,Message>={
  invalid:'Check the address, login and server settings.',
  duplicate:'This address is already connected.',
  storage:'Couldn’t save mail settings. Check storage and restart the app.',
  incoming:'Check the IMAP server, port and connection.',
  outgoing:'Check the SMTP server, port and connection.',
  login:'IMAP sign-in failed. Check your login and app password.',
  smtpLogin:'SMTP sign-in failed. Check your sending credentials.',
  offline:'Connection failed. Try again when online.',
  cancelled:'Cancel',busy:'Please try again in a moment.',account:'Select an active sending account.',
  recipient:'Check the recipient’s email address.',rejected:'The server declined this message. Your draft is saved.',
  uncertain:'Delivery is uncertain. Check Sent with your provider before retrying.',
  file:'Couldn’t access the attachment.',gone:'The email is no longer in the mailbox.',throttled:'The mailbox asks to be checked less often. Try again in a while.',unavailable:'Return to Tako Mail and try again.',
}
export const mailProblem=(error:MailProblem)=>tr(problems[error])
/** until: when a provider that is asked too often is asked again. full: it has no room for new mail. */
type Status={busy?:boolean, error?:MailProblem, at?:number, checkedAt?:number, until?:number, full?:boolean}
/** outbox lists drafts that are on their way, newest last. undoSend takes back the newest one. */
type MailState={accounts:MailAccount[],status:Record<string,Status>,error?:MailProblem,changing?:boolean,outbox:string[],undoSend?:()=>void}
export const useMail=create<MailState>(()=>({accounts:[],status:{},outbox:[]}))
const {setState:update,getState:state}=useMail
function setAccounts(accounts:MailAccount[]){
  const current=useData.getState().labels
  const labels=assignLabels(accounts,current)
  if(labels!==current)pref({labels})
  update({accounts})
}
const setStatus=(id:string,patch:Status)=>update(s=>({status:{...s.status,[id]:{...s.status[id],...patch}}}))
const pauseFor=15*60_000
const failures=new Map<string,number>()
const nextAttempt=new Map<string,number>()
const wakeTimers=new Map<string,number>()
const dirty=new Set<string>()
const dropped=new Map<string,number>()
function mailChanged({id,type}:MailEvent){
  if(!available(id))return
  window.clearTimeout(wakeTimers.get(id))
  if(type==='new'){
    dirty.add(id)
    dropped.delete(id)
  }else dropped.set(id,(dropped.get(id)||0)+1)
  const delay=dirty.has(id)?250:Math.min(60_000,1500*2**Math.min(6,dropped.get(id)||0))
  wakeTimers.set(id,window.setTimeout(()=>{
    wakeTimers.delete(id)
    if(!navigator.onLine||!available(id)||state().status[id]?.error==='login')return
    if(state().status[id]?.busy){dirty.add(id);return}
    dirty.delete(id)
    void receive(id)
  },delay))
}
function available(id:string){return state().accounts.some(a=>a.id===id&&!a.paused)}
function resetStatus(id:string){
  window.clearTimeout(wakeTimers.get(id))
  wakeTimers.delete(id);dirty.delete(id);dropped.delete(id)
  failures.delete(id);nextAttempt.delete(id)
  update(s=>{const status={...s.status};delete status[id];return {status}})
}

async function receive(id:string,older=false,automatic=false){
  const client=window.breeze?.mail
  if(!client||!canSave()||!available(id)||state().status[id]?.busy)return
  if(automatic&&(nextAttempt.get(id)||0)>Date.now())return
  setStatus(id,{busy:true})
  let error:MailProblem|undefined
  let live=false,full:boolean|undefined
  let checkedAt:number|undefined
  try{
    // Persist a page and its high-water mark together. Each account advances independently.
    for(let page=0;page<10;page++){
      const cursor=useData.getState().local.cursors?.[id]
      if(older&&!cursor?.before)break
      const started=Date.now()
      const result=await client.sync(id,cursor,older)
      if(!available(id)||!canSave())return
      if(result.error){error=result.error;break}
      live=!!result.data.live
      full=result.data.full??full
      const {local}=useData.getState()
      if(local.cursors?.[id]!==cursor)return
      const next=mergePage(local,id,result.data,Date.now(),older)
      if(next!==local){
        pref({local:next})
        if(result.data.letters.length)useView.setState({now:Date.now()})
      }
      // A history fetch or a partial catch-up cannot rule out a newer reply.
      if(!older&&!result.data.more&&!dirty.has(id))checkedAt=started
      if(!result.data.more||older||next===local)break
      if(page===9)dirty.add(id)
    }
  }catch{error='offline'}
  finally{
    if(available(id)){
      if(error&&error!=='cancelled'&&error!=='busy'){
        const n=(failures.get(id)||0)+1
        failures.set(id,n)
        nextAttempt.set(id,Date.now()+(error==='login'?Infinity:error==='throttled'?pauseFor:Math.min(15,2**(n-1))*60_000))
        setStatus(id,{busy:false,error,until:error==='throttled'?nextAttempt.get(id):undefined})
      }else if(!error){
        failures.delete(id);nextAttempt.set(id,Date.now()+(live?4*60_000:45_000))
        setStatus(id,{busy:false,error:undefined,until:undefined,at:Date.now(),...(older?{}:{checkedAt}),...(full===undefined?{}:{full})})
      }else setStatus(id,{busy:false})
      if(error==='busy')mailChanged({id,type:'closed'})
      else if(!error&&dirty.has(id))mailChanged({id,type:'new'})
    }
  }
}

export async function refreshMail(older=false,automatic=false,accountId?:string){
  const accounts=state().accounts.filter(a=>!a.paused&&(!accountId||a.id===accountId))
  const worker=async()=>{
    for(let account=accounts.shift();account;account=accounts.shift())await receive(account.id,older,automatic)
  }
  await Promise.all([worker(),worker(),worker()])
}
/** After a damaged file: fetch page by page until as much is here as before, with the reader's marks on it. */
export async function receiveAll(total:number){
  const marks=readKept()?.marks||{}
  const stop=useData.subscribe((next,prev)=>{
    if(next.local.letters===prev.local.letters)return
    const letters=remark(next.local.letters,marks)
    if(letters!==next.local.letters)pref({local:{...next.local,letters}})
  })
  const count=()=>useData.getState().local.letters.length
  await refreshMail()
  for(let last=-1;count()<total&&count()!==last&&state().accounts.length;){
    last=count()
    await refreshMail(true)
  }
  stop()
  if(useStorage.getState().again!==undefined)useStorage.setState({again:undefined})
}
export async function startMail(){
  const client=window.breeze?.mail
  if(!client)return
  try{
    const result=await client.list()
    if(result.error){update({error:result.error});return}
    setAccounts(result.data)
  }catch{update({error:'unavailable'});return}
  client.onChange?.(mailChanged)
  const check=()=>{if(navigator.onLine)void refreshMail(false,true)}
  check()
  window.setInterval(check,60_000)
  window.addEventListener('focus',check)
  window.addEventListener('online',()=>{for(const [id,when] of nextAttempt)if(Number.isFinite(when))nextAttempt.delete(id);check()})
}

export async function saveAccount(input:MailSetup):Promise<MailProblem|undefined>{
  const client=window.breeze?.mail
  if(!client||!canSave())return 'storage'
  if(state().changing)return 'busy'
  update({changing:true})
  try{
    const result=await client.save(input)
    if(result.error)return result.error
    setAccounts(result.data)
    const id=input.id||result.data.at(-1)!.id
    resetStatus(id)
    void receive(id)
  }catch{return 'offline'}
  finally{update({changing:false})}
}
export async function saveAlias(input:AliasSetup):Promise<MailProblem|undefined>{
  const client=window.breeze?.mail
  if(!client||!canSave())return 'storage'
  if(state().changing)return 'busy'
  update({changing:true})
  try{
    const result=await client.saveAlias(input)
    if(result.error)return result.error
    setAccounts(result.data)
  }catch{return 'offline'}
  finally{update({changing:false})}
}
export async function changeAccount(id:string,action:AccountChange){
  const client=window.breeze?.mail
  if(!client||state().changing)return false
  update({changing:true})
  try{
    const result=await client.change(id,action)
    if(result.error){toast.error(mailProblem(result.error));return false}
    setAccounts(result.data)
    if(action!=='default'&&action!=='removeAlias')resetStatus(id)
    if(action==='remove'){
      pref(s=>({local:withoutAccount(s.local,id)}))
      toast.success(tr('Account removed'))
    }
    if(action==='resume')void receive(id)
    return true
  }catch{toast.error(mailProblem('offline'));return false}
  finally{update({changing:false})}
}
