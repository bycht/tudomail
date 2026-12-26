import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import type {Letter} from '../src/model.ts'
import {useAI,useData} from '../src/store.ts'
import {translateOne} from '../src/translation.ts'
import {countHistory,pauseHistoryTranslation,startHistoryTranslation,useTranslationHistory} from '../src/translationHistory.ts'
import type {TranslationRequest,TranslationResult} from '../src/translationApi.ts'

const prefs={enabled:true,cloud:true,reading:'zh-CN',reply:'auto'}
const archived:Letter={id:'past',subject:'A note',text:'Please review.',time:1,history:true,read:true,folder:'archive',
  from:'Kim',address:'kim@example.org',kind:'read',accountId:'a'}
const sent:Letter={...archived,id:'sent',time:2,folder:'sent',text:'I have reviewed it.',accountId:'b'}
const letters=()=>useData.getState().local.letters
const progress=useTranslationHistory.getState
const remaining=()=>countHistory(letters(),'zh-CN')
const success=(input:TranslationRequest)=>({source:'en',texts:input.texts.map(t=>'译文 '+t)})
function setup(t:TestContext,messages:Letter[],service:(input:TranslationRequest)=>Promise<TranslationResult>){
  const prior=useData.getState(),ai=useAI.getState()
  const calls:TranslationRequest[]=[]
  async function translate(input:TranslationRequest){
    calls.push(input)
    return service(input)
  }
  Object.defineProperty(globalThis,'window',{configurable:true,value:{breeze:{ai:{translate}}}})
  useAI.setState({account:{provider:'chatgpt',since:Date.now()}})
  useData.setState({translation:prefs,box:'local',local:{letters:messages,drafts:[]}})
  t.after(()=>{
    pauseHistoryTranslation()
    useData.setState(prior,true)
    useAI.setState(ai,true)
    Reflect.deleteProperty(globalThis,'window')
  })
  return calls
}

test('Batch covers old synced and imported mail, excludes trash, protected and already translated content',async t=>{
  const cached:Letter={...archived,id:'cached',translation:{target:'zh-CN',source:'en',pairs:[
    [archived.subject,'留言'],[archived.text,'请审阅。']]}}
  const messages:Letter[]=[archived,sent,cached,{...archived,id:'imported',accountId:undefined,text:'A saved message'},
    {...archived,id:'trash',folder:'trash'},{...archived,id:'private',text:'Your verification code is 234012'},
    {...archived,id:'sensitive-card',summary:'Your pickup code is 123456'},{...archived,id:'blank',subject:'',text:''}]
  const calls=setup(t,messages,async input=>success(input))
  assert.equal(remaining(),3)
  assert.equal(countHistory(messages,'raw'),0)
  await startHistoryTranslation()
  assert.deepEqual(progress(),{status:'done',completed:3,total:3,failed:0})
  assert.equal(remaining(),0)
  assert.equal(countHistory(letters(),'fr'),4)
  await startHistoryTranslation()
  assert.deepEqual(calls.map(c=>c.texts[0]),[sent.text,archived.text,'A saved message'])
  assert(calls.every(c=>c.purpose==='read'&&c.target==='zh-CN'))
  assert.equal(letters()[2],cached)
  assert.deepEqual(letters().map(l=>l.text),messages.map(l=>l.text))
})

test('A batch can pause during a request, keep its result and resume only the remaining mail',async t=>{
  const started=Promise.withResolvers<void>(),finish=Promise.withResolvers<void>()
  const calls=setup(t,[sent,archived],async input=>{
    started.resolve()
    await finish.promise
    return success(input)
  })
  const running=startHistoryTranslation()
  await started.promise
  await startHistoryTranslation()
  pauseHistoryTranslation()
  finish.resolve()
  await running
  assert.equal(progress().status,'paused')
  assert.equal(remaining(),1)
  assert.equal(calls.length,1)
  await startHistoryTranslation()
  assert.equal(remaining(),0)
  assert.deepEqual(calls.map(c=>c.texts[0]),[sent.text,archived.text])
})

test('Skipped or changed mail does not get uploaded. Changing languages discards late translations.',async t=>{
  const calls=setup(t,[sent,archived],async input=>{
    useData.setState({local:{letters:[sent,{...archived,folder:'trash'}],drafts:[]}})
    return success(input)
  })
  await startHistoryTranslation()
  assert.equal(calls.length,1)
  assert.equal(progress().completed,1)
  assert.equal(progress().total,1)
  useData.setState({local:{letters:[archived],drafts:[]}})
  const running=startHistoryTranslation()
  useData.setState({translation:{...prefs,reading:'fr'}})
  await running
  assert.equal(progress().status,'idle')
  assert.equal(letters()[0].translation,undefined)
  assert.equal(calls.length,1)
})

test('An invalid translation leaves the original intact and retry sends only the failed letter',async t=>{
  let fail=true
  const calls=setup(t,[sent,archived],async input=>fail&&input.texts[0]===sent.text?{error:'invalid'}:success(input))
  await startHistoryTranslation()
  assert.deepEqual(progress(),{status:'done',completed:1,total:2,failed:1})
  assert.equal(letters()[0],sent)
  fail=false
  await startHistoryTranslation()
  assert.deepEqual(calls.map(c=>c.texts[0]),[sent.text,archived.text,sent.text])
  assert.equal(remaining(),0)
})

test('No bulk requests with automatic reading off. One-off translation rejects protected, stale or cancelled content.',async t=>{
  const sensitive={...archived,id:'code',text:'Your sign-in code is 123456'}
  const calls=setup(t,[archived,sensitive],async input=>success(input))
  for(const translation of [{...prefs,reading:'raw'},{...prefs,cloud:false},{...prefs,enabled:false,cloud:false}]){
    useData.setState({translation})
    await startHistoryTranslation()
  }
  const controller=new AbortController()
  await assert.rejects(translateOne(sensitive,controller.signal))
  await assert.rejects(translateOne({...archived,subject:'Different'},controller.signal))
  controller.abort()
  await assert.rejects(translateOne(archived,controller.signal))
  assert.equal(calls.length,0)
})

test('A disconnect during a batch invalidates a late result and the remaining requests',async t=>{
  const started=Promise.withResolvers<void>(),finish=Promise.withResolvers<void>()
  const calls=setup(t,[sent,archived],async input=>{
    started.resolve()
    await finish.promise
    return success(input)
  })
  const running=startHistoryTranslation()
  await started.promise
  useAI.setState({account:{}})
  finish.resolve()
  await running
  assert.equal(progress().status,'idle')
  assert.equal(remaining(),2)
  assert.equal(calls.length,1)
})
