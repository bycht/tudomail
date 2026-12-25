import { lookup } from 'node:dns/promises'
import type { ClientRequest, IncomingMessage } from 'node:http'
import { request, type RequestOptions } from 'node:https'
import { publicName } from './config.ts'
import { globalAddress } from './discover.ts'

type Outcome='submitted'|'failed'|'unknown'
type Network={
  resolve:(host:string)=>Promise<{address:string}[]>
  request:(options:RequestOptions,respond:(response:IncomingMessage)=>void)=>ClientRequest
}
const direct:Network={resolve:host=>lookup(host,{all:true}),request}
const body='List-Unsubscribe=One-Click'

// Only called for an authenticated list header after explicit user consent.
// Use a fresh connection and never visit a redirect or read the returned page.
export async function unsubscribePost(raw:string,signal:AbortSignal,network:Network=direct):Promise<Outcome>{
  if(signal.aborted||typeof raw!=='string'||raw.length>4096||/[\x00-\x20\x7f\\#]/.test(raw)||
    !/^https:\/\/[^/?@]+(?:[/?]|$)/i.test(raw))return 'failed'
  let url:URL
  try{url=new URL(raw)}catch{return 'failed'}
  const host=url.hostname
  if(!publicName(host)||url.port||url.username||url.password)return 'failed'

  // The deadline covers DNS as well as TLS and the response. A late DNS
  // answer must never start a request after cancellation.
  const stop=AbortSignal.any([signal,AbortSignal.timeout(12_000)])
  const {promise,resolve}=Promise.withResolvers<Outcome>()
  let sent=false
  const interrupted=()=>resolve(sent?'unknown':'failed')
  stop.addEventListener('abort',interrupted,{once:true})
  try{
    const records=await Promise.race([network.resolve(host),promise])
    if(stop.aborted||!Array.isArray(records))return 'failed'
    const addresses=records.filter(row=>globalAddress(row.address))
    const address=(addresses.find(row=>!row.address.includes(':'))||addresses[0])?.address
    if(!address)return 'failed'
    const req=network.request({
      host:address,port:443,servername:host,agent:false,minVersion:'TLSv1.2',rejectUnauthorized:true,
      method:'POST',path:url.pathname+url.search,signal:stop,
      headers:{Host:host,'Content-Type':'application/x-www-form-urlencoded','Content-Length':body.length},
    },response=>{
      const code=response.statusCode
      resolve(!code?'unknown':code>=200&&code<300?'submitted':'failed')
      response.destroy()
    })
    req.once('finish',()=>{sent=true})
    req.once('error',interrupted)
    req.once('close',interrupted)
    req.end(body)
    return await promise
  }catch{return sent?'unknown':'failed'}
  finally{stop.removeEventListener('abort',interrupted)}
}
