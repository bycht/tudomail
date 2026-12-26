import type { Inbox, Letter } from './model.ts'
import type { MailExcerpt, Preparation } from './prepared.ts'
import { eligible, excerpt, viewGoal, earlierExcerpt, earlierLimit } from './prepared.ts'
import { relatedLetters } from './updates.ts'
import {canDesign} from './actionPolicy.ts'

type QueuePort={
  read():Inbox
  write(next:Inbox):void
  prepare(mail:MailExcerpt):Promise<Preparation>
  cancel():void
  progress(ids:ReadonlySet<string>):void
  editing?(id:string):boolean
  pause(error:'login'|'offline'|'limit'|'unavailable'):void
}

export function preparationInput(l:Letter,box:Inbox,since=0){
  const mail:MailExcerpt={...excerpt(l)!,arrived:l.arrived,sentAt:l.time}
  const prior:Letter[]=[]
  if(l.kind==='newsletter'||l.inBriefing)mail.subscription=true
  for(const item of relatedLetters(l,box.letters,since)){
    if(box.drafts.some(d=>d.parent===item.id))continue
    const entry=earlierExcerpt(item)
    if(!entry)continue
    mail.earlier??=[]
    mail.earlier.push(entry)
    prior.push(item)
    if(prior.length===earlierLimit)break
  }
  return {mail,prior}
}
export function applyPreparation(l:Letter,result:Preparation,prior:(Letter|undefined)[]=[]):Letter {
  if('error' in result)return {...l,reviewed:'fallback'}
  const plan=result.card
  const summary=result.summary||l.summary
  const tools=result.tools
  const previous=result.replaces&&prior[result.replaces-1]
  if(previous&&!previous.result&&previous.reviewed!=='manual'&&previous.time<l.time)l={...l,replaces:previous.id}
  if(result.highlight!==undefined)l={...l,highlight:result.highlight}
  if(!plan)return {...l,summary,tools,plan:undefined,kind:l.kind==='newsletter'?'newsletter':'read',action:undefined,extra:undefined,reviewed:'none'}
  return {...l,summary,tools,kind:'action',inBriefing:l.kind==='newsletter'||l.inBriefing,plan,action:plan.title,extra:plan.detail||undefined}
}

// One request at a time per device, independent of the active folder or window.
// The persisted result (including "nothing to do") is the deduplication marker.
export function createPreparationQueue(port:QueuePort) {
  let invalidCount=0
  let since=0
  const included=(l:Letter,box:Inbox)=>!l.history&&(!since||(l.arrived||0)>=since)&&!port.editing?.(l.id)&&eligible(l,box)
  let running=false
  let active:Letter|undefined
  let revision=0
  let debounce=false
  let pending=new Set<string>()
  // A reader request gets the next slot, without cancelling an already billed
  // request. Its result is a preview and is never auto-applied to the inbox.
  type Custom={mail:Letter,input:MailExcerpt,started:boolean,finish:(value:Preparation)=>void}
  let custom:Custom|undefined
  function cancelRequest(){
    if(!custom)return
    if(custom.started)port.cancel()
    custom.finish({error:'cancelled'})
  }
  function createView(letter:Letter,raw:string,signal:AbortSignal,retry?:MailExcerpt['retryView']):Promise<Preparation>{
    const goal=viewGoal(raw)
    const input=excerpt(letter)
    if(!goal||!input||!canDesign(input,goal)||signal.aborted)return Promise.resolve({error:'invalid'})
    if(!running||custom||!available(letter))return Promise.resolve({error:'disabled'})
    return new Promise(resolve=>{
      const abort=()=>{cancelRequest();sync()}
      custom={mail:letter,input:{...input,arrived:letter.arrived,goal,...(retry?{retryView:retry}:{})},started:false,finish(value){
        signal.removeEventListener('abort',abort)
        custom=undefined
        resolve(value)
      }}
      signal.addEventListener('abort',abort,{once:true})
      sync()
    })
  }
  function available(letter:Letter){
    return port.read().letters.some(l=>sameMail(l,letter)&&l.folder==='inbox'&&!l.history&&
      !l.result&&!l.code&&l.kind!=='otp'&&l.live?.source===letter.live?.source&&(!since||(l.arrived||0)>=since))
  }
  async function runCustom(job:Custom){
    job.started=true
    let result:Preparation
    try{result=await port.prepare(job.input)}catch{result={error:'offline'}}
    if(custom!==job)return
    job.finish(available(job.mail)?result:{error:'cancelled'})
    if('error' in result&&['login','limit','unavailable'].includes(result.error)){
      stop()
      port.pause(result.error==='login'?'login':result.error==='limit'?'limit':'unavailable')
    }else sync()
  }
  function progress(ids:string[]) {
    if(ids.length===pending.size && ids.every(id=>pending.has(id)))return
    pending=new Set(ids)
    port.progress(pending)
  }
  function stop(){
    running=false
    revision++
    cancelRequest()
    if(active)port.cancel()
    active=undefined
    progress([])
  }
  function sync(){
    if(!running)return
    const box=port.read()
    if(custom&&!available(custom.mail))cancelRequest()
    const todo=box.letters.filter(l=>included(l,box))
    progress(todo.map(l=>l.id))
    if(active && !todo.some(l=>sameMail(l,active!))){
      revision++
      active=undefined
      port.cancel()
    }
    if(!active && (todo.length||custom) && !debounce&&!custom?.started) {
      debounce=true
      queueMicrotask(()=>{
        debounce=false
        if(!running || active||custom?.started)return
        if(custom){void runCustom(custom);return}
        const inbox=port.read()
        const first=inbox.letters.find(l=>l.kind==='reply'&&included(l,inbox))||inbox.letters.find(l=>included(l,inbox))
        if(first)void run(first,revision)
      })
    }
  }
  async function run(original:Letter,at:number){
    active=original
    let result:Preparation
    const {mail,prior}=preparationInput(original,port.read(),since)
    try {result=await port.prepare(mail)}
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
      const checked=prior.map(old=>box.letters.find(l=>l.id===old.id&&l.text===old.text&&l.subject===old.subject&&
        l.accountId===old.accountId&&!box.drafts.some(d=>d.parent===old.id)&&!port.editing?.(old.id)))
      port.write({...box,letters:box.letters.map(l=>l===current?applyPreparation(l,result,checked):l)})
      if(invalidCount>=3){stop();port.pause('unavailable');return}
    }
    sync()
  }
  return {start:(after=0)=>{invalidCount=0;since=after;running=true;sync()},sync,stop,createView}
}
function sameMail(l:Letter,original:Letter) {
  return l.id===original.id && l.text===original.text && l.subject===original.subject && l.kind===original.kind
}
