export type Transport=(url:string,init:RequestInit)=>Promise<Response>
export type Fault='offline'|'login'|'limit'|'unavailable'|'invalid'|'cancelled'|'storage'|'connection'
type SetupError='blocked'|'policy'|'catalog'
export class AIError extends Error {
  declare reason:Fault
  readonly setupError?:SetupError
  constructor(reason:Fault,setupError?:SetupError){
    super(reason)
    this.reason=reason
    this.setupError=setupError
  }
}
export function failure(error:unknown,signal:AbortSignal):Fault{
  if(signal.aborted)return 'cancelled'
  return error instanceof AIError?error.reason:'offline'
}
export function remoteError(code:unknown,status=0){
  if(status===429||code==='subscription_sharing_usage_limit_exceeded'||code==='subscription_sharing_workplace_individual_usage_limit_exceeded'||code==='rate_limit_exceeded')return new AIError('limit')
  if(status===401||code==='invalid_grant'||code==='invalid_token')return new AIError('login')
  if(status>=500||code==='subscription_sharing_usage_unavailable'||code==='subscription_sharing_user_unavailable')return new AIError('offline')
  if(status===403||code==='subscription_sharing_user_not_eligible')return new AIError('unavailable','policy')
  return new AIError('unavailable')
}
export async function request(http:Transport,url:string,signal:AbortSignal,options:RequestInit={}) {
  signal.throwIfAborted()
  const response=await http(url,{...options,signal,credentials:'omit',redirect:'error',cache:'no-store'})
  if(!response.ok){
    if(response.status===403&&response.headers.get('content-type')?.toLowerCase().startsWith('text/html')){
      await response.body?.cancel().catch(()=>{})
      throw new AIError('unavailable','blocked')
    }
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
export const headersForGPT=(token:string)=>({Authorization:'Bearer '+token})
