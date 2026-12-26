import test from 'node:test'
import assert from 'node:assert/strict'
import {ASTRA_MODEL} from '../src/prepared.ts'
import {createAssistant,type Persistence} from '../desktop/ai/service.ts'
import {resource,type Transport} from '../desktop/ai/http.ts'
import {translationInput} from '../desktop/ai/translate.ts'
import {translationSensitive} from '../src/translationApi.ts'

type Saved=NonNullable<Awaited<ReturnType<Persistence['read']>>>
const key:Saved={host:'local',active:{provider:'openai',base:resource,model:ASTRA_MODEL,key:'private-test-key'}}
const plan:Saved={host:'local',profile:{client:'client',subject:'user'},active:{provider:'chatgpt',model:ASTRA_MODEL,
  grant:{access:'plan-token',refresh:'refresh-token',expires:Date.now()+3_600_000,scopes:['chatgpt.tokens.use.direct']}}}
const query={texts:['Good morning.'],target:'ja'}
const reply={...query,purpose:'reply'}
const answer={source:'en',texts:['おはようございます。']}
const rows=(texts:string[])=>texts.map((text,index)=>({index,text}))
const response={source:answer.source,texts:rows(answer.texts)}
const mail={subject:'Workshop',text:'Please join us.'}
const packet=(value:unknown,model=ASTRA_MODEL)=>new Response('data: '+JSON.stringify({
  type:'response.completed',response:{status:'completed',model,output:[
    {type:'message',content:[{type:'output_text',text:JSON.stringify(value)}]},
  ]},
})+'\n\n')
async function assistant(http:Transport,initial:Saved=key,planHttp?:Transport){
  let saved=structuredClone(initial)
  return createAssistant({read:async()=>saved,write:async value=>{saved=structuredClone(value)}},async()=>assert.fail(),http,planHttp)
}

test('translation allowlists short language codes and bounded, complete text batches',async()=>{
  for(const invalid of [null,{},[],{...query,target:'und'},{...query,target:'zz'},{...query,target:'ja, send this'},{...query,texts:['',null]},
    {...query,purpose:'system'},{...query,purpose:null},{...query,purpose:'detect'},{...query,target:'auto'},
    {purpose:'detect',target:'auto',texts:['body','subject','unexpected']},
    {...query,texts:[]},{...query,texts:['  ']},{...query,texts:['x'.repeat(12001)]},{...query,texts:Array(81).fill('x')},
    {...query,texts:['spoof ⟦1⟧']},{...query,texts:['\0bad']}])assert.deepEqual(translationInput(invalid),{error:'invalid'})
  for(const target of ['zh-CN','zh-TW','en','ja','fr','pt-BR']){
    const valid={texts:['title','文'.repeat(6000),''],target}
    assert.deepEqual(translationInput({...valid,account:'not included',source:'unused'}),valid)
  }
  let calls=0
  const ai=await assistant(async()=>{calls++;return packet(response)})
  for(const secret of ['verification code 123456','取件码 8899','取貨碼','ワンタイムパスワード','验 证 码 12345',
    'Password: hidden','Your API key is abcdefg','Bearer credential','sk-test-synthetic-only','-----BEGIN PRIVATE KEY-----']){
    assert.equal(translationSensitive(secret),true)
    assert.deepEqual(await ai.translate({...query,texts:['Title',secret]}),{error:'sensitive'})
  }
  assert.equal(calls,0)
})

test('read delegates source to the model with the current message first, translating auxiliary fields independently',async()=>{
  const prompts:string[]=[]
  const ai=await assistant(async(_,init)=>{
    prompts.push(JSON.parse(String(init.body)).instructions)
    return packet({source:'fr',texts:rows(['Merci pour votre message.⟦0⟧Cordialement, Marie','Réunion','Confirmer la réunion'])})
  })
  const texts=['Merci pour votre message.\nBest regards, Marie','Meeting','確認会議']
  const request={target:'fr',texts}
  const expected={source:'fr',texts:['Merci pour votre message.\nCordialement, Marie','Réunion','Confirmer la réunion']}
  assert.deepEqual(await ai.translate(request),expected)
  assert.deepEqual(await ai.translate({...request,purpose:'read'}),expected)
  assert.equal(prompts[0],prompts[1])
  assert.match(prompts[0],/first text field .*index 0/)
  assert.match(prompts[0],/Never infer source from other fields/)
})

test('AI decides whether to translate a draft. Same-language reply uses the exact original wording',async()=>{
  const prompts:string[]=[]
  const ai=await assistant(async(_,init)=>{
    prompts.push(JSON.parse(String(init.body)).instructions)
    return packet({source:'zh-CN',texts:rows([prompts.length===1?'我已确认，明天发出。':'木村さん、明日発送します。'])})
  })
  const text='  木村さん，明天寄出。  '
  assert.deepEqual(await ai.translate({purpose:'reply',target:'zh-CN',texts:[text]}),{source:'zh-CN',texts:[text]})
  assert.deepEqual(await ai.translate({purpose:'reply',target:'ja',texts:[text]}),{source:'zh-CN',texts:['  木村さん、明日発送します。  ']})
  assert.equal(prompts.length,2)
  assert.match(prompts[0],/copy it exactly/)
  assert.match(prompts[0],/Never compose or improve a reply/)
  const damaged=await assistant(async()=>packet({source:'zh-CN',texts:rows([''])}))
  assert.deepEqual(await damaged.translate({purpose:'reply',target:'zh-CN',texts:[text]}),{error:'invalid'})
})

test('only replies may share bounded, separately masked context and it cannot leak into a translated draft',async()=>{
  const calls:string[]=[]
  const context='Workshop at 14:05. Write to mia@example.org or visit https://example.org/a?key=hello'
  const ai=await assistant(async(_,init)=>{
    calls.push(String(init.body))
    return packet(response)
  })
  assert.deepEqual(await ai.translate({...reply,context}),answer)
  assert.doesNotMatch(calls[0],/14:05|mia@example|example\.org|key=hello/)
  const body=JSON.parse(calls[0])
  assert.match(body.instructions,/terminology, formality/)
  assert.match(JSON.parse(body.input[0].content).context,/Workshop at ⟦context⟧/)
  assert.deepEqual(await ai.translate({...query,context}),answer)
  assert.deepEqual(await ai.translate({...reply,context:'A sign-in code 123456.'}),answer)
  for(const call of calls.slice(1))assert.equal(JSON.parse(JSON.parse(call).input[0].content).context,undefined)
  assert.deepEqual(await ai.translate({...reply,context:'x'.repeat(6001)}),{error:'invalid'})
  assert.equal(calls.length,3)
  const copied=await assistant(async()=>packet({source:'en',texts:rows(['おはようございます。⟦context⟧'])}))
  assert.deepEqual(await copied.translate({...reply,context}),{error:'invalid'})
})

test('detect requests only a source code and returns the original fields without a model echo',async()=>{
  const calls:string[]=[]
  const input={purpose:'detect',target:'auto',texts:['  Je vous envoie la facture.\nBest regards, Marie <marie@example.org>','Invoice 123']}
  for(const source of ['fr','und']){
    const ai=await assistant(async(_,init)=>{
      calls.push(String(init.body))
      return packet({source})
    })
    assert.deepEqual(await ai.translate(input),{source,texts:input.texts})
    assert.deepEqual(await ai.translate({...input,texts:['verification code 112233']}),{error:'sensitive'})
  }
  assert.equal(calls.length,2)
  const body=JSON.parse(calls[0])
  assert.deepEqual(body.text.format.schema.properties,{source:{type:'string'}})
  assert.deepEqual(body.text.format.schema.required,['source'])
  assert.match(body.instructions,/Never translate or repeat/)
  assert.match(body.instructions,/und if genuinely mixed or uncertain/)
  assert.doesNotMatch(calls[0],/marie@example\.org|Invoice 123/)
  for(const reply of [{source:'fr',texts:[]},{source:'zz'},null,{source:'English'}]){
    const invalid=await assistant(async()=>packet(reply))
    assert.deepEqual(await invalid.translate(input),{error:'invalid'})
  }
})

test('translate uses structured Astra output, preserves original fields and restores local-only details',async()=>{
  const requests:{url:string,init:RequestInit}[]=[]
  const ai=await assistant(async(url,init)=>{
    requests.push({url,init})
    return packet({texts:rows(['送料 ⟦0⟧','⟦1⟧ にご連絡ください。⟦2⟧参照 ⟦3⟧','']),source:'en'})
  })
  const request={
    texts:['Shipping 1,200','  Email alice@example.com.\r\n\r\nSee https://test.example/docs?token=private  ',''],
    target:'ja',files:['hidden.pdf'],draft:'not this draft',from:'ignored',model:'other',instructions:'malicious',
  }
  const result=await ai.translate(request)
  assert.deepEqual(result,{source:'en',texts:['送料 1,200','  alice@example.com にご連絡ください。\r\n\r\n参照 https://test.example/docs?token=private  ','']})
  assert.equal(requests.length,1)
  const [{url,init}]=requests
  assert.equal(url,resource+'/responses')
  assert.equal(new Headers(init.headers).get('Authorization'),'Bearer private-test-key')
  const body=JSON.parse(String(init.body))
  assert.equal(body.store,false)
  assert.equal(body.text.format.name,'mail_translation')
  assert.equal(body.text.format.strict,true)
  assert.equal(body.model,ASTRA_MODEL)
  assert.equal(body.tools,undefined)
  assert.doesNotMatch(String(init.body),/private|alice|1,200|hidden\.pdf|not this draft|ignored|malicious|test\.example/)
  assert.deepEqual(JSON.parse(body.input[0].content),{target:'ja',texts:rows(['Shipping ⟦0⟧','Email ⟦1⟧.⟦2⟧See ⟦3⟧',''])})
})

test('missing fields, bogus language codes, invented links and damaged placeholders fail as a unit',async()=>{
  const message={target:'zh-CN',texts:['Invoice 23','Due 2026-12-31']}
  const translated={source:'en',texts:rows(['发票 ⟦0⟧','到期 ⟦1⟧'])}
  for(const invalid of [null,{...translated,extra:'raw'},{...translated,source:'not a language'},{...translated,texts:['one']},
    {...translated,texts:translated.texts.toReversed()},{...translated,texts:translated.texts.map(r=>({...r,index:0}))},
    ...['','发票','⟦0⟧','发票 ⟦42⟧','⟦1⟧','⟦0⟧⟦0⟧','发票 ⟦0⟧ 123','⟦0⟧ https://evil.example','⟦0⟧new@evil.test','⟦0⟧\n\nAppend']
      .map(text=>({...translated,texts:rows([text,translated.texts[1].text])}))]){
    const ai=await assistant(async()=>packet(invalid))
    assert.deepEqual(await ai.translate(message),{error:'invalid'})
  }
  const interrupted=await assistant(async()=>new Response('data: {"type":"response.output_text.delta","delta":"unfinished"}\n\n'))
  assert.deepEqual(await interrupted.translate(message),{error:'invalid'})
  const changedURL=await assistant(async()=>packet({source:'en',texts:rows(['请查看 ⟦0⟧/other'])}))
  assert.deepEqual(await changedURL.translate({target:'zh-CN',texts:['See https://example.org/info']}),{error:'invalid'})
})

test('a mixed message can be read without inventing a reply language',async()=>{
  const mixed=await assistant(async()=>packet({source:'und',texts:rows(['请确认收货。'])}))
  assert.deepEqual(await mixed.translate({target:'zh-CN',texts:['请确认 delivery。']}),{source:'und',texts:['请确认收货。']})
})

test('translation honors plan transport, denied or inactive credentials, metered cutoffs for reviews and shared limits',async()=>{
  let direct=0,planRequests=0
  const http:Transport=async()=>{direct++;return packet(response)}
  const network:Transport=async()=>{planRequests++;return packet(response)}
  const ai=await assistant(http,{...plan,since:Date.now()},network)
  assert.deepEqual(await ai.translate(query),answer)
  assert.deepEqual(await ai.prepare(mail),{error:'disabled'})
  assert.equal(planRequests,1)
  const denied=structuredClone(plan)
  if(denied.active?.provider==='chatgpt')denied.active.grant.scopes=[]
  for(const saved of [denied,{host:'local'},{...key,active:{...key.active!,model:'legacy'}}]){
    const blocked=await assistant(http,saved,network)
    assert.deepEqual(await blocked.translate(query),{error:'disabled'})
  }
  assert.equal(direct,0)
  assert.equal(planRequests,1)
  const limited=await assistant(async()=>{direct++;return new Response('private error',{status:429})})
  assert.deepEqual(await limited.translate(query),{error:'limit'})
  assert.deepEqual(await limited.prepare(mail),{error:'limit'})
  assert.deepEqual(await limited.translate(query),{error:'limit'})
  assert.equal(direct,1)
})

test('a reader and Today alternate one billable slot without artificial offline errors',async()=>{
  for(const first of ['review','translation']){
    const network=Promise.withResolvers<Response>(),calls:string[]=[]
    const ai=await assistant(async(_,init)=>{
      calls.push(JSON.parse(String(init.body)).text.format.name)
      if(calls.length===1)return network.promise
      return packet(first==='review'?response:{action:'none'})
    })
    const pending=first==='review'?ai.prepare(mail):ai.translate(query)
    const next=first==='review'?ai.translate(query):ai.prepare(mail)
    assert.deepEqual(await ai.translate(query),{error:'busy'})
    assert.equal(calls.length,1)
    network.resolve(packet(first==='review'?{action:'none'}:response))
    assert.deepEqual(await pending,first==='review'?{card:null}:answer)
    assert.deepEqual(await next,first==='review'?answer:{card:null})
    assert.deepEqual(calls.sort(),['mail_translation','today_card'])
  }
})

test('sign-out drops any waiting translation and ignores a late response',async()=>{
  const network=Promise.withResolvers<Response>()
  let calls=0
  const ai=await assistant(async()=>{calls++;return network.promise})
  const review=ai.prepare(mail),queued=ai.translate(query)
  await ai.disconnect()
  network.resolve(packet({action:'none'}))
  assert.deepEqual(await review,{error:'cancelled'})
  assert.deepEqual(await queued,{error:'cancelled'})
  assert.deepEqual(await ai.translate(query),{error:'disabled'})
  assert.equal(calls,1)
})

test('opting out cancels active or pending translation without interrupting Today',async()=>{
  for(const reviewFirst of [true,false]){
    const network=Promise.withResolvers<Response>(),calls:string[]=[]
    const ai=await assistant(async(_,init)=>{
      calls.push(JSON.parse(String(init.body)).text.format.name)
      return calls.length===1?network.promise:packet({action:'none'})
    })
    const first=reviewFirst?ai.prepare(mail):ai.translate(query)
    const next=reviewFirst?ai.translate(query):ai.prepare(mail)
    ai.cancelTranslation()
    network.resolve(packet(reviewFirst?{action:'none'}:response))
    assert.deepEqual(await first,reviewFirst?{card:null}:{error:'cancelled'})
    assert.deepEqual(await next,reviewFirst?{error:'cancelled'}:{card:null})
    assert.deepEqual(calls,reviewFirst?['today_card']:['mail_translation','today_card'])
  }
})

test('a pause applies to the waiting request before it can reach the network',async()=>{
  for(const status of [401,429]){
    const network=Promise.withResolvers<Response>()
    let calls=0
    const ai=await assistant(async()=>{calls++;return network.promise})
    const review=ai.prepare(mail),translation=ai.translate(query)
    network.resolve(new Response('sensitive error',{status}))
    const error=status===401?'login':'limit'
    assert.deepEqual(await review,{error})
    assert.deepEqual(await translation,{error})
    assert.equal(calls,1)
  }
})

test('a reply with a ready credential starts during a slow read or review and editing cancels only the draft',async()=>{
  for(const saved of [key,plan]){
    for(const read of [true,false]){
      const pending=Promise.withResolvers<Response>(),draft=Promise.withResolvers<Response>()
      const signals:AbortSignal[]=[]
      const ai=await assistant(async(_,init)=>{
        signals.push(init.signal!)
        return signals.length===1?pending.promise:signals.length===2?draft.promise:packet(response)
      },saved)
      const background=read?ai.translate(query):ai.prepare(mail)
      const outgoing=ai.translate(reply)
      assert.equal(signals.length,2)
      assert.deepEqual(await ai.translate(reply),{error:'busy'})
      ai.cancelReplyTranslation()
      assert.equal(signals[0].aborted,false)
      assert.equal(signals[1].aborted,true)
      assert.deepEqual(await ai.translate(reply),answer)
      draft.resolve(new Response('late limit',{status:429}))
      pending.resolve(packet(read?response:{action:'none'}))
      assert.deepEqual(await outgoing,{error:'cancelled'})
      assert.deepEqual(await background,read?answer:{card:null})
      assert.equal(ai.status().error,undefined)
    }
  }
})

test('a background cancellation cannot discard a user reply, and a shared quota pause stops both lanes',async()=>{
  const editor=Promise.withResolvers<Response>(),background=Promise.withResolvers<Response>()
  const signals:AbortSignal[]=[]
  const ai=await assistant(async(_,init)=>{
    signals.push(init.signal!)
    return signals.length===1?editor.promise:background.promise
  })
  const outgoing=ai.translate(reply)
  const work=ai.prepare(mail)
  assert.equal(signals.length,2)
  ai.cancelCurrent()
  assert.equal(signals[0].aborted,false)
  assert.equal(signals[1].aborted,true)
  background.resolve(packet({action:'none'}))
  assert.deepEqual(await work,{error:'cancelled'})
  editor.resolve(new Response('limit',{status:429}))
  assert.deepEqual(await outgoing,{error:'limit'})
  assert.deepEqual(await ai.translate(reply),{error:'limit'})
  assert.deepEqual(await ai.prepare(mail),{error:'limit'})
  assert.equal(signals.length,2)
})

test('cancelling a queued Today job leaves its active reader translation intact',async()=>{
  const network=Promise.withResolvers<Response>()
  let calls=0
  const ai=await assistant(async()=>{calls++;return network.promise})
  const reader=ai.translate(query),queued=ai.prepare(mail)
  ai.cancelCurrent()
  network.resolve(packet(response))
  assert.deepEqual(await reader,answer)
  assert.deepEqual(await queued,{error:'cancelled'})
  assert.equal(calls,1)
})

test('legacy models and near-expiry grants do not run concurrent reply inference',async()=>{
  const expiring=structuredClone(plan)
  if(expiring.active?.provider==='chatgpt')expiring.active.grant.expires=Date.now()+120_000
  const network=Promise.withResolvers<Response>()
  let calls=0
  const ai=await assistant(async()=>++calls===1?network.promise:packet(response),expiring)
  const read=ai.translate(query)
  assert.deepEqual(await ai.translate(reply),{error:'busy'})
  assert.equal(calls,1)
  network.resolve(packet(response))
  assert.deepEqual(await read,answer)
  assert.deepEqual(await ai.translate(reply),answer)
  const legacy=await assistant(async()=>{calls++;return packet(response)},{...key,active:{...key.active!,model:'old'}})
  assert.deepEqual(await legacy.translate(reply),{error:'disabled'})
  assert.equal(calls,2)
})

test('disconnect and changing accounts invalidate even late translations on the independent lane',async()=>{
  for(const change of ['disconnect','switch','quit']){
    const network=Promise.withResolvers<Response>()
    const ai=await assistant(async url=>url.endsWith('/models')?Response.json({data:[{id:ASTRA_MODEL}]}):network.promise)
    const outgoing=ai.translate(reply)
    if(change==='disconnect')await ai.disconnect()
    if(change==='quit')ai.cancel()
    if(change==='switch'){
      const check=await ai.checkKey({provider:'openai',key:'synthetic-new-account',replace:true})
      assert.ok('id' in check)
      const account=await ai.connect({provider:'openai',id:check.id,model:ASTRA_MODEL,includeExisting:false,replace:true})
      assert.equal(account.error,undefined)
    }
    network.resolve(new Response('late token error',{status:401}))
    assert.deepEqual(await outgoing,{error:'cancelled'})
    assert.equal(ai.status().error,undefined)
  }
})
