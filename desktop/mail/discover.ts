import { Resolver, lookup } from 'node:dns/promises'
import type { SrvRecord, MxRecord } from 'node:dns'
import { get } from 'node:https'
import ipaddr from 'ipaddr.js'
import { services, type ServerHint } from '../../src/mailAccounts.ts'
import { parseConfig, publicName } from './config.ts'
import table from './ispdb.json' with {type:'json'}

const local=new Map<string,ServerHint>()
for(const {domains,...hint} of table.providers){
  for(const domain of domains)local.set(domain,hint as ServerHint)
}
const fqdn=(value:string)=>value.toLowerCase().replace(/\.$/,'')
function preset({imapHost,smtpHost,smtpPort}:typeof services[keyof typeof services]):ServerHint{
  return {imapHost,imapPort:993,smtpHost,smtpPort}
}

// MX describes mail *delivery*. Never use an MX server as a login destination.
// Match only published hosts of known services, and only the primary MX records.
function mxHint(records:MxRecord[]){
  const priority=Math.min(...records.map(row=>row.priority))
  const names=records.filter(row=>row.priority===priority).map(row=>fqdn(row.exchange))
  if(!names.length)return
  const match=(pattern:RegExp)=>names.every(host=>pattern.test(host))
  if(match(/^(?:smtp\.google\.com|(?:alt[1-4]\.)?aspmx\.l\.google\.com)$/))return preset(services.gmail)
  if(match(/^in[12]-smtp\.messagingengine\.com$/))return preset(services.fastmail)
  if(match(/^mx0[12]\.mail\.icloud\.com$/))return preset(services.icloud)
  if(match(/^mxbiz[12]\.qq\.com$/))return preset(services.tencent)
  if(match(/^(?:mx[1-3]\.qiye\.aliyun|mx[nw]\.mxhichina)\.com$/))return preset(services.alibaba)
  if(match(/^mx[12]\.feishu\.cn$/))return preset(services.feishu)
  if(match(/^mx[12]?\.qiye\.163\.com$/))return preset(services.business)
  if(match(/^mx[23]?\.zoho\.com$/))return preset(services.zoho)
}

export function globalAddress(value:string){
  if(!ipaddr.isValid(value)||value.includes('%'))return false
  const ip=ipaddr.process(value)
  return ip.range()==='unicast'&&(ip.kind()==='ipv4'||ip.toByteArray()[0]>>5===1)
}

// Resolve once, pin the address and keep certificate validation on the DNS
// hostname. Do not follow redirects, expand XML entities or send an email address.
async function getConfig(host:string,path:string,signal:AbortSignal){
  if(!publicName(host))return
  const addresses=await lookup(host,{all:true})
  const address=addresses.find(row=>globalAddress(row.address))?.address
  if(!address||signal.aborted)return
  return new Promise<string|undefined>(resolve=>{
    const req=get({host:address,servername:host,headers:{Host:host,Accept:'application/xml,text/xml'},
      path,signal,agent:false,minVersion:'TLSv1.2',rejectUnauthorized:true},response=>{
      if(response.statusCode!==200||Number(response.headers['content-length'])>131072){
        response.destroy();resolve(undefined);return
      }
      const bytes:Buffer[]=[]
      let size=0
      response.on('data',(chunk:Buffer)=>{
        size+=chunk.length
        if(size>131072){response.destroy();resolve(undefined)}
        else bytes.push(chunk)
      })
      response.once('end',()=>resolve(response.complete?Buffer.concat(bytes).toString('utf8'):undefined))
      response.once('error',()=>resolve(undefined))
      response.once('close',()=>resolve(undefined))
    })
    req.once('error',()=>resolve(undefined))
  })
}

type Sources={
  srv:(name:string)=>Promise<SrvRecord[]>
  mx:(name:string)=>Promise<MxRecord[]>
  config:typeof getConfig
}
async function resolve(domain:string,sources:Sources,signal:AbortSignal){
  // Unsigned SRV answers may only suggest names under the entered domain.
  // An off-domain provider can publish a matching HTTPS configuration instead.
  const srv=async(service:string,port:number)=>{
    const records=await sources.srv('_'+service+'._tcp.'+domain).catch(()=>[])
    const ordered=records.sort((a,b)=>a.priority-b.priority||b.weight-a.weight)
    for(const row of ordered){
      const host=fqdn(row.name)
      if(row.port===port&&publicName(host)&&(host===domain||host.endsWith('.'+domain)))return host
    }
  }
  const [imaps,submissions,imap,submission,exchanges]=await Promise.all([
    srv('imaps',993),srv('submissions',465),srv('imap',143),srv('submission',587),sources.mx(domain).catch(()=>[]),
  ])
  const imapHost=imaps||imap,smtpHost=submissions||submission
  if(imapHost&&smtpHost)return {imapHost,smtpHost,imapPort:imaps?993:143,smtpPort:submissions?465:587} as ServerHint
  const hint=mxHint(exchanges)
  if(hint||signal.aborted)return hint
  const read=async(host:string,path:string)=>{
    try{
      const raw=await sources.config(host,path,signal)
      if(raw)return parseConfig(raw).find(item=>item.domains.includes(domain))?.hint
    }catch{/* Setup is still available offline. */}
  }
  const [subdomain,wellKnown]=await Promise.all([
    read('autoconfig.'+domain,'/mail/config-v1.1.xml'),
    read(domain,'/.well-known/autoconfig/mail/config-v1.1.xml'),
  ])
  return subdomain||wellKnown
}

export async function discover(domain:unknown,source?:Sources):Promise<ServerHint|undefined>{
  if(typeof domain!=='string')return
  const normalized=domain.trim().toLowerCase()
  if(!publicName(normalized))return
  if(local.has(normalized))return local.get(normalized)
  const resolver=new Resolver({timeout:1100,tries:1})
  const stop=new AbortController()
  try{
    const timeout=new Promise<undefined>(done=>stop.signal.addEventListener('abort',()=>done(undefined),{once:true}))
    const timer=setTimeout(()=>stop.abort(),3200)
    stop.signal.addEventListener('abort',()=>clearTimeout(timer),{once:true})
    return await Promise.race([timeout,resolve(normalized,source||{
      srv:name=>resolver.resolveSrv(name),mx:name=>resolver.resolveMx(name),config:getConfig,
    },stop.signal)])
  }catch{return}
  finally{stop.abort();resolver.cancel()}
}
