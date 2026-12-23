import { ImapFlow, type ImapFlowOptions, type MailboxObject } from 'imapflow'
import type { MailEvent } from '../../src/mailAccounts.ts'
import { MailFailure, requireMail } from './settings.ts'

type Read<T>=(client:ImapFlow,box:MailboxObject,signal:AbortSignal)=>Promise<T>

// Keep at most one read-only IDLE session per connected account. Verification
// and servers without IDLE still use short-lived, independently cancellable reads.
export function inboxSessions(notify?:(event:MailEvent)=>void){
  const listening=new Map<string,ImapFlow>()
  function release(id:string){
    const client=listening.get(id)
    listening.delete(id)
    client?.close()
  }
  async function open<T>(options:ImapFlowOptions,signal:AbortSignal,read:Read<T>,id?:string){
    const watch=id&&notify
    const previous=id&&listening.get(id)
    const reuse=!!previous&&previous.usable
    if(id&&previous&&!reuse)release(id)
    const client=reuse?previous:new ImapFlow(watch?{...options,
      disableAutoIdle:false,autoIdleDelay:500,maxIdleTime:4*60_000,socketTimeout:6*60_000}:options)
    let keep=false
    const stopped=AbortSignal.any([signal,AbortSignal.timeout(90_000)])
    function close(){
      if(id&&listening.get(id)===client)listening.delete(id)
      client.close()
    }
    stopped.addEventListener('abort',close,{once:true})
    try{
      stopped.throwIfAborted()
      if(!reuse){
        client.on('error',()=>{})
        await client.connect()
      }
      const lock=await client.getMailboxLock('INBOX',{readOnly:true})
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
      if(error&&typeof error==='object'&&'authenticationFailed' in error&&error.authenticationFailed)throw new MailFailure('login')
      throw new MailFailure('incoming')
    }finally{
      stopped.removeEventListener('abort',close)
      if(!keep)close()
    }
  }
  return {open,release,active:(id:string)=>listening.has(id)}
}
