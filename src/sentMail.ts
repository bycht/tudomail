import {useEffect} from 'react'
import {create} from 'zustand'
import {mergeSentPage} from './mailAccounts.ts'
import {addThreadInfo,missingThreads} from './threadHistory.ts'
import {canSave,pref,useData} from './store.ts'
import {refreshMail,useMail} from './sync.ts'
import {settleElsewhere} from './elsewhere.ts'
import {tasksOn} from './board.ts'
import {replyKinds} from './cards/spec.ts'
import {serviceName} from './mailboxes.ts'

// The Sent folder of the server, with what other programs and phones sent. It is read where it
// is shown, and while something waits for an answer. It never makes a card or a notification.
type Status={busy?:boolean,failed?:boolean,at?:number}
const useSent=create<Record<string,Status>>(()=>({}))
const open=(id:string)=>useMail.getState().accounts.some(a=>a.id===id&&!a.paused)
const mine=()=>useData.getState().box==='local'&&canSave()

async function readSent(id:string,older:boolean,auto:boolean){
  const mail=window.breeze?.mail,status=useSent.getState()[id]
  if(!mail||status?.busy||!open(id)||!canSave())return
  if(auto&&status?.at&&Date.now()-status.at<60_000)return
  if(older&&!useData.getState().local.sentCursors?.[id]?.before)return
  useSent.setState({[id]:{busy:true}})
  try{
    for(let i=0;i<10;i++){
      const cursor=useData.getState().local.sentCursors?.[id]
      const result=await mail.sync(id,cursor,older,true)
      const {local}=useData.getState()
      if(!open(id)||local.sentCursors?.[id]!==cursor||!canSave())return
      if(result.error){
        // A mailbox without a Sent folder of its own is not a broken connection.
        useSent.setState({[id]:{failed:result.error!=='cancelled'&&result.error!=='unavailable',at:Date.now()}})
        return
      }
      const merged=mergeSentPage(local,id,result.data),next=older?merged:settleElsewhere(merged,result.data.letters)
      if(next!==local)pref({local:next})
      if(older||!result.data.more||merged===local)break
    }
    useSent.setState({[id]:{at:Date.now()}})
  }catch{useSent.setState({[id]:{failed:true,at:Date.now()}})}
  finally{if(useSent.getState()[id]?.busy)useSent.setState({[id]:{}})}
}
const restoring=new Set<string>()
/** Older copies do not know their thread yet. */
async function restoreThreads(id:string){
  const mail=window.breeze?.mail
  if(!mail?.threadInfo||restoring.has(id)||useSent.getState()[id]?.busy)return
  restoring.add(id)
  try{
    for(const query of missingThreads(useData.getState().local,id)){
      if(!open(id)||!mine())return
      const result=await mail.threadInfo(query)
      if(!open(id)||!mine())return
      if(!result.data){
        if(result.error==='unavailable'&&query.sent)continue
        return
      }
      const {local}=useData.getState(),next=addThreadInfo(local,query,result.data)
      if(next!==local)pref({local:next})
    }
  }catch{/* The saved mail is used until the next time. */}
  finally{restoring.delete(id)}
}
async function refreshSent({older=false,auto=false,threads=false}:{older?:boolean,auto?:boolean,threads?:boolean}={}){
  if(older)await refreshMail(true)
  const todo=useMail.getState().accounts.filter(a=>!a.paused)
  const run=async()=>{
    for(let a=todo.shift();a;a=todo.shift()){
      await readSent(a.id,older,auto)
      if(threads&&!older)await restoreThreads(a.id)
    }
  }
  await Promise.all([run(),run(),run()])
}
/** Keeps the Sent folder current while a place that shows it is open. */
export function useSentMail(on:boolean,threads=false){
  const demo=useData(s=>s.box==='demo'),key=useMail(s=>s.accounts.filter(a=>!a.paused).map(a=>a.id).join(','))
  useEffect(()=>{if(on&&!demo&&key)void refreshSent({auto:true,threads})},[on,demo,key,threads])
}
/** Older mail of a conversation or of the Sent folder, from the server. */
export function useEarlier(sentOnly:boolean):{state:'none'|'idle'|'busy'|'bad',name?:string,load:()=>void}{
  const demo=useData(s=>s.box==='demo'),sent=useSent(),accounts=useMail(s=>s.accounts),status=useMail(s=>s.status),sentCursors=useData(s=>s.local.sentCursors),cursors=useData(s=>s.local.cursors)
  const active=demo?[]:accounts.filter(a=>!a.paused),more=active.some(a=>sentCursors?.[a.id]?.before||!sentOnly&&cursors?.[a.id]?.before)
  const busy=active.some(a=>sent[a.id]?.busy||!sentOnly&&status[a.id]?.busy),failed=active.find(a=>sent[a.id]?.failed||!sentOnly&&status[a.id]?.error)
  const load=()=>{if(!busy)void(sentOnly?Promise.all(active.map(a=>readSent(a.id,true,false))):refreshSent({older:true}))}
  return {state:!active.length?'none':busy&&more?'busy':failed?'bad':more?'idle':'none',name:failed&&serviceName(failed.imapHost),load}
}
/** Looks every few minutes whether something on the board was answered from another device. */
export function watchSent(){
  const replies=new Set<string>(replyKinds)
  const check=()=>{
    if(!navigator.onLine||document.visibilityState==='hidden'||!mine()||!useMail.getState().accounts.length)return
    if(tasksOn(useData.getState().local.letters,Date.now()).some(t=>replies.has(t.kind)&&!t.letter.history&&t.letter.remote))void refreshSent({auto:true})
  }
  setInterval(check,5*60_000)
  addEventListener('focus',()=>setTimeout(check,4000))
  setTimeout(check,20_000)
}
