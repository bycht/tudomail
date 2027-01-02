import {tr} from '../src/i18n.ts'
import {codeAvailable,codeDeadline,codeScope,type NoticeEvent,type NoticeRequest} from '../src/notices.ts'
import type {MailCursor,MailPage} from '../src/mailAccounts.ts'

type Candidate={digits:string,until:number,domain:string,scope:string}
type Display={title:string,body:string,button?:string,more?:string}
type Host={
  display:(content:Display,activate:(button?:number)=>void,failed:()=>void)=>()=>void
  event:(event:NoticeEvent)=>void
  unlocked:()=>boolean
  copy:(code:string)=>void
  foreground:()=>void
}
type Live={close:()=>void,timer:ReturnType<typeof setTimeout>,scope?:string}

// The renderer can nominate an ID after local deduplication. Only the
// verified IMAP result in this process can supply clipboard contents.
export function createNotices(host:Host){
  const candidates=new Map<string,Candidate>()
  const active=new Map<string,Live>()
  let purge:ReturnType<typeof setTimeout>|undefined
  function capture(page:MailPage,cursor?:MailCursor,older=false){
    if(older||!cursor||cursor.validity!==page.cursor.validity)return
    const now=Date.now()
    const newest=new Map<string,MailPage['letters'][number]>()
    for(const l of page.letters){
      if(l.kind!=='otp'||!l.remote||l.remote.uid<=cursor.high||l.remote.validity!==cursor.validity)continue
      const scope=codeScope(l)
      if((newest.get(scope)?.remote?.uid??0)<l.remote.uid)newest.set(scope,l)
    }
    for(const [scope,l] of newest){
      for(const [id,item] of active)if(item.scope===scope)dismiss(id)
      for(const [id,item] of candidates)if(item.scope===scope)candidates.delete(id)
      if(!codeAvailable(l,now))continue
      const digits=l.code!
      const domain=l.address.split('@').at(-1)?.toLowerCase()||''
      const safe=l.address.includes('@')&&/^[a-z0-9.-]{1,80}\.[a-z]{2,24}$/.test(domain)&&!domain.includes(digits)
      candidates.set(l.id,{digits,until:codeDeadline(l),domain:safe?domain:'',scope})
      if(candidates.size>50)candidates.delete(candidates.keys().next().value!)
    }
    if(candidates.size){
      clearTimeout(purge)
      purge=setTimeout(()=>candidates.clear(),30_000)
    }
  }
  function dismiss(id:string){
    candidates.delete(id)
    const notice=active.get(id)
    if(!notice)return
    active.delete(id)
    clearTimeout(notice.timer)
    try{notice.close()}catch{/* Windows may already have removed the notification. */}
    host.event({type:'closed',id})
  }
  function show(input:NoticeRequest){
    if(!input||typeof input.id!=='string'||!input.id||input.id.length>180)return
    const {kind,id}=input
    if(active.has(id))return
    const code=kind==='code'?candidates.get(id):undefined
    candidates.delete(id)
    if((!code&&!['follow','reminder','task','digest'].includes(kind))||(code&&(Date.now()>=code.until||!host.unlocked()))){
      host.event({type:'closed',id})
      return
    }
    const plain=(value:unknown,max:number)=>typeof value==='string'?value.slice(0,max).replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim():''
    const label=plain(input.label,24),own=plain(input.title,90),name=plain(input.name,30)
    const prefix=label&&!label.includes(code?.digits||'\0')?label+' · ':''
    const content:Display=code?{
      title:name&&!name.includes(code.digits)?tr('A code from {0}',name):code.domain?tr('A code from {0}',code.domain):tr('A sign-in code'),
      body:prefix+tr('Click here to copy it, good for {0} minutes',Math.max(1,Math.round((code.until-Date.now())/60_000))),button:tr('Copy')
    }:own?{title:own,body:plain(input.body,160),...(kind==='digest'?{}:{button:plain(input.act,16)||tr('Have a look'),...(kind==='task'?{more:tr('In 30 minutes')}:{})})}:
      kind==='reminder'?{title:tr('Mail reminder'),body:prefix+tr('Open the message in Tako Mail.')}:
      {title:tr('No reply yet'),body:prefix+tr('Open the sent message to follow up.')}
    if(active.size>=24)dismiss(active.keys().next().value!)
    const ttl=code?code.until-Date.now():24*60*60*1000
    const item:Live={close:()=>{},timer:setTimeout(()=>dismiss(id),Math.max(0,ttl)),scope:code?.scope}
    active.set(id,item)
    function fail(){
      if(active.get(id)!==item)return
      dismiss(id)
      host.event({type:'failed',id})
    }
    function activate(button=0){
      if(active.get(id)!==item)return
      if(button===1&&content.more){
        host.event({type:'later',id})
        dismiss(id)
        return
      }
      if(!host.unlocked()||code&&Date.now()>=code.until){dismiss(id);return}
      try{
        if(code)host.copy(code.digits)
        else host.foreground()
        host.event({type:code?'copied':'review',id})
        dismiss(id)
      }catch{fail()}
    }
    try{item.close=host.display(content,activate,fail)}
    catch{fail()}
  }
  function clear(){
    clearTimeout(purge)
    candidates.clear()
    for(const id of active.keys())dismiss(id)
  }
  return {capture,show,dismiss,clear}
}
