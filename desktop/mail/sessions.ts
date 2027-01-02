import type { ImapFlow, ImapFlowOptions, MailboxObject } from 'imapflow'
import { connectImap, type ResolveProxy } from '../../server/imapConnection.ts'
import type { MailEvent } from '../../src/mailAccounts.ts'
import { MailFailure, requireMail } from './settings.ts'

const enough=/throttl|too many (?:simultaneous|concurrent|connections|login|requests)|(?:command|bandwidth|rate|login frequency) limit|exceeded .{0,40}limits?|频繁|頻繁|次数过多/i
function tooOften(error:unknown){
  const {code,responseText,serverResponseCode,message}=(error||{}) as Record<string,unknown>
  return code==='ETHROTTLE'||[responseText,serverResponseCode,message].some(s=>typeof s==='string'&&enough.test(s))
}

type Read<T>=(client:ImapFlow,box:MailboxObject,signal:AbortSignal)=>Promise<T>

// Resolve the folder on the trusted side. Never accept a mailbox path from
// the renderer, or silently treat the inbox as sent history.
async function sentPath(client:ImapFlow){
  const folders=(await client.list()).filter(f=>!f.flags.has('\\Noselect')&&!/^inbox$/i.test(f.path))
  const marked=folders.filter(f=>f.specialUse==='\\Sent'||f.flags.has('\\Sent'))
  const matches=marked.length?marked:folders.filter(f=>!f.specialUse&&/^(?:sent(?: mail| items| messages)?|已发送(?:邮件)?|已发邮件|送信済み(?:メール)?)$/i.test(f.name))
  requireMail(matches.length===1,'unavailable')
  return matches[0].path
}

// Keep at most one read-only IDLE session per connected account. Verification
// and servers without IDLE still use short-lived, independently cancellable reads.
export function inboxSessions(notify?:(event:MailEvent)=>void,resolveProxy?:ResolveProxy){
  const listening=new Map<string,ImapFlow>()
  function release(id:string){
    const client=listening.get(id)
    listening.delete(id)
    client?.close()
  }
  async function open<T>(options:ImapFlowOptions,signal:AbortSignal,read:Read<T>,id?:string,sent=false){
    requireMail(!sent||!id)
    const watch=id&&notify
    const previous=id&&listening.get(id)
    const reuse=!!previous&&previous.usable
    if(id&&previous&&!reuse)release(id)
    let current:ImapFlow|undefined
    let keep=false
    const stopped=AbortSignal.any([signal,AbortSignal.timeout(90_000)])
    function close(){
      if(id&&listening.get(id)===current)listening.delete(id)
      current?.close()
    }
    stopped.addEventListener('abort',close,{once:true})
    try{
      stopped.throwIfAborted()
      const client=reuse?previous:await connectImap(watch?{...options,
        disableAutoIdle:false,autoIdleDelay:500,maxIdleTime:4*60_000,socketTimeout:6*60_000}:options,stopped,resolveProxy)
      current=client
      stopped.throwIfAborted()
      const lock=await client.getMailboxLock(sent?await sentPath(client):'INBOX',{readOnly:true})
      try{
        if(reuse)await client.noop()
        requireMail(client.mailbox&&client.mailbox.readOnly!==false,'incoming')
        if(!reuse&&id&&watch&&client.capabilities.has('IDLE')){
          listening.set(id,client)
          client.on('exists',event=>{
            if(listening.get(id)===client&&event.count>event.prevCount)watch({id,type:'new'})
          })
          client.once('close',()=>{
            if(listening.get(id)!==client)return
            listening.delete(id)
            watch({id,type:'closed'})
          })
        }
        // UIDNEXT may still reflect EXAMINE even after an unsolicited EXISTS.
        // A reused connection must compare live sequence numbers with our cursor.
        const box=reuse?{...client.mailbox,uidNext:0}:client.mailbox
        const result=await read(client,box,stopped)
        stopped.throwIfAborted()
        keep=!!id&&listening.get(id)===client&&client.usable
        return result
      }finally{lock.release()}
    }catch(error){
      signal.throwIfAborted()
      if(error instanceof MailFailure)throw error
      // Said before the password is doubted: a server that is busy refuses the sign-in as well.
      if(tooOften(error))throw new MailFailure('throttled')
      if(error&&typeof error==='object'&&'authenticationFailed' in error&&error.authenticationFailed)throw new MailFailure('login')
      throw new MailFailure('incoming')
    }finally{
      stopped.removeEventListener('abort',close)
      if(!keep)close()
    }
  }
  return {open,release,active:(id:string)=>listening.has(id)}
}
