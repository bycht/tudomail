import {lookup} from 'node:dns/promises'
import type {ClientRequest,IncomingMessage} from 'node:http'
import {get,type RequestOptions} from 'node:https'
import limit from 'p-limit'
import {publicName} from './config.ts'
import {globalAddress} from './discover.ts'
import {rasterPixels} from '../../src/bodyRaster.ts'

type Network={
  resolve:(host:string)=>Promise<{address:string}[]>
  get:(options:RequestOptions,respond:(response:IncomingMessage)=>void)=>ClientRequest
}
const direct:Network={resolve:host=>lookup(host,{all:true}),get}
const run=limit(4)
const maxImages=32,perImage=2*1024*1024,perMessage=8*1024*1024
const formats=['image/png','image/jpeg','image/gif','image/webp']

function imageUrl(raw:unknown){
  if(typeof raw!=='string'||raw.length>4096||/[\x00-\x20\x7f\\]/.test(raw)||
    !/^https:\/\/[^/?#@]+(?:[/?#]|$)/i.test(raw))return
  try{
    const url=new URL(raw)
    if(url.port||url.username||url.password||!publicName(url.hostname))return
    url.hash=''
    return url
  }catch{return}
}

type Budget={left:number,pixels:number,signal:AbortSignal}
async function download(url:URL,budget:Budget,network:Network){
  if(budget.signal.aborted||budget.left<=0)return null
  const host=url.hostname
  const signal=AbortSignal.any([budget.signal,AbortSignal.timeout(6500)])
  const {promise,resolve}=Promise.withResolvers<string|null>()
  const fail=()=>resolve(null)
  signal.addEventListener('abort',fail,{once:true})
  try{
    const records=await Promise.race([network.resolve(host),promise])
    if(signal.aborted||budget.left<=0||!Array.isArray(records))return null
    const addresses=records.filter(row=>globalAddress(row.address))
    const address=(addresses.find(row=>!row.address.includes(':'))||addresses[0])?.address
    if(!address)return null
    // A fresh socket pinned to one public address. Keep SNI and certificate
    // verification on the original host. No session cookies or redirects.
    const req=network.get({
      host:address,port:443,servername:host,agent:false,minVersion:'TLSv1.2',rejectUnauthorized:true,
      path:url.pathname+url.search,signal,headers:{Host:host,Accept:formats.join(', ')},
    },response=>{
      const type=response.headers['content-type']?.split(';')[0].trim().toLowerCase()||''
      const coding=response.headers['content-encoding']
      if(response.statusCode!==200||!formats.includes(type)||coding&&coding!=='identity'||
        Number(response.headers['content-length'])>Math.min(perImage,budget.left)){
        fail();response.destroy();return
      }
      let size=0
      const chunks:Buffer[]=[]
      response.on('data',(chunk:Buffer)=>{
        size+=chunk.length
        budget.left-=chunk.length
        if(size>perImage||budget.left<0){fail();response.destroy();return}
        chunks.push(chunk)
      })
      response.once('end',()=>{
        if(!response.complete||signal.aborted)return fail()
        const bytes=Buffer.concat(chunks)
        const pixels=rasterPixels(type,bytes)
        if(!pixels||pixels>budget.pixels)return fail()
        budget.pixels-=pixels
        resolve('data:'+type+';base64,'+bytes.toString('base64'))
      })
      response.once('error',fail)
      response.once('close',fail)
    })
    req.once('error',fail)
    req.once('close',fail)
    return await promise
  }catch{return null}
  finally{signal.removeEventListener('abort',fail)}
}

// Each batch is bounded independently. No cross-message URL or image cache.
export async function loadBodyImages(urls:unknown,network:Network=direct):Promise<(string|null)[]>{
  if(!Array.isArray(urls)||urls.length>maxImages)return []
  const budget={left:perMessage,pixels:48_000_000,signal:AbortSignal.timeout(15_000)}
  const pending=new Map<string,Promise<string|null>>()
  const results=await Promise.all(urls.map(raw=>{
    const url=imageUrl(raw)
    if(!url)return null
    if(!pending.has(url.href))pending.set(url.href,run(download,url,budget,network))
    return pending.get(url.href)!
  }))
  // Duplicates cost only one download, but still count towards the IPC payload.
  let left=Math.ceil(perMessage/3)*4+maxImages*32
  return results.map(data=>{
    if(!data||data.length>left)return null
    left-=data.length
    return data
  })
}
