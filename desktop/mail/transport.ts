import type { ImapFlow, ImapFlowOptions } from 'imapflow'
import { createHash } from 'node:crypto'
import { imapClientInfo, type ResolveProxy } from '../../server/imapConnection.ts'
import { recipients } from '../../src/recipients.ts'
import { mailPassword } from '../../src/providers.ts'
import type { MailEvent } from '../../src/mailAccounts.ts'
import {inboxSessions} from './sessions.ts'
import { createTransport } from 'nodemailer'
import type { MailTransport } from './service.ts'
import { fetchAgain, fetchBody, fetchFile, fetchPage, fetchSource, fetchThreadInfo, sourceLimit } from './receive.ts'
import { epoch, MailFailure, requireMail, type StoredAccount } from './settings.ts'

export function imapOptions(a:StoredAccount):ImapFlowOptions{
  const {imapHost:host,imapPort:port}=a
  return {host,port,secure:port===993,doSTARTTLS:port===143?true:undefined,
    auth:{user:a.login,pass:mailPassword(host,a.password)},
    tls:{minVersion:'TLSv1.2',servername:host,rejectUnauthorized:true},
    clientInfo:imapClientInfo(),
    disableAutoIdle:true,disableCompression:true,logger:false,logRaw:false,
    maxLiteralSize:sourceLimit,maxResponseSize:sourceLimit+262144,
    connectionTimeout:12_000,greetingTimeout:10_000,socketTimeout:25_000}
}
export function smtpOptions(a:StoredAccount){
  const {smtpHost:host,smtpPort:port}=a
  return {host,port,secure:port===465,requireTLS:port===587,forceAuth:true,
    auth:{user:a.smtpLogin,pass:mailPassword(host,a.smtpPassword||a.password)},
    tls:{minVersion:'TLSv1.2' as const,servername:host,rejectUnauthorized:true},
    name:'[127.0.0.1]',disableFileAccess:true,disableUrlAccess:true,logger:false as const,debug:false,
    dnsTimeout:10_000,connectionTimeout:12_000,greetingTimeout:12_000,socketTimeout:35_000}
}
function smtpFailure(error:unknown,verify=false){
  const {code,responseCode,command}=(error||{}) as {code?:string,responseCode?:number,command?:string}
  if(code==='EAUTH'||responseCode===535)return new MailFailure('smtpLogin')
  if(verify)return new MailFailure('outgoing')
  if(code==='EENVELOPE'&&command?.startsWith('RCPT'))return new MailFailure('recipient')
  if(responseCode&&responseCode>=400)return new MailFailure('rejected')
  if(code==='EDNS'||code==='ETLS'||code==='ECONNECTION'||command==='CONN')return new MailFailure('outgoing')
  return new MailFailure('uncertain')
}
type SaveFile=(name:string,bytes:Uint8Array,key?:string)=>Promise<boolean>
const sentSpace=(a:StoredAccount,path:string)=>createHash('sha256').update(JSON.stringify([a.namespace,'sent',path])).digest('hex').slice(0,32)
export function mailTransport(save:SaveFile,settings={imapOptions,smtpOptions},notify?:(event:MailEvent)=>void,resolveProxy?:ResolveProxy):MailTransport {
  const {open,release,active}=inboxSessions(notify,resolveProxy)
  async function verifySending(account:StoredAccount,signal:AbortSignal){
    signal.throwIfAborted()
    const smtp=createTransport(settings.smtpOptions(account))
    try{await smtp.verify()}
    catch(error){signal.throwIfAborted();throw smtpFailure(error,true)}
    finally{smtp.close()}
    signal.throwIfAborted()
  }
  // The provider knows how full a mailbox is. Asked once an hour, and not worth failing for.
  const asked=new Map<string,number>()
  async function noRoom(id:string,client:ImapFlow){
    if(typeof client.getQuota!=='function'||Date.now()-(asked.get(id)||0)<3600_000)return
    asked.set(id,Date.now())
    const {usage,limit}=(await client.getQuota('INBOX').catch(()=>false as const)||{}).storage||{}
    return usage&&limit?usage/limit>=.99:undefined
  }
  return {
    async verify(account,signal){
      await open(settings.imapOptions(account),signal,async()=>{})
      await verifySending(account,signal)
    },
    verifySending,release,
    async read(a,cursor,older,signal,sent){
      if(sent)return open(settings.imapOptions(a),signal,(client,box,stop)=>
        fetchPage(client,a.id,box,cursor,older,stop,sentSpace(a,box.path),true),undefined,true)
      const page=await open(settings.imapOptions(a),signal,async(client,box,stop)=>{
        const mail=await fetchPage(client,a.id,box,cursor,older,stop,a.namespace),full=await noRoom(a.id,client)
        return full===undefined?mail:{...mail,full}
      },a.id)
      return {...page,live:active(a.id)}
    },
    async deliver(a,input){
      const smtp=createTransport(settings.smtpOptions(a))
      const {subject,text,inReplyTo,references,files}=input
      const addresses=recipients(input)
      requireMail(addresses,'recipient')
      const all=[...addresses.to,...addresses.cc,...addresses.bcc]
      const header=(list:string[])=>list.map(address=>({name:'',address}))
      try{
        const info=await smtp.sendMail({
          from:{name:input.name??a.name,address:a.email},to:header(addresses.to),cc:header(addresses.cc),subject,text,
          // Bcc belongs only in the SMTP envelope, never in the serialized headers.
          envelope:{from:a.email,to:all},inReplyTo,references:references||inReplyTo,
          attachments:files?.map(file=>({filename:file.name,content:Buffer.from(file.bytes)})),
          disableFileAccess:true,disableUrlAccess:true,
        })
        requireMail(info.accepted?.length,'rejected')
        const accepted=new Set(info.accepted)
        const rejected=all.filter(email=>!accepted.has(email))
        requireMail(rejected.length<all.length,'uncertain')
        return {messageId:info.messageId,time:Date.now(),rejected:rejected.length?rejected:undefined}
      }catch(error){throw error instanceof MailFailure?error:smtpFailure(error)}
      finally{smtp.close()}
    },
    async threadInfo(a,query,signal){
      return open(settings.imapOptions(a),signal,(client,box)=>
        fetchThreadInfo(client,epoch(box.uidValidity,query.sent?sentSpace(a,box.path):a.namespace),query),
        query.sent?undefined:a.id,query.sent)
    },
    async readBody(a,input,signal){
      const sent=input.sent===true
      return open(settings.imapOptions(a),signal,(client,box)=>
        fetchBody(client,epoch(box.uidValidity,sent?sentSpace(a,box.path):a.namespace),input),sent?undefined:a.id,sent)
    },
    async readAgain(a,input,signal){
      const sent=input.sent===true
      return open(settings.imapOptions(a),signal,(client,box)=>
        fetchAgain(client,epoch(box.uidValidity,sent?sentSpace(a,box.path):a.namespace),input),sent?undefined:a.id,sent)
    },
    async source(a,input,signal){
      return open(settings.imapOptions(a),signal,(client,box)=>fetchSource(client,epoch(box.uidValidity,a.namespace),input),a.id)
    },
    async download(a,input,signal){
      const sent=input.sent===true
      const {name,bytes}=await open(settings.imapOptions(a),signal,(client,box)=>
        fetchFile(client,epoch(box.uidValidity,sent?sentSpace(a,box.path):a.namespace),input),undefined,sent)
      signal.throwIfAborted()
      try{return await save(name,bytes,typeof input.key==='string'?input.key.slice(0,300):undefined)}catch{throw new MailFailure('file')}
    },
  }
}
