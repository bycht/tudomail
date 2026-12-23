export type Transport=(url:string,init:RequestInit)=>Promise<Response>
export type Fault='offline'|'login'|'limit'|'unavailable'|'invalid'|'cancelled'|'storage'|'connection'
export class AIError extends Error {
  declare reason:Fault
  constructor(reason:Fault){
    super(reason)
    this.reason=reason
  }
}
export function failure(error:unknown,signal:AbortSignal):Fault{
  if(signal.aborted)return 'cancelled'
  return error instanceof AIError?error.reason:'offline'
}
export function remoteError(code:unknown,status=0){
  if(status===429||code==='subscription_sharing_usage_limit_exceeded'||code==='rate_limit_exceeded')return new AIError('limit')
  if(status===401||code==='invalid_grant'||code==='invalid_token')return new AIError('login')
  if(status>=500||code==='subscription_sharing_usage_unavailable')return new AIError('offline')
  return new AIError('unavailable')
}
export async function request(http:Transport,url:string,signal:AbortSignal,options:RequestInit={}) {
  signal.throwIfAborted()
  const response=await http(url,{...options,signal,credentials:'omit',redirect:'error',cache:'no-store'})
  if(!response.ok){
    let code
    try {
      const body=await response.json()
      code=body?.error?.code||body?.error
    }catch{}
    throw remoteError(code,response.status)
  }
  return response
}

export const auth='https://auth.openai.com'
export const resource='https://api.openai.com/v1'
export const anthropic='https://api.anthropic.com/v1'
export const headersForClaude=(key:string)=>({'x-api-key':key,'anthropic-version':'2026-10-21'})
export const headersForGPT=(token:string)=>({Authorization:'Bearer '+token})
