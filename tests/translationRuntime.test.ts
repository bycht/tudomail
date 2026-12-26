import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {startTranslation,translateText} from '../src/translation.ts'
import {useData,useAI} from '../src/store.ts'
import type {TranslationRequest,TranslationResult} from '../src/translationApi.ts'
import type {Letter} from '../src/model.ts'

const message:Letter={id:'letter',address:'support@kito.example',from:'Aoi',kind:'read',folder:'inbox',time:Date.now(),
  subject:'発送予定',text:'木曜日に発送してもよろしいですか？'}
const translation={enabled:true,reading:'zh-CN',reply:'auto',cloud:true}
function mock(translate:(input:TranslationRequest)=>Promise<TranslationResult>){
  const old=useData.getState(),ai=useAI.getState()
  Object.defineProperty(globalThis,'window',{configurable:true,value:{setTimeout,clearTimeout,breeze:{ai:{translate}}}})
  useAI.setState({account:{provider:'chatgpt'}})
  useData.setState({box:'local',translation,local:{letters:[message],drafts:[]}})
  return ()=>{
    useData.setState(old,true);useAI.setState(ai,true)
    Reflect.deleteProperty(globalThis,'window')
  }
}
test('AI handles every real draft, including same-language text. Only safe context reaches the bridge.',async t=>{
  const calls:TranslationRequest[]=[]
  t.after(mock(async input=>{
    calls.push(input)
    return {source:'zh-CN',texts:input.target==='zh-CN'?input.texts:['木曜日にお願いします。']}
  }))
  const original='木村さん，周四寄出就好，谢谢！'
  const result=await translateText(original,'ja',undefined,message)
  assert.deepEqual(result,{text:'木曜日にお願いします。',source:'zh-CN'})
  assert.equal(calls[0].purpose,'reply')
  assert.equal(calls[0].context,message.text)
  for(const text of ['验证码 000117','https://example.org/'+'X'.repeat(8000)]){
    assert.deepEqual(await translateText('好！','zh-CN',undefined,{...message,text}),{source:'zh-CN',text:'好！'})
    assert.equal(calls.at(-1)?.context,undefined)
  }
  await assert.rejects(translateText('Your pickup code is 123456','en'),/sensitive/)
  useData.setState({translation:{...translation,cloud:false}})
  await assert.rejects(translateText('好！','ja'),/disabled/)
  assert.equal(calls.length,3)
})
test('Background preparation covers new mail without opening it. A late result respects edits, and no code or draft is uploaded.',async t=>{
  const calls:TranslationRequest[]=[]
  const first=Promise.withResolvers<TranslationResult>()
  const restore=mock(async input=>{
    calls.push(input)
    if(input.texts[0]===message.text)return first.promise
    return {texts:input.texts,source:'und'}
  })
  const stop=startTranslation()
  t.after(()=>{stop();restore()})
  const until=async (ok:()=>boolean)=>{
    for(let i=0;i<80&&!ok();i++)await delay(40)
    assert(ok())
  }
  await until(()=>calls.length===1)
  const code:Letter={...message,id:'otp',text:'取件码 123456'}
  const later:Letter={...message,id:'mixed',arrived:Date.now(),text:'你好。Can you do it?'}
  const drafts=[{id:'draft',to:'other@example.org',subject:'Private',text:'Never include me',time:Date.now()}]
  useData.setState({local:{letters:[{...message,star:true},later,code],drafts}})
  first.resolve({source:'ja',texts:['周四可以发货吗？','发货时间']})
  await until(()=>!!useData.getState().local.letters[1].translation)
  const local=useData.getState().local
  assert.equal(local.letters[0].star,true)
  assert.equal(local.letters[0].text,message.text)
  assert.equal(local.letters[0].translation?.source,'ja')
  assert.equal(local.letters[1].translation?.source,'und')
  assert.equal(local.letters[2].translation,undefined)
  assert.deepEqual(local.drafts,drafts)
  assert.equal(calls.length,2)
  assert.deepEqual(calls[0],{purpose:'read',texts:[message.text,message.subject],target:'zh-CN'})
  assert(!JSON.stringify(calls).includes('Never include me'))
})
test('Changed language settings invalidate pending reply output',async t=>{
  const result=Promise.withResolvers<TranslationResult>()
  t.after(mock(async()=>result.promise))
  const pending=translateText('好','ja')
  useData.setState({translation:{...translation,enabled:false,cloud:false}})
  result.resolve({source:'zh-CN',texts:['はい']})
  await assert.rejects(pending,/cancelled/)
})
