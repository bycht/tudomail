import { randomUUID } from 'node:crypto'
import { anthropic, headersForClaude, headersForGPT, request, resource } from './http.ts'
import type { Transport } from './http.ts'
import type { APIInput, APISelection, APIProvider } from '../../src/prepared.ts'

export type ProviderKey={provider:APIProvider,key:string,base:string}
export type CheckedKey={account:ProviderKey,view:APISelection,expires:number,reuse?:boolean}

export function endpoint(input:APIInput):string|undefined{
  if(input.provider==='openai')return resource
  if(input.provider==='claude')return anthropic
  if(input.provider!=='compatible'||typeof input.base!=='string'||input.base.length>512||/[\s\\?#@]/.test(input.base))return
  try {
    const url=new URL(input.base)
    if(url.username||url.password||url.search||url.hash)return
    const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
    if(url.protocol!=='https:'&&!(local&&url.protocol==='http:'))return
    return url.href.replace(/\/+$/,'')
  }catch{return}
}

export function validKey(key:unknown){
  return typeof key==='string'&&/^[\x21-\x7e]{4,1024}$/.test(key)
}
export async function inspectKey(http:Transport,signal:AbortSignal,account:ProviderKey):Promise<CheckedKey>{
  const {provider,base,key}=account
  const claude=provider==='claude'
  const headers=claude?headersForClaude(key):headersForGPT(key)
  const res=await request(http,base+'/models'+(claude?'?limit=100':''),signal,{headers})
  const data=(await res.json())?.data
  const supported=(id:string)=>provider==='compatible'||
    (claude?/^claude-(?:sonnet|opus|haiku|fable|[34])/i.test(id):
      /^(?:gpt-(?:4|[5-9])|o[134])/.test(id)&&!/audio|image|transcrib|realtime|search|tts|computer|deep-research|codex|preview/i.test(id))
  const score=(id:string)=>(/(?:haiku|mini)/i.test(id)?0:2)+(/-20\d{2}(?:\d|-)/.test(id)?1:0)
  const list=new Set<string>()
  if(Array.isArray(data))for(const entry of data){
    const id=entry?.id
    if(typeof id==='string'&&/^[a-z0-9._/:-]{1,120}$/i.test(id)&&!id.includes(key)&&supported(id))list.add(id)
    if(list.size>=1000)break
  }
  const models=[...list].sort((a,b)=>score(a)-score(b)||b.localeCompare(a,'en',{numeric:true}))
  return {view:{models,base,id:randomUUID()},account,expires:Date.now()+5*60_000}
}
