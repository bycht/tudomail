import { Resolver } from 'node:dns/promises'
import { dkimVerify } from 'mailauth/lib/dkim/verify.js'
import { parseHeaders } from 'mailauth/lib/tools.js'
import { oneClickUrl, parseLimits } from '../../src/parse.ts'
import { safeUrl, type UnsubscribeStatus } from '../../src/model.ts'
import type { RemoteMessage, UnsubscribeRequest } from '../../src/mailAccounts.ts'
import { publicName } from './config.ts'
import { MailFailure, requireMail, validEpoch, validUID } from './settings.ts'
import { unsubscribePost } from './unsubscribePost.ts'

// Never trust Authentication-Results supplied in a file, or a link alone
// from the renderer. Validate the original signed headers and body on demand.
export async function verifiedUnsubscribe(raw:Buffer,expectedUrl:string,signal:AbortSignal,
  lookup?:(domain:string)=>Promise<string[][]>){
  const end=raw.subarray(0,parseLimits.maxHeadersSize).toString('latin1').search(/\r?\n\r?\n/)
  if(end<0||signal.aborted)return false
  const headers=parseHeaders(raw.subarray(0,end)).parsed.map(({key,line})=>({
    key:key??'',value:line.subarray(line.indexOf(':')+1).toString('latin1').replace(/\r?\n[ \t]+/g,' '),
  }))
  if(!expectedUrl||oneClickUrl(headers)!==expectedUrl||!publicName(new URL(expectedUrl).hostname))return false
  const resolver=new Resolver({timeout:2000,tries:2})
  const cancel=()=>resolver.cancel()
  signal.addEventListener('abort',cancel,{once:true})
  try{
    const result=await dkimVerify(raw,{strict:true,maxSignatures:5,resolver:async(domain,type)=>{
      signal.throwIfAborted()
      if(type!=='TXT'||!publicName(domain.toLowerCase().split('._domainkey.')[1]))return []
      return lookup?lookup(domain):resolver.resolveTxt(domain)
    }})
    const verified=!signal.aborted&&result.fromFields===1&&result.headerFrom.length===1&&result.results.some(signature=>{
      const fields=signature.signingHeaders?.keys.toLowerCase().split(':').map(s=>s.trim())
      return signature.status.result==='pass'&&!signature.status.underSized&&
        fields?.includes('from')&&fields.includes('list-unsubscribe')&&fields.includes('list-unsubscribe-post')
    })
    // No request has been sent during verification. A DNS outage must not
    // permanently disable a legitimate list's one-click action.
    if(!verified&&(signal.aborted||result.results.some(s=>s.status.result==='temperror')))throw new MailFailure('offline')
    return verified
  }catch(error){
    if(error instanceof MailFailure)throw error
    return false
  }
  finally{signal.removeEventListener('abort',cancel);cancel()}
}

type ReadSource=(remote:RemoteMessage)=>Promise<Buffer>
export function createUnsubscriber(read:ReadSource,verify=verifiedUnsubscribe,post=unsubscribePost){
  const receipts=new Map<string,UnsubscribeStatus>()
  let active=false
  async function submit(input:UnsubscribeRequest):Promise<UnsubscribeStatus>{
    requireMail(input&&typeof input.url==='string'&&safeUrl(input.url)===input.url)
    requireMail(!active,'busy')
    const {url}=input
    const prior=receipts.get(url)
    if(prior)return prior
    active=true
    try{
      let bytes:Buffer
      if('remote' in input){
        const remote=input.remote
        requireMail(remote&&validEpoch(remote.validity)&&validUID(remote.uid))
        bytes=await read(remote)
      }else{
        requireMail(input.raw instanceof Uint8Array&&input.raw.byteLength>0&&input.raw.byteLength<=8*1024*1024)
        bytes=Buffer.from(input.raw)
      }
      const signal=AbortSignal.timeout(10_000)
      if(!await verify(bytes,url,signal))return 'manual'
      const status=await post(url,AbortSignal.timeout(15_000))
      if(status==='submitted'||status==='unknown'){
        receipts.set(url,status)
        if(receipts.size>500)receipts.delete(receipts.keys().next().value!)
      }
      return status
    }finally{active=false}
  }
  return {submit,busy:()=>active}
}
