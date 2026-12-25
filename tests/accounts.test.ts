import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { SignJWT, exportJWK, generateKeyPair } from 'jose'
import { createAssistant } from '../desktop/ai/service.ts'
import type { Persistence } from '../desktop/ai/service.ts'
import { auth, resource } from '../desktop/ai/http.ts'
import type { Transport } from '../desktop/ai/http.ts'
import { endpoint } from '../desktop/ai/api.ts'
import { ASTRA_MODEL,type APIInput } from '../src/prepared.ts'

const mail={subject:'Trip',text:'Bring a ticket for boarding.'}
const wire={action:'complete',title:'Pack for boarding',facts:[],choices:[],checklist:['ticket'],change:[],reference:'',draft:''}
const card={action:'complete',title:'Pack for boarding',detail:'',draft:'',
  blocks:[{type:'checklist',label:'Checklist',items:[{value:'ticket',reply:''}]}]}
const completed={type:'response.completed',response:{status:'completed',model:ASTRA_MODEL,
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
      assert.equal(p.get('agent_name_hint'),mock.issued?null:'Tudo Mail')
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
    inspect(()=>assert.equal(init.credentials,'omit'))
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
    if(url===resource+'/models')return Response.json({models:[{slug:'hidden-mini',visibility:'hide'},{slug:'available-mini',visibility:'list'},{slug:'gpt-6.3-astra',visibility:'list'}]})
    if(url===resource+'/responses'){
      inspect(()=>{
        const body=JSON.parse(String(init.body))
        assert.equal(body.store,false)
        assert.equal(body.stream,true)
        assert.equal(body.model,'gpt-6.3-astra')
        assert.equal(body.text.format.strict,true)
        assert.equal(body.tools,undefined)
        assert.equal(body.previous_response_id,undefined)
        const input=body.input[0].content.split('\n')
        if(input.length===4)assert.match(input.shift(),/^Assess as of \d{4}-\d\d-\d\dT\d\d:\d\d[+-]\d\d:\d\d$/)
        assert.equal(input.join('\n'),'Email: '+mail.subject+'\n'+mail.text+'\nJSON:')
      })
      return replies.shift()||events({type:'response.output_text.delta',delta:'unfinished'},completed)
    }
    throw new Error('Unexpected URL')
  }
  const create=()=>createAssistant(storage,open,http)
  return {ai:await create(),create,calls,storage,mock,sessions,replies,checks,open,http}
}

test('All ChatGPT plan operations use the desktop network even when direct requests fail',async()=>{
  const {storage,open,http,calls,mock,checks}=await provider()
  const direct:string[]=[]
  const ai=await createAssistant(storage,open,async url=>{
    direct.push(url)
    return new Response('<html>Blocked</html>',{status:403,headers:{'Content-Type':'text/html'}})
  },http)
  mock.expired=true
  const state=await ai.connect({...plan,includeExisting:false})
  assert.equal(state.error,undefined)
  assert.equal(state.model,'gpt-6.3-astra')
  assert.deepEqual(await ai.prepare({...mail,arrived:1}),{error:'disabled'})
  assert.deepEqual(await ai.prepare({...mail,arrived:Date.now()}),{card})
  await ai.disconnect()
  assert.deepEqual(direct,[])
  assert.deepEqual(calls,[auth+'/api/accounts/oauth/token',auth+'/.well-known/jwks.json',resource+'/models',
    auth+'/api/accounts/oauth/token',resource+'/responses',auth+'/api/accounts/oauth/revoke'])
  assert.equal(mock.revoked,true)
  assert.deepEqual(checks,[])
})

test('ChatGPT setup distinguishes an HTML block, a policy denial and an empty model list without exposing upstream data',async()=>{
  for(const [step,reply,expected] of [
    ['/oauth/token',new Response('private text',{status:403,headers:{'Content-Type':'text/html; charset=utf-8'}}),'blocked'],
    ['/jwks.json',new Response('private text',{status:403,headers:{'Content-Type':'text/html'}}),'blocked'],
    ['/models',Response.json({error:{code:'subscription_sharing_user_not_eligible',message:'private text'}},{status:403}),'policy'],
    ['/models',Response.json({models:[{slug:'private text',visibility:'hide'}]}),'catalog'],
    ['/models',Response.json({models:[{slug:ASTRA_MODEL,visibility:'hide'},{slug:'gpt-6.3-astra-mini',visibility:'list'}]}),'catalog'],
    ['/models',Response.json({models:[{slug:'gpt-6.2-astra',visibility:'list'},{slug:'gpt-6.3-astra-preview',visibility:'list'}]}),'catalog'],
  ] as const){
    const {storage,open,http}=await provider()
    const ai=await createAssistant(storage,open,(url,init)=>url.endsWith(step)?Promise.resolve(reply):http(url,init))
    const state=await ai.connect(plan)
    assert.equal(state.error,expected,step)
    assert.equal((await storage.read())?.active,undefined)
    assert.ok(!JSON.stringify(state).includes('private text'))
  }
})

test('ChatGPT consent, validated loopback, PKCE, independent model catalog, token rotation and sign out',async()=>{
  const {ai,create,storage,mock,sessions,calls,checks}=await provider()
  mock.expired=true
  const status=await ai.connect(plan)
  assert.ok(mock.wrongState)
  assert.equal(status.model,'gpt-6.3-astra')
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
const api:APIInput={provider:'openai',key}
const catalog=()=>Response.json({data:[{id:'gpt-4.1-mini'},{id:ASTRA_MODEL},{id:'gpt-6.3-astra-mini'},{id:key}]})

test('A previous ChatGPT selection migrates via the visible Astra catalog and keeps the grant, cutoff and refresh',async()=>{
  const {ai,storage,mock,calls,create,checks}=await provider()
  mock.expired=true
  await ai.connect({...plan,includeExisting:false})
  const old=(await storage.read())!
  const since=old.since!
  await storage.write({...old,active:{...old.active!,model:'available-mini'}})
  const next=await create()
  assert.equal(next.status().model,'gpt-6.3-astra')
  calls.length=0
  assert.deepEqual(await next.prepare({...mail,arrived:since-1}),{error:'disabled'})
  assert.equal(calls.length,0)
  assert.deepEqual(await next.prepare({...mail,arrived:since}),{card})
  assert.deepEqual(calls,[auth+'/api/accounts/oauth/token',resource+'/models',resource+'/responses'])
  const saved=await storage.read()
  assert.equal(saved?.active?.model,ASTRA_MODEL)
  assert.equal(saved?.since,since)
  assert.equal(mock.refreshCount,1)
  assert.equal(saved?.active?.provider==='chatgpt'&&saved.active.grant.refresh,'refresh-two')
  assert.deepEqual(checks,[])
})

test('A missing Astra grant stops an old subscription before any inference and never falls back',async()=>{
  const {ai,storage}=await provider()
  await ai.connect(plan)
  const old=(await storage.read())!
  await storage.write({...old,active:{...old.active!,model:'old'}})
  const calls:string[]=[]
  const next=await createAssistant(storage,async()=>assert.fail(),async(url)=>{
    calls.push(url)
    return Response.json({models:[{slug:'fast-mini',visibility:'list'}]})
  })
  assert.deepEqual(await next.prepare(mail),{error:'unavailable'})
  assert.equal(next.status().error,'unavailable')
  assert.deepEqual(await next.prepare(mail),{error:'unavailable'})
  assert.deepEqual(calls,[resource+'/models'])
})

test('A response identifying a different model is discarded and pauses work',async()=>{
  const {ai,replies,checks}=await provider()
  await ai.connect(plan)
  replies.push(events({...completed,response:{...completed.response,model:ASTRA_MODEL+'-2026-12-01'}}),
    events({...completed,response:{...completed.response,model:ASTRA_MODEL+'-mini'}}))
  assert.deepEqual(await ai.prepare(mail),{card})
  assert.deepEqual(await ai.prepare(mail),{error:'unavailable'})
  assert.equal(ai.status().error,'unavailable')
  assert.deepEqual(checks,[])
})

test('Third-party and loopback providers cannot check a key, connect or receive mail, even with the Astra name',async()=>{
  const calls:string[]=[]
  const storage=memory()
  const ai=await createAssistant(storage,async()=>assert.fail(),async url=>{calls.push(url);return catalog()})
  assert.equal(endpoint(api),resource)
  for(const provider of ['compatible','claude','openai'] as const){
    for(const base of ['https://api.example.com/v1','http://127.0.0.1:5397/v1','https://a:b@api.example.com','file:///tmp']){
      assert.equal(endpoint({provider,base,key}),undefined)
      assert.deepEqual(await ai.checkKey({provider,base,key}),{error:'endpoint'})
    }
    if(provider!=='openai'){
      assert.equal(endpoint({provider,key}),undefined)
      assert.equal((await ai.connect({provider,id:'fake',model:ASTRA_MODEL,includeExisting:true})).error,'connection')
    }
  }
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.deepEqual(calls,[])
  assert.equal(await storage.read(),undefined)
})

test('OpenAI key setup checks the exact Astra model before consent and protects historical mail',async()=>{
  const storage=memory()
  const calls:{url:string,init:RequestInit}[]=[]
  const ai=await createAssistant(storage,async()=>assert.fail(),async(url,init)=>{
    calls.push({url,init})
    return url===resource+'/models'?catalog():events(completed)
  })
  const view=await ai.checkKey(api)
  assert.ok('id' in view)
  assert.deepEqual(view.models,['gpt-6.3-astra'])
  assert.equal(JSON.stringify(view).includes(key),false)
  assert.equal(await storage.read(),undefined)
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.equal(calls.length,1)
  assert.equal(calls[0].init.body,undefined)
  const status=await ai.connect({provider:'openai',id:view.id,model:ASTRA_MODEL,includeExisting:false})
  assert.equal(status.provider,'openai')
  assert.equal(JSON.stringify(status).includes(key),false)
  assert.equal(status.base,resource)
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.deepEqual(await ai.prepare({...mail,arrived:Date.now()}),{card})
  assert.equal(calls.length,2)
  assert.equal(calls[1].url,resource+'/responses')
  assert.equal(new Headers(calls[1].init.headers).get('Authorization'),'Bearer '+key)
  for(const call of calls)assert.equal(call.init.redirect,'error')
  assert.equal(JSON.parse(String(calls[1].init.body)).model,'gpt-6.3-astra')
  await ai.disconnect()
  assert.equal((await storage.read())?.active,undefined)
})

test('Unverified, expired and modified key selections never activate a connection',async()=>{
  const storage=memory()
  const http:Transport=async(_url,init)=>new Headers(init.headers).get('Authorization')==='Bearer '+key?
    catalog():Response.json({error:{message:'Bad key'}},{status:401})
  const ai=await createAssistant(storage,async()=>{},http)
  assert.deepEqual(await ai.checkKey({...api,key:'unrecognized'}),{error:'key'})
  assert.deepEqual(await ai.checkKey({...api,base:'http://invalid.example.com'}),{error:'endpoint'})
  for(const invalid of ['id','expired','model']){
    const view=await ai.checkKey(api)
    assert.ok('id' in view)
    if(invalid==='expired')ai.clearKey()
    const state=await ai.connect({provider:'openai',id:invalid==='id'?'wrong':view.id,
      model:invalid==='model'?'gpt-4.1-mini':ASTRA_MODEL,includeExisting:true})
    assert.equal(state.error,'expired')
    assert.equal(await storage.read(),undefined)
  }
  const other=await createAssistant(storage,async()=>{},async()=>Response.json({data:[{id:'gpt-6.3-astra-mini'},{id:'gpt-6.2-astra'}]}))
  assert.deepEqual(await other.checkKey(api),{error:'models'})
})

test('No plaintext fallback if the protected vault cannot be opened',async()=>{
  let accessed=false
  const ai=await createAssistant({read:async()=>{throw Error('unavailable')},write:async()=>{accessed=true}},
    async()=>{accessed=true},async()=>{accessed=true;return new Response()})
  assert.equal((await ai.connect(plan)).error,'storage')
  await ai.checkKey(api)
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.equal(accessed,false)
})

test('Legacy local or third-party connections stay paused across resume and restart, with no provider or key reuse',async()=>{
  for(const provider of ['compatible','claude','openai'] as const){
    const storage=memory()
    const active={provider,base:'https://old.example/v1',key,model:ASTRA_MODEL}
    await storage.write({host:'urn:uuid:sample',active})
    const calls:string[]=[]
    const create=()=>createAssistant(storage,async()=>assert.fail(),async url=>{calls.push(url);return catalog()})
    const ai=await create()
    assert.equal(ai.status().error,'legacy')
    assert.equal((await ai.resume()).error,'legacy')
    assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
    assert.deepEqual(await ai.prepare({...mail,goal:'make a table'}),{error:'disabled'})
    assert.equal((await create()).status().error,'legacy')
    assert.deepEqual(await ai.checkKey({...api,replace:true,reuse:true}),{error:'key'})
    assert.deepEqual(calls,[])
    assert.deepEqual((await storage.read())?.active,active)
    assert.deepEqual(await ai.disconnect(),{returning:undefined})
    assert.equal((await storage.read())?.active,undefined)
  }
})

test('A metered OpenAI key using another model requires an explicit switch and preserves its history boundary',async()=>{
  const storage=memory()
  await storage.write({host:'urn:uuid:sample',since:100,active:{provider:'openai',base:resource,key,model:'old-mini'}})
  const calls:string[]=[]
  const requests:RequestInit[]=[]
  const ai=await createAssistant(storage,async()=>{},async(url,init)=>{
    calls.push(url)
    requests.push(init)
    if(new Headers(init.headers).get('Authorization')==='Bearer bad-key')return Response.json({},{status:401})
    return url.endsWith('/models')?catalog():events(completed)
  })
  assert.equal(ai.status().error,'legacy')
  assert.deepEqual(await ai.prepare({...mail,arrived:101}),{error:'disabled'})
  assert.equal(calls.length,0)
  const existing=await ai.checkKey({...api,replace:true,reuse:true,key:'',base:'https://override.example.com/'})
  assert.ok('id' in existing)
  assert.equal(existing.base,resource)
  assert.equal(calls.at(-1),resource+'/models')
  const updated=await ai.connect({provider:'openai',id:existing.id,model:ASTRA_MODEL,replace:true,includeExisting:true})
  assert.equal(updated.model,ASTRA_MODEL)
  assert.equal(updated.since,100)
  const rejected=await ai.checkKey({...api,key:'bad-key',replace:true})
  assert.deepEqual(rejected,{error:'key'})
  assert.equal(ai.status().model,ASTRA_MODEL)
  const changed=await ai.checkKey({...api,key:'another-test-key',replace:true})
  assert.ok('id' in changed)
  const result=await ai.connect({provider:'openai',model:ASTRA_MODEL,id:changed.id,replace:true,includeExisting:true})
  assert.equal(result.provider,'openai')
  assert.deepEqual(await ai.prepare(mail),{card})
  assert.equal(calls.at(-1),resource+'/responses')
  assert.equal(new Headers(requests.at(-1)?.headers).get('Authorization'),'Bearer another-test-key')
  assert.equal(JSON.stringify(await storage.read()).includes(key),false)
})

test('Canceling a pending sign-in shuts the loopback server and preserves the previous API connection',async()=>{
  const ready=Promise.withResolvers<string>()
  const ai=await createAssistant(memory(),async(url)=>{ready.resolve(url)},async()=>catalog())
  const view=await ai.checkKey(api)
  assert.ok('id' in view)
  await ai.connect({provider:'openai',id:view.id,model:ASTRA_MODEL,includeExisting:true})
  const waiting=ai.connect({...plan,replace:true})
  const redirect=new URL(await ready.promise).searchParams.get('redirect_uri')!
  ai.cancel()
  await waiting
  assert.equal(ai.status().provider,'openai')
  await assert.rejects(fetch(redirect))
})
