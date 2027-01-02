import {useMemo} from 'react'
import {tr,type Message} from './i18n.ts'
import type {MailboxLabels} from './identities.ts'
import {services,type MailAccount,type MailProblem} from './mailAccounts.ts'
import {demoMailboxes} from './seed.ts'
import {useData} from './store.ts'
import {useMail} from './sync.ts'

const webmail:Record<string,string>={'imap.gmail.com':'mail.google.com','imap.mail.me.com':'www.icloud.com/mail','imap.qq.com':'mail.qq.com','imap.163.com':'mail.163.com','imap.exmail.qq.com':'exmail.qq.com',
  'imap.qiye.aliyun.com':'qiye.aliyun.com','imap.feishu.cn':'www.feishu.cn/mail','imap.qiye.163.com':'qiye.163.com','imap.fastmail.com':'app.fastmail.com','imappro.zoho.com':'mail.zoho.com'}
/** Where the same mailbox is found in a browser. */
export const webmailOf=(host?:string)=>host&&webmail[host]?'https://'+webmail[host]:undefined
// The mailboxes of the app in one shape. The sample has two that never connect.
export type Mailbox={id:string,email:string,label:string,provider:string,host:string,paused:boolean,error?:MailProblem,at?:number,busy?:boolean,until?:number,full?:boolean,aliases:{id:string,email:string,name:string}[],account?:MailAccount}
// Names that are the same in every language stay out of the catalog.
const names:Partial<Record<keyof typeof services,Message>>={qq:'QQ Mail',netease:'NetEase 163',tencent:'Tencent Exmail',alibaba:'Alibaba Mail',feishu:'Feishu Mail',business:'NetEase Enterprise Mail'}
export const titleOf=(key:keyof typeof services)=>names[key]?tr(names[key]):key==='zoho'?'Zoho':services[key].title
export function serviceName(host:string){
  const key=(Object.keys(services) as (keyof typeof services)[]).find(k=>services[k].imapHost===host)
  return key?titleOf(key):host.replace(/^(?:imap|mail)\./,'')
}
function sample(labels:MailboxLabels):Mailbox[]{
  return demoMailboxes.map((m,i)=>({id:m.id,email:m.email,label:labels[m.id]?.label||tr(i?'Personal':'Work'),provider:i?tr('NetEase 163'):m.name,host:m.host,paused:false,
    ...(i?{error:'login' as const}:{}),aliases:m.aliases.map(email=>({id:email,email,name:'Harbor Studio'}))}))
}
export function mailboxesOf(demo:boolean,accounts:MailAccount[],labels:MailboxLabels,status:ReturnType<typeof useMail.getState>['status']):Mailbox[]{
  return demo?sample(labels):accounts.map(a=>{
    const host=a.imapHost,name=serviceName(host)
    return {id:a.id,email:a.email,label:labels[a.id]?.label||name,provider:name,host,paused:!!a.paused,error:status[a.id]?.error,at:status[a.id]?.at,busy:status[a.id]?.busy,until:status[a.id]?.until,full:status[a.id]?.full,
      aliases:(a.aliases||[]).map(x=>({id:x.id,email:x.email,name:x.name||''})),account:a}
  })
}
export function useMailboxes():Mailbox[]{
  const demo=useData(s=>s.box==='demo'),labels=useData(s=>s.labels),accounts=useMail(s=>s.accounts),status=useMail(s=>s.status)
  return useMemo(()=>mailboxesOf(demo,accounts,labels,status),[demo,accounts,labels,status])
}
export const mailboxes=()=>{
  const {box,labels}=useData.getState(),{accounts,status}=useMail.getState()
  return mailboxesOf(box==='demo',accounts,labels,status)
}
/** Shown on a line when it did not come to the first mailbox. */
export function mailboxName(list:Mailbox[],id:string|undefined){
  const i=list.findIndex(m=>m.id===id||m.aliases.some(a=>a.id===id))
  return i>0?list[i].label:undefined
}
