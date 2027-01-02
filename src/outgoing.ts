import {tr} from './i18n.ts'
import type {Draft,Letter} from './model.ts'
import {draftUri} from './model.ts'
import {senderFor,type Attachment,type Sender} from './mailAccounts.ts'
import {ownerOf} from './identities.ts'
import {useData} from './store.ts'
import {useMail} from './sync.ts'
import {toast} from './toast.ts'
import {copyText} from './links.ts'

// How a message can leave: the sample pretends, a connected mailbox sends, and without
// one the mail program of the system gets it.
export type Exit={way:'sample'}|{way:'mail',sender:Sender,owner?:string}|{way:'app'}|{way:'stuck'}
export function exitFor(draft:Draft,parent:Letter|undefined):Exit{
  if(useData.getState().box==='demo')return {way:'sample'}
  const {accounts}=useMail.getState()
  if(!window.breeze?.mail||!accounts.length)return {way:'app'}
  const sender=senderFor(draft,parent,accounts)
  return sender?{way:'mail',sender,owner:ownerOf(accounts,sender.id)?.id}:{way:'stuck'}
}
/** Hand the text to the mail program of the system. The draft stays. */
export async function openInMailApp(draft:Draft){
  const uri=draftUri(draft)
  if(!uri||uri.length>8000){
    await copyText(draft.text)
    toast(tr('Too long to hand over. The text is copied'),{icon:'Square2Stack'})
    return false
  }
  if(window.breeze){
    const ok=await window.breeze.compose({to:draft.to,subject:draft.subject,text:draft.text}).catch(()=>false)
    if(!ok)toast.error(tr('Couldn’t open your mail program'))
    return ok
  }
  location.href=uri
  return true
}
export const attachmentLimit=15*1024*1024
export const sizeOf=(files:(Attachment|undefined)[]|undefined)=>files?.reduce((n,f)=>n+(f?.bytes.byteLength||0),0)||0
export type TooBig={name:string,size:number}
/** failed names the file that could not be read, for example because it was moved meanwhile. */
/** Read picked files into memory. Too large ones are named instead of added. */
export async function readFiles(files:File[],used=0):Promise<{files:Attachment[],big?:TooBig,failed?:string}>{
  const read:Attachment[]=[]
  let total=used
  for(const file of files.slice(0,10)){
    if(total+file.size>attachmentLimit)return {files:read,big:{name:file.name,size:file.size}}
    try{read.push({name:file.name,bytes:new Uint8Array(await file.arrayBuffer())})}
    catch{return {files:read,failed:file.name}}
    total+=file.size
  }
  return {files:read}
}
/** Ask for files without a visible input. */
export function pickFiles(many=true,accept=''):Promise<File[]>{
  return new Promise(resolve=>{
    const input=document.createElement('input')
    input.type='file'
    input.multiple=many
    input.accept=accept
    input.onchange=()=>resolve([...input.files||[]])
    input.addEventListener('cancel',()=>resolve([]))
    input.click()
  })
}
