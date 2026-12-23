import { translate, type Language } from '../../src/i18n.ts'
import { createHash, randomBytes } from 'node:crypto'
import { createServer } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { createLocalJWKSet, jwtVerify } from 'jose'
import { AIError, request, auth, resource } from './http.ts'
import type { Transport } from './http.ts'

export class Denied extends Error {}
export type Registration={client:string,subject:string,email?:string}
export type Grant={access:string,refresh:string,expires:number,scopes:string[]}
type Open=(url:string)=>Promise<void>
const direct='chatgpt.tokens.use.direct'
export function canUsePlan(grant:Grant){return grant.scopes.includes(direct)}
const random=()=>randomBytes(32).toString('base64url')
const callbackPath='/auth/callback'
const dynamic='dynamic_agent_client'

async function authorize(open:Open,signal:AbortSignal,host:string,previous?:Registration,consent=false,lang:Language='en') {
  const state=random(),nonce=random(),verifier=random()
  const server=createServer({requestTimeout:10_000,headersTimeout:8_000,keepAliveTimeout:1_000})
  const {promise,resolve,reject}=Promise.withResolvers<{code:string,client:string}>()
  const abort=()=>reject(new AIError('cancelled'))
  // A stray request should neither complete nor cancel a pending authorization.
  try{
    signal.throwIfAborted()
    await new Promise<void>((done,fail)=>{
      server.once('error',fail)
      server.listen(0,'127.0.0.1',done)
    })
    const address=server.address()
    if(!address||typeof address==='string')throw new AIError('connection')
    const base='127.0.0.1:'+address.port
    const redirect='http://'+base+callbackPath
    const params=new URLSearchParams({
      client_id:previous?.client||dynamic,ext_agent_host_id:host,
      response_type:'code',redirect_uri:redirect,
      scope:'openid profile email offline_access resource.invoke '+direct,resource,state,nonce,
      code_challenge:createHash('sha256').update(verifier).digest('base64url'),code_challenge_method:'S256',
    })
    if(!previous)params.set('agent_name_hint','Breeze Mail')
    if(previous?.email)params.set('login_hint',previous.email)
    if(consent)params.set('prompt','consent')
    server.on('request',(req,res)=>{
      const end=(status:number,text:string)=>res.writeHead(status,{
        'Content-Type':'text/plain; charset=utf-8','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
        'Referrer-Policy':'no-referrer','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',Connection:'close',
      }).end(text)
      if(req.method!=='GET'||req.headers.host!==base||!req.url?.startsWith(callbackPath+'?'))return end(404,'Not found')
      const args=new URLSearchParams(req.url.slice(callbackPath.length+1))
      if(args.getAll('state').length!==1||args.get('state')!==state)return end(400,translate(lang,'This sign-in link is not valid.'))
      const code=args.get('code')
      const client=args.get('client_id')??previous?.client
      if(args.has('error')||!code||args.getAll('code').length!==1||!client||client===dynamic||
        args.getAll('client_id').length>1||client.length>512||previous&&client!==previous.client) {
        end(400,translate(lang,'Sign-in was not completed. Return to Breeze Mail.'))
        reject(args.get('error')==='access_denied'?new Denied():new AIError('connection'))
        return
      }
      end(200,translate(lang,'You can close this tab and return to Breeze Mail to finish connecting.'))
      resolve({code,client})
    })
    signal.throwIfAborted()
    signal.addEventListener('abort',abort,{once:true})
    void open(auth+'/api/accounts/authorize?'+params).catch(()=>reject(new AIError('connection')))
    return {...await promise,redirect,verifier,nonce}
  } finally {
    signal.removeEventListener('abort',abort)
    server.close()
    server.closeIdleConnections()
  }
}
async function tokenRequest(http:Transport,signal:AbortSignal,fields:Record<string,string>){
  const res=await request(http,auth+'/api/accounts/oauth/token',signal,{
    method:'POST',body:new URLSearchParams({...fields,resource}),
  })
  return await res.json()
}
function parseGrant(json:Record<string,unknown>,prior?:Grant):Grant {
  const {access_token:access,refresh_token,scope,expires_in}=json
  const refresh=refresh_token??prior?.refresh
  const scopes=typeof scope==='string'?scope.split(/\s+/):prior?.scopes||[]
  const seconds=Number(expires_in)
  if(typeof access!=='string'||!access||typeof refresh!=='string'||!refresh||!Number.isFinite(seconds)||seconds<=0)
    throw new AIError('login')
  return {access,refresh,scopes,expires:Date.now()+1000*seconds}
}
export async function signIn(http:Transport,open:Open,signal:AbortSignal,host:string,previous?:Registration,consent=false,lang:Language='en'){
  const {code,client,redirect,verifier,nonce}=await authorize(open,signal,host,previous,consent,lang)
  const json=await tokenRequest(http,signal,{
    grant_type:'authorization_code',client_id:client,code,code_verifier:verifier,redirect_uri:redirect,
  })
  if(typeof json?.id_token!=='string')throw new AIError('login')
  const keys=await (await request(http,auth+'/.well-known/jwks.json',signal)).json()
  let payload
  try {
    const identity=await jwtVerify(json.id_token,createLocalJWKSet(keys),{
      algorithms:['RS256'],issuer:auth,audience:client,requiredClaims:['exp','nonce','sub'],
    })
    payload=identity.payload
  }catch{throw new AIError('login')}
  if(!payload.sub||payload.nonce!==nonce||previous&&payload.sub!==previous.subject)throw new AIError('login')
  const email=typeof payload.email==='string'&&payload.email_verified!==false?payload.email.slice(0,254):undefined
  return {profile:{client,subject:payload.sub,email},grant:parseGrant(json)}
}
export async function refresh(http:Transport,signal:AbortSignal,client:string,prior:Grant){
  const json=await tokenRequest(http,signal,{grant_type:'refresh_token',client_id:client,refresh_token:prior.refresh})
  return parseGrant(json,prior)
}
export async function revoke(http:Transport,profile:Registration,grant:Grant){
  for(const pause of [0,500,1500]){
    if(pause)await delay(pause)
    try {
      const res=await request(http,auth+'/api/accounts/oauth/revoke',AbortSignal.timeout(4000),{
        method:'POST',body:new URLSearchParams({token:grant.refresh,token_type_hint:'refresh_token',client_id:profile.client}),
      })
      return res.status===200
    }catch(e){if(e instanceof AIError && e.reason!=='offline')break}
  }
  return false
}
