import { randomUUID } from 'node:crypto'
import { ASTRA_MODEL } from '../../src/prepared.ts'
import { headersForGPT, request, resource } from './http.ts'
import type { Transport } from './http.ts'
import type { APIInput, APISelection, APIProvider } from '../../src/prepared.ts'

export type ProviderKey={provider:APIProvider,key:string,base:string}
export type CheckedKey={account:ProviderKey,view:APISelection,expires:number,reuse?:boolean}

export function endpoint(input:APIInput):string|undefined{
  if(input.provider==='openai'&&(input.base===undefined||input.base===resource))return resource
}

export function validKey(key:unknown){
  return typeof key==='string'&&/^[\x21-\x7e]{4,1024}$/.test(key)
}
export async function inspectKey(http:Transport,signal:AbortSignal,account:ProviderKey):Promise<CheckedKey>{
  const {base,key}=account
  if(account.provider!=='openai'||base!==resource)throw Error('Unsupported connection')
  const res=await request(http,resource+'/models',signal,{headers:headersForGPT(key)})
  const data=(await res.json())?.data
  const models=Array.isArray(data)&&data.some(entry=>entry?.id===ASTRA_MODEL)?[ASTRA_MODEL]:[]
  return {view:{models,base,id:randomUUID()},account,expires:Date.now()+5*60_000}
}
