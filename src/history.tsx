import { useEffect } from 'react'
import { create } from 'zustand'
import { mergeSentPage } from './mailAccounts.ts'
import { addThreadInfo, missingThreads } from './threadHistory.ts'
import { pref, useData, useDemo, useInbox, useView } from './store.ts'
import { refreshMail, useMail } from './sync.ts'
import { Button, IconButton } from './ui.tsx'
import { RotateCcw, Spinner } from './icons.ts'
import { tr } from './i18n.ts'

type Status={busy?:boolean,failed?:boolean,at?:number}
const useHistory=create<Record<string,Status>>(()=>({}))
const active=(id:string)=>useMail.getState().accounts.some(a=>a.id===id&&!a.paused)
async function readSent(id:string,older:boolean,auto:boolean){
  const mail=window.breeze?.mail
  const status=useHistory.getState()[id]
  if(!mail||status?.busy||!active(id)||!useView.getState().saved)return
  if(auto&&status?.at&&Date.now()-status.at<60_000)return
  if(older&&!useData.getState().local.sentCursors?.[id]?.before)return
  useHistory.setState({[id]:{busy:true}})
  try{
    for(let i=0;i<10;i++){
      const cursor=useData.getState().local.sentCursors?.[id]
      const result=await mail.sync(id,cursor,older,true)
      const {local}=useData.getState()
      if(!active(id)||local.sentCursors?.[id]!==cursor||!useView.getState().saved)return
      if(result.error){
        useHistory.setState({[id]:{failed:result.error!=='cancelled',at:Date.now()}})
        return
      }
      const next=mergeSentPage(local,id,result.data)
      if(next!==local)pref({local:next})
      if(older||!result.data.more||next===local)break
    }
    useHistory.setState({[id]:{at:Date.now()}})
  }catch{useHistory.setState({[id]:{failed:true,at:Date.now()}})}
  finally{if(useHistory.getState()[id]?.busy)useHistory.setState({[id]:{}})}
}

const upgrading=new Set<string>()
async function restoreThreads(id:string){
  const mail=window.breeze?.mail
  if(!mail?.threadInfo||upgrading.has(id)||useHistory.getState()[id]?.busy)return
  upgrading.add(id)
  const current=()=>active(id)&&useView.getState().saved&&useView.getState().section==='all'&&useView.getState().inboxMode!=='list'&&useData.getState().box==='local'
  try{
    for(const query of missingThreads(useData.getState().local,id)){
      if(!current())return
      const result=await mail.threadInfo(query)
      if(!current())return
      if(!result.data){
        if(result.error==='unavailable'&&query.sent)continue
        return
      }
      const {local}=useData.getState()
      const next=addThreadInfo(local,query,result.data)
      if(next!==local)pref({local:next})
    }
  }catch{/* Use the saved messages until history can be refreshed again. */}
  finally{upgrading.delete(id)}
}

async function refresh(sentOnly:boolean,older=false,auto=false,account?:string){
  if(!sentOnly&&!auto)await refreshMail(older,false,account)
  const todo=useMail.getState().accounts.filter(a=>!a.paused&&(!account||a.id===account))
  const run=async()=>{
    for(let a=todo.shift();a;a=todo.shift()){
      await readSent(a.id,older,auto)
      if(!sentOnly&&!older)await restoreThreads(a.id)
    }
  }
  await Promise.all([run(),run(),run()])
}

// Sent history is read on demand in Topics, People or Sent. It cannot create
// an inbox notification, a pending task or an AI job.
export function HistoryControl({earlier=false,sentOnly=false,account}:{earlier?:boolean,sentOnly?:boolean,account?:string}){
  const demo=useDemo()
  const {accounts,status}=useMail()
  const history=useHistory()
  const {cursors,sentCursors}=useInbox()
  const active=demo?[]:accounts.filter(a=>!a.paused&&(!account||a.id===account))
  const key=active.map(a=>a.id).join(',')
  useEffect(()=>{
    if(key&&!earlier)void refresh(sentOnly,false,true,account)
  },[key,earlier,sentOnly,account])
  if(!active.length)return null
  const busy=active.some(a=>history[a.id]?.busy||!sentOnly&&status[a.id]?.busy)
  const older=active.some(a=>sentCursors?.[a.id]?.before||!sentOnly&&cursors?.[a.id]?.before)
  const failed=active.filter(a=>history[a.id]?.failed)
  if(earlier)return older||failed.length?<div className="history-load">
    {failed.map(a=><small role="status" key={a.id}>{tr('Earlier sent mail is unavailable for {0}.',a.email)}</small>)}
    {older&&<Button tone="quiet" busy={busy} onClick={()=>void refresh(sentOnly,true,false,account)}>{tr('Load earlier mail')}</Button>}
  </div>:null
  return <IconButton label={tr(busy?'Loading history…':'Refresh history')} disabled={busy} onClick={()=>void refresh(sentOnly,false,false,account)}>
    {busy?<Spinner className="spinner" size={17}/>:<RotateCcw size={17} trigger="parent"/>}
  </IconButton>
}
