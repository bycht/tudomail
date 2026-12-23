import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { createAssistant } from '../desktop/ai/service.ts'
import type { Persistence } from '../desktop/ai/service.ts'
import { auth, resource } from '../desktop/ai/http.ts'
import type { Transport } from '../desktop/ai/http.ts'
import { endpoint } from '../desktop/ai/api.ts'
import type { APIInput } from '../src/prepared.ts'

const mail={subject:'Trip',text:'Bring a ticket for boarding.'}
const wire={action:'complete',title:'Pack for boarding',facts:[],choices:[],checklist:['ticket'],change:[],reference:'',draft:''}
const card={action:'complete',title:'Pack for boarding',detail:'',draft:'',
  blocks:[{type:'checklist',label:'Checklist',items:[{value:'ticket',reply:''}]}]}
const completed={type:'response.completed',response:{status:'completed',
  output:[{type:'message',content:[{type:'output_text',text:JSON.stringify(wire)}]}]}}
function events(...packets:unknown[]){
  const encoded=new TextEncoder().encode(packets.map(p=>'data: '+JSON.stringify(p)+'\n\n').join(''))
  return new Response(new ReadableStream({start(controller){
    controller.enqueue(encoded.slice(0,7))
    controller.enqueue(encoded.slice(7,17))
    controller.enqueue(encoded.slice(17))
    controller.close()
  }}),{headers:{'Content-Type':'text/event-stream'}})
}
function memory(){
  let content:Awaited<ReturnType<Persistence['read']>>
  return {read:async()=>structuredClone(content),write:async (next:NonNullable<typeof content>)=>{content=structuredClone(next)}}
}
const access='test-access-credential'
const client='sample-client'
const plan={provider:'chatgpt',returning:true,includeExisting:true} as const
const keys=await generateKeyPair('RS256')
const publicKey=await exportJWK(keys.publicKey)
async function provider(){
  const storage=memory()
  const calls:string[]=[]
  const sessions:URLSearchParams[]=[]
  const replies:Response[]=[]
  const mock={
    subject:'first-user',wrongClient:false,wrongNonce:false,denied:false,permission:true,expired:false,
    wrongState:false,revoked:false,issued:false,host:'',refreshCount:0,wrongAudience:false,
  }
  const checks:Error[]=[]
  function inspect(fn:()=>void){
    try {fn()}catch(error){checks.push(error as Error)}
  }
  async function open(value:string) {
    const link=new URL(value)
    const p=link.searchParams
    sessions.push(p)
    const callback=new URL(p.get('redirect_uri')!)
    inspect(()=>{
      assert.equal(link.origin+link.pathname,auth+'/api/accounts/authorize')
      assert.equal(callback.hostname,'127.0.0.1')
      assert.equal(callback.pathname,'/auth/callback')
      assert.ok(callback.port)
      assert.ok(p.get('scope')?.includes('chatgpt.tokens.use.direct'))
      assert.equal(p.get('resource'),resource)
      assert.equal(p.get('code_challenge_method'),'S256')
      assert.ok(p.get('state')&&p.get('nonce'))
      assert.ok(p.get('ext_agent_host_id')?.startsWith('urn:uuid:'))
      assert.equal(p.get('client_id'),mock.issued?client:'dynamic_agent_client')
      assert.equal(p.get('agent_name_hint'),mock.issued?null:'Breeze Mail')
      assert.equal(link.href.includes(access),false)
    })
    callback.searchParams.set('state','irrelevant')
    const stray=await fetch(callback)
    mock.wrongState=stray.status===400
    callback.searchParams.set('state',p.get('state')!)
    if(mock.denied)callback.searchParams.set('error','access_denied')
    else callback.searchParams.set('code','auth-code')
    if(!mock.issued||mock.wrongClient)callback.searchParams.set('client_id',mock.wrongClient?'different':client)
    await fetch(callback)
  }
  const http:Transport=async(url,init)=>{
    calls.push(url)
    inspect(()=>assert.equal(init.redirect,'error'))
    if(url===auth+'/api/accounts/oauth/token'){
      const fields=init.body as URLSearchParams
      inspect(()=>{
        assert.equal(fields.get('client_id'),client)
        assert.equal(fields.get('resource'),resource)
      })
      if(fields.get('grant_type')==='refresh_token'){
        mock.refreshCount++
        inspect(()=>assert.equal(fields.get('refresh_token'),'refresh-one'))
        return Response.json({access_token:access,refresh_token:'refresh-two',expires_in:3600})
      }
      const params=sessions.at(-1)!
      inspect(()=>{
        assert.equal(fields.get('code'),'auth-code')
        assert.equal(fields.get('redirect_uri'),params.get('redirect_uri'))
        assert.equal(createHash('sha256').update(fields.get('code_verifier')!).digest('base64url'),params.get('code_challenge'))
      })
      const token=await new SignJWT({nonce:mock.wrongNonce?'other':params.get('nonce'),email:'alex@example.com'})
        .setProtectedHeader({alg:'RS256'}).setSubject(mock.subject).setAudience(mock.wrongAudience?'mismatch':client)
        .setIssuer(auth).setIssuedAt().setExpirationTime('1h').sign(keys.privateKey)
      return Response.json({access_token:access,id_token:token,expires_in:mock.expired?1:3600,refresh_token:'refresh-one',
        scope:'openid email profile offline_access resource.invoke'+(mock.permission?' chatgpt.tokens.use.direct':'')})
    }
    if(url===auth+'/.well-known/jwks.json')return Response.json({keys:[publicKey]})
    if(url===auth+'/api/accounts/oauth/revoke'){
      const fields=init.body as URLSearchParams
      mock.revoked=fields.get('token')===(mock.refreshCount?'refresh-two':'refresh-one')&&fields.get('client_id')===client
      return new Response('')
    }
    inspect(()=>assert.equal(new Headers(init.headers).get('Authorization'),'Bearer '+access))
    if(url===resource+'/models')return Response.json({models:[{slug:'hidden-mini',visibility:'hide'},{slug:'available-mini',visibility:'list'}]})
    if(url===resource+'/responses'){
      inspect(()=>{
        const body=JSON.parse(String(init.body))
        assert.equal(body.store,false)
        assert.equal(body.stream,true)
        assert.equal(body.model,'available-mini')
        assert.equal(body.text.format.strict,true)
        assert.equal(body.tools,undefined)
        assert.equal(body.previous_response_id,undefined)
        assert.equal(body.input[0].content,'Email: '+mail.subject+'\n'+mail.text+'\nJSON:')
      })
      return replies.shift()||events({type:'response.output_text.delta',delta:'unfinished'},completed)
    }
    throw new Error('Unexpected URL')
  }
  const create=()=>createAssistant(storage,open,http)
  return {ai:await create(),create,calls,storage,mock,sessions,replies,checks}
}

test('ChatGPT consent, validated loopback, PKCE, independent model catalog, token rotation and sign out',async()=>{
  const {ai,create,storage,mock,sessions,calls,checks}=await provider()
  mock.expired=true
  const status=await ai.connect(plan)
  assert.ok(mock.wrongState)
  assert.equal(status.model,'available-mini')
  assert.equal(status.account,'alex@example.com')
  assert.equal(status.welcome,true)
  assert.equal(JSON.stringify(status).includes(access),false)
  assert.equal(calls.includes(resource+'/responses'),false)
  const reopened=await create()
  assert.deepEqual(await reopened.prepare({...mail,from:'ignored',files:['unused']}),{card})
  assert.deepEqual(await reopened.prepare(mail),{card})
  assert.equal(mock.refreshCount,1)
  assert.deepEqual(await reopened.disconnect(),{returning:'alex@example.com'})
  assert.ok(mock.revoked)
  assert.ok(!(await storage.read())?.active)
  assert.deepEqual(await reopened.prepare(mail),{error:'disabled'})
  mock.issued=true
  assert.equal((await reopened.connect(plan)).welcome,false)
  assert.equal(sessions[1].get('ext_agent_host_id'),sessions[0].get('ext_agent_host_id'))
  assert.notEqual(sessions[0].get('state'),sessions[1].get('state'))
  assert.notEqual(sessions[0].get('nonce'),sessions[1].get('nonce'))
  assert.deepEqual(checks,[])
})
test('A browser denial, bad nonce or wrong audience does not enable mail access',async()=>{
  for(const fault of ['denied','wrongNonce','wrongAudience'] as const){
    const {ai,mock,calls,checks}=await provider()
    mock[fault]=true
    assert.equal((await ai.connect(plan)).provider,undefined)
    assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
    assert.equal(calls.some(c=>c.startsWith(resource)),false)
    if(mock.denied)assert.equal(calls.length,0)
    assert.deepEqual(checks,[])
  }
})
test('Missing plan permission blocks inference and retries consent with the saved registration',async()=>{
  const {ai,mock,calls,sessions,checks}=await provider()
  mock.permission=false
  assert.equal((await ai.connect(plan)).error,'scope')
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.equal(calls.some(c=>c.startsWith(resource)),false)
  mock.issued=true
  mock.permission=true
  assert.equal((await ai.connect(plan)).provider,'chatgpt')
  assert.equal(sessions[1].get('prompt'),'consent')
  assert.deepEqual(checks,[])
})
test('A saved registration rejects a different client or identity',async()=>{
  for(const identity of ['client','subject']){
    const {ai,mock,checks}=await provider()
    await ai.connect(plan)
    await ai.disconnect()
    mock.issued=true
    if(identity==='client')mock.wrongClient=true
    else mock.subject='another-user'
    const state=await ai.connect(plan)
    assert.equal(state.provider,undefined)
    assert.equal(state.returning,'alex@example.com')
    assert.deepEqual(checks,[])
  }
})
test('Partial streams never create a card. A usage limit persists across launches without fallback billing',async()=>{
  const {ai,create,calls,replies,checks}=await provider()
  await ai.connect(plan)
  replies.push(events({type:'response.output_text.delta',delta:JSON.stringify(wire)}),
    events({type:'response.failed',response:{error:{code:'subscription_sharing_usage_limit_exceeded'}}}))
  assert.deepEqual(await ai.prepare(mail),{error:'invalid'})
  assert.deepEqual(await ai.prepare(mail),{error:'limit'})
  const count=calls.length
  const next=await create()
  assert.deepEqual(await next.prepare(mail),{error:'limit'})
  assert.equal(calls.length,count)
  assert.equal(next.status().provider,'chatgpt')
  assert.equal((await next.resume()).error,undefined)
  assert.deepEqual(await next.prepare(mail),{card})
  assert.deepEqual(checks,[])
})

const key='test-key-for-a-synthetic-account'
const compatible:APIInput={provider:'compatible',key,base:'https://api.example.com/v1/'}
test('Custom API destinations require explicit secure origins. No redirects or embedded credentials',()=>{
  for(const base of ['http://api.example.com','https://a:b@api.example.com','javascript:invalid','file:///tmp','https://test.invalid?or=1','https://other.invalid#fragment'])
    assert.equal(endpoint({...compatible,base}),undefined)
  assert.equal(endpoint({...compatible,base:'http://127.0.0.1:7132/v1'}),'http://127.0.0.1:7132/v1')
  assert.equal(endpoint({...compatible,provider:'openai'}),resource)
  assert.equal(endpoint({...compatible,provider:'claude'}),'https://api.anthropic.com/v1')
})
test('API key setup checks the catalog before consent and only enables the selected model and provider',async()=>{
  for(const provider of ['compatible','openai','claude'] as const){
    const storage=memory()
    const input={...compatible,provider}
    const model=provider==='claude'?'claude-haiku-5-5':'gpt-4.1-mini'
    const calls:{url:string,init:RequestInit}[]=[]
    const http:Transport=async(url,init)=>{
      calls.push({url,init})
      if(url.includes('/models'))return Response.json({data:[{id:model},{id:key},{id:'<bad>'}]})
      if(provider==='openai')return events(completed)
      if(provider==='claude')return Response.json({stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(wire)}]})
      return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(wire)}}]})
    }
    const ai=await createAssistant(storage,async()=>{throw new Error('no browser')},http)
    const view=await ai.checkKey(input)
    assert.ok('id' in view)
    assert.deepEqual(view.models,[model])
    assert.equal(JSON.stringify(view).includes(key),false)
    assert.equal(await storage.read(),undefined)
    assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
    assert.equal(calls.length,1)
    assert.equal(calls[0].init.body,undefined)
    const status=await ai.connect({provider,id:view.id,model,includeExisting:false})
    assert.equal(status.provider,provider)
    assert.equal(JSON.stringify(status).includes(key),false)
    assert.equal(status.base,endpoint(input))
    assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
    assert.deepEqual(await ai.prepare({...mail,arrived:Date.now()}),{card})
    assert.equal(calls.length,2)
    assert.equal(calls[1].url,endpoint(input)+({compatible:'/chat/completions',openai:'/responses',claude:'/messages'}[provider]))
    const headers=new Headers(calls[1].init.headers)
    assert.equal(provider==='claude'?headers.get('x-api-key'):headers.get('Authorization'),provider==='claude'?key:'Bearer '+key)
    for(const call of calls)assert.equal(call.init.redirect,'error')
    assert.equal(JSON.parse(String(calls[1].init.body)).model,model)
    await ai.disconnect()
    assert.equal((await storage.read())?.active,undefined)
  }
})
test('Unverified, expired and modified key selections never activate a connection',async()=>{
  const storage=memory()
  const http:Transport=async(_url,init)=>new Headers(init.headers).get('Authorization')==='Bearer '+key?
    Response.json({data:[{id:'mail-small'}]}):Response.json({error:{message:'Bad key'}},{status:401})
  const ai=await createAssistant(storage,async()=>{},http)
  assert.deepEqual(await ai.checkKey({...compatible,key:'unrecognized'}),{error:'key'})
  assert.deepEqual(await ai.checkKey({...compatible,base:'http://invalid.example.com'}),{error:'endpoint'})
  for(const invalid of ['key','expired','model']){
    const view=await ai.checkKey(compatible)
    assert.ok('id' in view)
    if(invalid==='expired')ai.clearKey()
    const state=await ai.connect({provider:invalid==='key'?'openai':'compatible',id:view.id,
      model:invalid==='model'?'unlisted':'mail-small',includeExisting:true})
    assert.equal(state.error,'expired')
    assert.equal(await storage.read(),undefined)
  }
})
test('No plaintext fallback if the protected vault cannot be opened',async()=>{
  let accessed=false
  const ai=await createAssistant({read:async()=>{throw Error('unavailable')},write:async()=>{accessed=true}},
    async()=>{accessed=true},async()=>{accessed=true;return new Response()})
  assert.equal((await ai.connect(plan)).error,'storage')
  await ai.checkKey(compatible)
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.equal(accessed,false)
})

test('A failed provider change keeps the active account. A successful replacement uses only the selected model',async()=>{
  const storage=memory()
  const calls:string[]=[]
  const requests:RequestInit[]=[]
  const ai=await createAssistant(storage,async()=>{},async(url,init)=>{
    calls.push(url)
    requests.push(init)
    if(url.includes('unreachable'))return Response.json({},{status:401})
    if(url.endsWith('/models'))return Response.json({data:[{id:'gpt-4.1'},{id:'gpt-4.1-mini'}]})
    return events(completed)
  })
  const first=await ai.checkKey(compatible)
  assert.ok('id' in first)
  const selected=await ai.connect({provider:'compatible',id:first.id,model:'gpt-4.1-mini',includeExisting:false})
  assert.equal(selected.base,'https://api.example.com/v1')
  const rejected=await ai.checkKey({...compatible,replace:true,base:'https://unreachable.example/v1'})
  assert.deepEqual(rejected,{error:'key'})
  assert.equal(ai.status().base,selected.base)
  const existing=await ai.checkKey({...compatible,replace:true,reuse:true,key:'',base:'https://override.example.com/'})
  assert.ok('id' in existing)
  assert.equal(existing.base,selected.base)
  assert.equal(calls.at(-1),'https://api.example.com/v1/models')
  const updated=await ai.connect({provider:'compatible',id:existing.id,model:'gpt-4.1',replace:true,includeExisting:true})
  assert.equal(updated.model,'gpt-4.1')
  assert.equal(updated.since,selected.since)
  const changed=await ai.checkKey({provider:'openai',key:'another-test-key',replace:true})
  assert.ok('id' in changed)
  assert.equal(ai.status().provider,'compatible')
  const result=await ai.connect({provider:'openai',model:'gpt-4.1-mini',id:changed.id,replace:true,includeExisting:true})
  assert.equal(result.provider,'openai')
  assert.deepEqual(await ai.prepare(mail),{card})
  assert.equal(calls.at(-1),resource+'/responses')
  assert.equal(new Headers(requests.at(-1)?.headers).get('Authorization'),'Bearer another-test-key')
  assert.equal(JSON.stringify(await storage.read()).includes(key),false)
})
test('Canceling a pending sign-in shuts the loopback server and preserves the previous API connection',async()=>{
  const ready=Promise.withResolvers<string>()
  const ai=await createAssistant(memory(),async(url)=>{ready.resolve(url)},async()=>Response.json({data:[{id:'small'}]}))
  const view=await ai.checkKey(compatible)
  assert.ok('id' in view)
  await ai.connect({provider:'compatible',id:view.id,model:'small',includeExisting:true})
  const waiting=ai.connect({...plan,replace:true})
  const redirect=new URL(await ready.promise).searchParams.get('redirect_uri')!
  ai.cancel()
  await waiting
  assert.equal(ai.status().provider,'compatible')
  await assert.rejects(fetch(redirect))
})
