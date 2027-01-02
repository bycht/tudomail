import { setTimeout as delay } from 'node:timers/promises'
import { ImapFlow, type ImapFlowOptions } from 'imapflow'
import pkg from '../package.json' with {type:'json'}

export type ResolveProxy=(url:string)=>Promise<string>

export function imapClientInfo(){
  return {name:pkg.productName,version:pkg.version,vendor:'Tako'}
}

const unreachable=new Set([
  'CONNECT_TIMEOUT','GREETING_TIMEOUT','ENOTFOUND','EAI_AGAIN','ETIMEDOUT',
  'ECONNREFUSED','ECONNRESET','EHOSTUNREACH','ENETUNREACH','ClosedAfterConnectTLS',
])

async function localProxy(options:ImapFlowOptions,signal:AbortSignal,resolve?:ResolveProxy){
  if(!resolve||options.host!=='imap.gmail.com'||options.port!==993||!options.secure||
    options.proxy||options.transport)return
  // Only the first system route may opt in. Never take a proxy from account input.
  const routes=await Promise.race([
    resolve('https://imap.gmail.com:993'),delay(1500,'',{signal,ref:false}),
  ])
  const match=/^PROXY\s+(127\.0\.0\.1|localhost|\[::1\]):(\d{1,5})$/i.exec(routes.split(';')[0].trim())
  if(!match||+match[2]<1||+match[2]>65535)return
  return 'http://'+match[1]+':'+Number(match[2])
}

function beforeGreeting(client:ImapFlow,error:unknown){
  return client.greeting===undefined&&!client.byeReason&&!client.capabilities.size&&
    error&&typeof error==='object'&&!('authenticationFailed' in error)&&
    'code' in error&&unreachable.has(String(error.code))
}

export async function connectImap(options:ImapFlowOptions,signal:AbortSignal,resolveProxy?:ResolveProxy){
  signal.throwIfAborted()
  const proxy=await localProxy(options,signal,resolveProxy).catch(()=>undefined)
  signal.throwIfAborted()
  // Keep the normal connection timeout unless a second route is available.
  let client=new ImapFlow(proxy?{...options,connectionTimeout:Math.min(4500,options.connectionTimeout??4500)}:options)
  // close() alone cannot interrupt a pending HTTP CONNECT handshake in ImapFlow.
  const cancelled=Promise.withResolvers<never>()
  const cancel=()=>cancelled.reject(signal.reason)
  signal.addEventListener('abort',cancel,{once:true})
  // Server responses can contain account details. Keep errors out of logs.
  client.on('error',()=>{})
  try{
    try{
      await Promise.race([client.connect(),cancelled.promise])
    }catch(error){
      signal.throwIfAborted()
      // Only retry before the server greeting. Never replay sign-in or a mailbox operation.
      if(!proxy||!beforeGreeting(client,error))throw error
      client.close()
      client=new ImapFlow({...options,proxy})
      client.on('error',()=>{})
      await Promise.race([client.connect(),cancelled.promise])
    }
    signal.throwIfAborted()
    return client
  }catch(error){
    client.close()
    signal.throwIfAborted()
    throw error
  }finally{
    signal.removeEventListener('abort',cancel)
  }
}
