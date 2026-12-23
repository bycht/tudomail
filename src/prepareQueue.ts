import type { Inbox, Letter } from './model.ts'
import type { MailExcerpt, Preparation } from './prepared.ts'
import { eligible, excerpt } from './prepared.ts'

type QueuePort={
  read():Inbox
  write(next:Inbox):void
  prepare(mail:MailExcerpt):Promise<Preparation>
  cancel():void
  progress(ids:ReadonlySet<string>):void
  pause(error:'login'|'offline'|'limit'|'unavailable'):void
}

function apply(l:Letter,result:Preparation):Letter {
  if('error' in result)return {...l,reviewed:'fallback'}
  const plan=result.card
  if(!plan)return {...l,kind:'read',action:undefined,extra:undefined,reviewed:'none'}
  return {...l,kind:'action',plan,action:plan.title,extra:plan.detail||undefined}
}

// One request at a time per device, independent of the active folder or window.
// The persisted result (including "nothing to do") is the deduplication marker.
export function createPreparationQueue(port:QueuePort) {
  let invalidCount=0
  let since=0
  const included=(l:Letter,box:Inbox)=>!l.history&&(!since||(l.arrived||0)>=since)&&eligible(l,box)
  let running=false
  let active:Letter|undefined
  let revision=0
  let debounce=false
  let pending=new Set<string>()
  function progress(ids:string[]) {
    if(ids.length===pending.size && ids.every(id=>pending.has(id)))return
    pending=new Set(ids)
    port.progress(pending)
  }
  function stop(){
    running=false
    revision++
    if(active)port.cancel()
    active=undefined
    progress([])
  }
  function sync(){
    if(!running)return
    const box=port.read()
    const todo=box.letters.filter(l=>included(l,box))
    progress(todo.map(l=>l.id))
    if(active && !todo.some(l=>sameMail(l,active!))){
      revision++
      active=undefined
      port.cancel()
    }
    if(!active && todo.length && !debounce) {
      debounce=true
      queueMicrotask(()=>{
        debounce=false
        if(!running || active)return
        const inbox=port.read()
        const first=inbox.letters.find(l=>included(l,inbox))
        if(first)void run(first,revision)
      })
    }
  }
  async function run(original:Letter,at:number){
    active=original
    let result:Preparation
    try {result=await port.prepare({...excerpt(original)!,arrived:original.arrived})}
    catch {result={error:'offline'}}
    if(at!==revision)return
    active=undefined
    const box=port.read()
    const current=box.letters.find(l=>sameMail(l,original))
    if(current && included(current,box)) {
      if('error' in result && result.error!=='invalid'){
        const fault=result.error
        stop()
        port.pause(fault==='disabled'?'login':fault==='cancelled'?'offline':fault)
        return
      }
      invalidCount='error' in result?invalidCount+1:0
      port.write({...box,letters:box.letters.map(l=>l===current?apply(l,result):l)})
      if(invalidCount>=3){stop();port.pause('unavailable');return}
    }
    sync()
  }
  return {start:(after=0)=>{invalidCount=0;since=after;running=true;sync()},sync,stop}
}
function sameMail(l:Letter,original:Letter) {
  return l.id===original.id && l.text===original.text && l.subject===original.subject && l.kind===original.kind
}
