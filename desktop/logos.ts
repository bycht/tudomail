import {LRUCache} from 'lru-cache'
import limit from 'p-limit'
import {lookupDomain} from '../src/senderDomain.ts'

type Request=(url:string,options:RequestInit)=>Promise<Response>
const maxBytes=96*1024,minute=60_000,day=1440*minute
const signature=Buffer.from('89504e470d0a1a0a0000000d49484452','hex')

// The URL always points at one icon provider. Never open a sender's own
// site, an email image or a redirect. Only small raster images reach <img>.
async function readIcon(response:Response){
  const reader=response.body?.getReader()
  if(!reader)return
  try{
    if(response.status!==200||response.redirected||
      response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='image/png'||
      Number(response.headers.get('content-length'))>maxBytes)return
    const chunks:Uint8Array[]=[]
    let size=0
    while(true){
      const {done,value}=await reader.read()
      if(done)break
      size+=value.length
      if(size>maxBytes)return
      chunks.push(value)
    }
    const bytes=Buffer.concat(chunks)
    if(size<57||!bytes.subarray(0,16).equals(signature)||
      !bytes.subarray(-12).equals(Buffer.from('0000000049454e44ae426082','hex')))return
    const w=bytes.readUInt32BE(16),h=bytes.readUInt32BE(20)
    if(w<12||h<12||w>256||h>256)return
    return 'data:image/png;base64,'+bytes.toString('base64')
  }finally{await reader.cancel().catch(()=>{})}
}

export function createLogoLookup(request:Request){
  const icons=new LRUCache<string,string>({max:384})
  const pending=new Map<string,Promise<string|undefined>>()
  const run=limit(4)
  return async (domain:unknown)=>{
    if(!lookupDomain(domain))return
    const cached=icons.get(domain)
    if(cached!==undefined)return cached||undefined
    const loading=pending.get(domain)
    if(loading)return loading
    if(pending.size>=128)return
    const result=run(async()=>{
      try{
        const response=await request('https://twenty-icons.com/'+domain+'/64',{
          signal:AbortSignal.timeout(5500),credentials:'omit',redirect:'error',
          referrerPolicy:'no-referrer',headers:{Accept:'image/png'},
        })
        const image=await readIcon(response)
        icons.set(domain,image||'',{ttl:image?7*day:response.status===404?day:5*minute})
        return image
      }catch{
        icons.set(domain,'',{ttl:minute})
      }
    }).finally(()=>pending.delete(domain))
    pending.set(domain,result)
    return result
  }
}
