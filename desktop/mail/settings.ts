import {undoDelays} from '../../src/sendWindow.ts'
import { isIP } from 'node:net'
import { recipients } from '../../src/recipients.ts'
import { maxReferences, validMessageId } from '../../src/threadHeaders.ts'
import { isAddress } from '../../src/model.ts'
import type { Alias, AliasSetup, Delivery, MailAccount, MailCursor, MailProblem, MailSetup } from '../../src/mailAccounts.ts'

export type StoredAlias=Omit<Alias,'server'> & Pick<AliasSetup,'server'>
export type StoredAccount=Omit<MailAccount,'aliases'> & {password:string,smtpPassword?:string,namespace?:string,aliases?:StoredAlias[]}
export class MailFailure extends Error {
  readonly reason:MailProblem
  constructor(reason:MailProblem){super(reason);this.reason=reason}
}
export function requireMail(ok:unknown,reason:MailProblem='invalid'):asserts ok {
  if(!ok)throw new MailFailure(reason)
}
function string(value:unknown,max:number,optional=false){
  requireMail(typeof value==='string'&&!/[\x00-\x1f\x7f]/.test(value)&&value.length<=max&&(optional||value.trim()))
  return value
}
function hostname(value:unknown){
  const host=string(value,253).trim().toLowerCase()
  requireMail(!isIP(host)&&!host.endsWith('.localhost')&&!host.endsWith('.local')&&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(host))
  return host
}
const address=(raw:unknown)=>{
  const value=string(raw,254).trim()
  requireMail(isAddress(value)&&!value.includes('..')&&!value.startsWith('.')&&!value.includes('.@'))
  return value
}

export function publicAccount(a:MailAccount):MailAccount {
  const {id,email,name,imapHost,imapPort,smtpHost,smtpPort,login,smtpLogin,paused}=a
  const result:MailAccount={id,email,name,imapHost,imapPort,smtpHost,smtpPort,login,smtpLogin,paused}
  if('smtpPassword' in a&&a.smtpPassword)result.separatePassword=true
  if(a.aliases?.length)result.aliases=a.aliases.map(({id,email,name,server})=>({
    id,email,name,server:server&&{smtpHost:server.smtpHost,smtpPort:server.smtpPort,smtpLogin:server.smtpLogin},
  }))
  if(a.primaryAlias)result.primaryAlias=a.primaryAlias
  return result
}
export function newAccount(input:MailSetup,id:string):StoredAccount {
  requireMail(input&&typeof input==='object')
  const email=address(input.email)
  const name=string(input.name,80,true).trim()
  const {imapPort,smtpPort}=input
  requireMail([993,143].includes(imapPort)&&[465,587].includes(smtpPort))
  const imapHost=hostname(input.imapHost),smtpHost=hostname(input.smtpHost)
  const login=string(input.login,254,true).trim()||email
  const smtpLogin=string(input.smtpLogin,254,true).trim()||login
  const password=string(input.password,512)
  const smtpPassword=input.smtpPassword?string(input.smtpPassword,512):undefined
  return {id:identity(id),email,name,imapHost,imapPort,smtpHost,smtpPort,login,smtpLogin,paused:false,password,smtpPassword}
}
function identity(value:unknown){
  const id=string(value,100)
  requireMail(/^[a-z0-9-]{1,100}$/i.test(id))
  return id
}
export function newAlias(input:AliasSetup,id:string):StoredAlias{
  requireMail(input&&typeof input==='object')
  const email=address(input.email)
  const alias:StoredAlias={id:identity(id),email,name:string(input.name,80,true).trim()}
  if(input.server){
    const {smtpHost,smtpPort,smtpLogin,password}=input.server
    requireMail([465,587].includes(smtpPort))
    alias.server={smtpHost:hostname(smtpHost),smtpPort,smtpLogin:string(smtpLogin,254,true).trim()||email,password:string(password,512)}
  }
  return alias
}
export function asSender(account:StoredAccount,alias:StoredAlias):StoredAccount{
  const {id,email,name,server}=alias
  const base={...account,id,email,name}
  if(!server)return base
  const {smtpHost,smtpPort,smtpLogin,password}=server
  return {...base,smtpHost,smtpPort,smtpLogin,smtpPassword:password}
}
export function readAccounts(raw:unknown):StoredAccount[]{
  requireMail(Array.isArray(raw),'storage')
  const ids=new Set<string>(),addresses=new Set<string>()
  const unique=(item:Alias)=>{
    const email=item.email.toLowerCase()
    requireMail(!ids.has(item.id)&&!addresses.has(email),'storage')
    ids.add(item.id);addresses.add(email)
  }
  return raw.map(a=>{
    const account=newAccount(a,a.id)
    requireMail(typeof a.paused==='boolean','storage')
    unique(account)
    if(a.aliases!==undefined){
      requireMail(Array.isArray(a.aliases),'storage')
      account.aliases=a.aliases.map((input:AliasSetup)=>{
        const alias=newAlias(input,input.id!)
        unique(alias)
        return alias
      })
    }
    if(a.primaryAlias!==undefined){
      requireMail(account.aliases?.some(item=>item.id===a.primaryAlias),'storage')
      account.primaryAlias=a.primaryAlias
    }
    if(a.namespace!==undefined){
      requireMail(typeof a.namespace==='string'&&/^[a-f0-9]{32}$/.test(a.namespace),'storage')
      account.namespace=a.namespace
    }
    return {...account,paused:a.paused}
  })
}
export const validUID=(uid:unknown)=>typeof uid==='number' && Number.isSafeInteger(uid)&&uid>0&&uid<=0xffffffff
export const epoch=(value:bigint,namespace?:string)=>(namespace?namespace+'_':'')+String(value)
export const validEpoch=(s:unknown)=>typeof s==='string'&&/^(?:[a-f0-9]{32}_)?[1-9]\d{0,9}$/.test(s)&&validUID(+s.slice(s.indexOf('_')+1))
export function cursorOf(input?:MailCursor){
  if(!input)return
  const {validity,high,before}=input
  requireMail(validEpoch(validity)&&(high===0||validUID(high))&&(before===undefined||validUID(before)&&before<=high))
  return {validity,high,before}
}
export function validateDelivery(input:Delivery):Delivery {
  requireMail(input&&typeof input==='object')
  const {text,inReplyTo,references}=input
  const subject=string(input.subject,320,true).trim()
  const id=identity(input.id),accountId=identity(input.accountId)
  const addresses=recipients(input)
  requireMail(addresses,'recipient')
  const to=addresses.to.join(', '),cc=addresses.cc.join(', ')||undefined,bcc=addresses.bcc.join(', ')||undefined
  requireMail(typeof text==='string'&&text.length<=65000&&!text.includes('\x00'))
  requireMail(!inReplyTo||validMessageId(inReplyTo))
  requireMail(references===undefined||Array.isArray(references)&&references.length<=maxReferences&&
    !!inReplyTo&&references.at(-1)===inReplyTo&&Array.from(references).every(validMessageId))
  requireMail(!input.files||Array.isArray(input.files)&&input.files.length<=10,'file')
  let total=0
  const files=input.files?.map(file=>{
    const name=string(file?.name,255)
    requireMail(!/[\\/]/.test(name)&&file.bytes instanceof Uint8Array,'file')
    total+=file.bytes.byteLength
    requireMail(total<=15*1024*1024,'file')
    return {name,bytes:file.bytes}
  })
  requireMail(text.trim()||files?.length)
  const hold=undoDelays.find(ms=>ms===input.hold)
  const name=input.name===undefined?undefined:string(input.name,80,true).trim()
  return {id,accountId,to,cc,bcc,subject,text,inReplyTo:inReplyTo||undefined,references,files,...(hold?{hold}:{}),...(name!==undefined?{name}:{})}
}
