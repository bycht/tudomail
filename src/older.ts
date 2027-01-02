import {useState} from 'react'
import {useData} from './store.ts'
import {refreshMail,useMail} from './sync.ts'
import {serviceName} from './mailboxes.ts'

/** Fetching mail from before the first sync. */
export function useOlder():{state:'none'|'idle'|'busy'|'bad',name?:string,load:()=>void}{
  const demo=useData(s=>s.box==='demo'),cursors=useData(s=>s.local.cursors),accounts=useMail(s=>s.accounts),status=useMail(s=>s.status)
  const [busy,set]=useState(false),[asked,ask]=useState(false)
  const open=accounts.filter(a=>!a.paused&&cursors?.[a.id]?.before),broken=asked?open.find(a=>status[a.id]?.error):undefined
  const load=()=>{
    if(busy)return
    ask(true)
    set(true)
    void refreshMail(true).finally(()=>set(false))
  }
  return {state:demo||!open.length&&!busy?'none':busy?'busy':broken?'bad':'idle',name:broken&&serviceName(broken.imapHost),load}
}
