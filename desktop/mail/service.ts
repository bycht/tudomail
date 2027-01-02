import { randomUUID } from 'node:crypto'
import type {createSendWindow} from '../../src/sendWindow.ts'
import { createUnsubscriber } from './unsubscribe.ts'
import { threadBatchSize } from '../../src/threadHistory.ts'
import type { MailBody } from '../../src/mailBody.ts'
import type { Letter } from '../../src/model.ts'
import type { AccountChange, AliasSetup, Delivery, MailClient, MailCursor, MailResult, MailSetup, Receipt, RemoteFile, RemoteMessage, Rereading, MailPage, ThreadQuery, ThreadInfo } from '../../src/mailAccounts.ts'
import { asSender, newAlias, cursorOf, MailFailure, newAccount, publicAccount, readAccounts, requireMail, validEpoch, validUID, validateDelivery, type StoredAccount } from './settings.ts'

export interface AccountVault {
  read():Promise<unknown>
  write(accounts:StoredAccount[],signal?:AbortSignal):Promise<void>
}
export interface MailTransport {
  release?(id:string):void
  verifySending?(account:StoredAccount,signal:AbortSignal):Promise<void>
  verify(account:StoredAccount,signal:AbortSignal):Promise<void>
  read(account:StoredAccount,cursor:MailCursor|undefined,older:boolean,signal:AbortSignal,sent?:boolean):Promise<MailPage>
  threadInfo?(account:StoredAccount,query:ThreadQuery,signal:AbortSignal):Promise<ThreadInfo[]>
  readBody?(account:StoredAccount,input:RemoteMessage,signal:AbortSignal):Promise<MailBody|null>
  readAgain?(account:StoredAccount,input:Rereading,signal:AbortSignal):Promise<Letter>
  deliver(account:StoredAccount,input:Delivery):Promise<Receipt>
  download(account:StoredAccount,input:RemoteFile,signal:AbortSignal):Promise<boolean>
  source?(account:StoredAccount,input:RemoteMessage,signal:AbortSignal):Promise<Buffer>
}

async function guarded<T>(task:()=>Promise<T>):Promise<MailResult<T>>{
  try{return {data:await task()}}
  catch(error){
    return {error:error instanceof MailFailure?error.reason:
      error instanceof Error&&error.name==='AbortError'?'cancelled':'offline'}
  }
}
export async function createMailbox(vault:AccountVault,transport:MailTransport,grace?:ReturnType<typeof createSendWindow>){
  let accounts:StoredAccount[]=[]
  let locked=false
  try{accounts=readAccounts(await vault.read()??[])}catch{locked=true}
  let editing:AbortController|undefined
  const reads=new Map<string,{controller:AbortController,done:Promise<void>}>()
  // Deliveries in progress, by message. One account hands them over one at a time.
  const sending=new Map<string,string>()
  const lanes=new Map<string,Promise<unknown>>()
  const delivering=(account:string)=>[...sending.values()].includes(account)
  const receipts=new Map<string,Receipt>()
  const ensure=()=>requireMail(!locked,'storage')
  const current=()=>{ensure();return accounts.map(publicAccount)}
  function accountFor(id:string){
    ensure()
    const account=accounts.find(a=>a.id===id)
    requireMail(account&&!account.paused,'account')
    return account
  }
  function stillConnected(old:StoredAccount,list:StoredAccount[]){
    return list.some(a=>a===old||a.id===old.id&&a.namespace===old.namespace&&a.password===old.password&&a.paused===old.paused)
  }
  async function mutate(build:(signal:AbortSignal)=>Promise<StoredAccount[]>) {
    ensure()
    requireMail(!editing,'busy')
    editing=new AbortController()
    const {signal}=editing
    try{
      const next=await build(signal)
      signal.throwIfAborted()
      try{await vault.write(next,signal)}
      catch{signal.throwIfAborted();throw new MailFailure('storage')}
      for(const old of accounts)if(!stillConnected(old,next)){
        reads.get(old.id)?.controller.abort()
        transport.release?.(old.id)
      }
      accounts=next
      return current()
    }finally{editing=undefined}
  }
  function checkAddress(next:{id:string,email:string}){
    const used=accounts.flatMap(a=>[a,...a.aliases||[]]).some(a=>a.id!==next.id&&a.email.toLowerCase()===next.email.toLowerCase())
    requireMail(!used,'duplicate')
  }
  async function saveAlias(input:AliasSetup,signal:AbortSignal){
    const account=accountFor(input?.accountId)
    requireMail(!delivering(account.id),'busy')
    const alias=newAlias(input,input.id??randomUUID())
    const existing=account.aliases||[]
    const old=existing.find(item=>item.id===alias.id)
    requireMail(!input.id||old&&old.email===alias.email,'account')
    checkAddress(alias)
    if(alias.server){
      requireMail(transport.verifySending,'outgoing')
      await transport.verifySending(asSender(account,alias),signal)
    }
    const aliases=old?existing.map(item=>item===old?alias:item):[...existing,alias]
    return accounts.map(a=>a===account?{...a,aliases}:a)
  }
  async function save(input:MailSetup,signal:AbortSignal) {
    const old=input?.id?accounts.find(a=>a.id===input.id):undefined
    const next=newAccount(old?keepPasswords(input,old):input,input?.id??randomUUID())
    requireMail(!input.id||old&&old.email===next.email,'account')
    checkAddress(next)
    requireMail(!delivering(next.id),'busy')
    if(old){
      // UIDVALIDITY is scoped to a mailbox on one server. A migration may
      // reuse both UID and UIDVALIDITY for entirely different messages.
      const same=next.imapHost===old.imapHost&&next.imapPort===old.imapPort&&next.login===old.login
      next.namespace=same?old.namespace:randomUUID().replaceAll('-','')
      next.paused=old.paused
      next.aliases=old.aliases
      next.primaryAlias=old.primaryAlias
    }
    await transport.verify(next,signal)
    return old?accounts.map(a=>a===old?next:a):[...accounts,next]
  }
  // An empty password means "the one you have", but only for the server it was given to.
  function keepPasswords(input:MailSetup,old:StoredAccount):MailSetup{
    const host=(value:unknown)=>String(value??'').trim().toLowerCase()
    const same=host(input.imapHost)===old.imapHost&&input.imapPort===old.imapPort&&(input.login||input.email)===old.login
    const sends=host(input.smtpHost)===old.smtpHost&&input.smtpPort===old.smtpPort
    return {...input,password:input.password||(same&&(sends||!!old.smtpPassword)?old.password:''),
      smtpPassword:input.smtpPassword||(input.smtpPassword!==undefined&&sends&&(input.smtpLogin||input.login)===old.smtpLogin?old.smtpPassword:undefined)}
  }
  async function change(id:string,action:AccountChange){
    const target=accounts.find(a=>a.id===id||a.aliases?.some(item=>item.id===id))
    requireMail(target,'account')
    requireMail(!delivering(target.id),'busy')
    const alias=id!==target.id
    requireMail(!alias||action==='default'||action==='removeAlias','account')
    const rest=accounts.filter(a=>a!==target)
    switch(action){
      case 'default':{
        requireMail(!target.paused,'account')
        const primaryAlias=alias?id:undefined
        return [primaryAlias===target.primaryAlias?target:{...target,primaryAlias},...rest]
      }
      case 'removeAlias':{
        requireMail(alias,'account')
        return accounts.map(a=>a!==target?a:{...a,aliases:a.aliases?.filter(item=>item.id!==id),
          primaryAlias:a.primaryAlias===id?undefined:a.primaryAlias})
      }
      case 'remove':return rest
      case 'pause':
      case 'resume':return accounts.map(a=>a===target?{...a,paused:action==='pause'}:a)
      default:throw new MailFailure('invalid')
    }
  }
  async function withRead<T>(id:string,read:(a:StoredAccount,signal:AbortSignal)=>Promise<T>){
    const a=accountFor(id)
    requireMail(!reads.has(id),'busy')
    const controller=new AbortController()
    const {promise:done,resolve}=Promise.withResolvers<void>()
    reads.set(id,{controller,done})
    try{
      const data=await read(a,controller.signal)
      controller.signal.throwIfAborted()
      requireMail(stillConnected(a,accounts),'account')
      return data
    }finally{reads.delete(id);resolve()}
  }
  // One message of the reader's choice, after whatever is being read already.
  async function inTurn<T>(input:RemoteMessage,read:(a:StoredAccount,signal:AbortSignal)=>Promise<T>){
    requireMail(input&&validEpoch(input.validity)&&validUID(input.uid)&&(input.sent===undefined||typeof input.sent==='boolean'))
    const account=accountFor(input.accountId)
    let pending=reads.get(account.id)
    if(pending){
      // Sent or thread history can take the slot as Inbox finishes.
      // Bound the entire wait, even when more than one read goes first.
      const deadline=Promise.withResolvers<never>()
      const timer=setTimeout(()=>deadline.reject(new MailFailure('busy')),30_000)
      try{
        while(pending){
          await Promise.race([pending.done,deadline.promise])
          requireMail(stillConnected(account,accounts),'account')
          pending.controller.signal.throwIfAborted()
          pending=reads.get(account.id)
        }
      }finally{clearTimeout(timer)}
    }
    return withRead(account.id,read)
  }
  async function send(input:Delivery){
    const letter=validateDelivery(input)
    const a=accounts.find(a=>a.aliases?.some(item=>item.id===letter.accountId))||accountFor(letter.accountId)
    ensure()
    requireMail(!a.paused,'account')
    const alias=a.aliases?.find(item=>item.id===letter.accountId)
    requireMail(!sending.has(letter.id)&&!editing,'busy')
    const previous=receipts.get(letter.id)
    if(previous)return previous
    sending.set(letter.id,a.id)
    try{
      if(grace)requireMail(await grace.wait(letter.id,letter.hold),'cancelled')
      const delivery=(lanes.get(a.id)??Promise.resolve()).catch(()=>{}).then(()=>transport.deliver(alias?asSender(a,alias):a,letter))
      lanes.set(a.id,delivery)
      const receipt=await delivery
      receipts.set(letter.id,receipt)
      if(receipts.size>500)receipts.delete(receipts.keys().next().value!)
      return receipt
    }finally{
      sending.delete(letter.id)
      if(!delivering(a.id))lanes.delete(a.id)
    }
  }
  const unsubscriber=createUnsubscriber(async remote=>{
    // Opening a newsletter during automatic sync must not lose the click.
    const pending=reads.get(remote.accountId)
    if(pending)await pending.done
    return withRead(remote.accountId,(a,signal)=>{
      requireMail(transport.source,'unavailable')
      return transport.source(a,remote,signal)
    })
  })
  const api:MailClient={
    list:()=>guarded(async()=>current()),
    saveAlias:input=>guarded(()=>mutate(signal=>saveAlias(input,signal))),
    save:input=>guarded(()=>mutate(signal=>save(input,signal))),
    cancel:()=>editing?.abort(),
    change:(id,action)=>guarded(()=>mutate(()=>change(id,action))),
    sync:(id,cursor,older,sent)=>guarded(async()=>{
      if(sent===true)await reads.get(id)?.done
      return withRead(id,(a,s)=>transport.read(a,cursorOf(cursor),!!older,s,sent===true))
    }),
    threadInfo:query=>guarded(async()=>{
      requireMail(query&&typeof query.sent==='boolean'&&validEpoch(query.validity)&&Array.isArray(query.uids)&&
        query.uids.length>0&&query.uids.length<=threadBatchSize&&Array.from(query.uids).every(validUID))
      const readHeaders=transport.threadInfo
      requireMail(readHeaders,'unavailable')
      await reads.get(query.accountId)?.done
      return withRead(query.accountId,(a,signal)=>readHeaders(a,query,signal))
    }),
    readBody:input=>guarded(()=>{
      const readBody=transport.readBody
      requireMail(readBody,'unavailable')
      return inTurn(input,(a,signal)=>readBody(a,input,signal))
    }),
    readAgain:input=>guarded(()=>{
      const readAgain=transport.readAgain
      requireMail(readAgain,'unavailable')
      return inTurn(input,(a,signal)=>readAgain(a,input,signal))
    }),
    send:input=>guarded(()=>send(input)),
    unsubscribe:input=>guarded(()=>unsubscriber.submit(input)),
    download:input=>guarded(()=>withRead(input?.accountId,(a,signal)=>{
      requireMail(input&&validEpoch(input.validity)&&validUID(input.uid)&&Number.isInteger(input.index)&&input.index>=-1&&input.index<50,'file')
      return transport.download(a,input,signal)
    })),
  }
  return {api,pending:()=>sending.size,isSending:()=>sending.size>(grace?.count()??0)||unsubscriber.busy(),close(){
    grace?.cancel()
    editing?.abort()
    for(const {controller} of reads.values())controller.abort()
    for(const a of accounts)transport.release?.(a.id)
  }}
}
