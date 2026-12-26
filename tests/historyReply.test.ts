import {test,type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {makeDraft,type Letter} from '../src/model.ts'
import {replyDestination,replySource} from '../src/replyTranslation.ts'
import {useAI,useData} from '../src/store.ts'
import {translateOne,translateText} from '../src/translation.ts'
import type {TranslationRequest} from '../src/translationApi.ts'
import {readingPlan} from '../src/translationCore.ts'
import {startHistoryTranslation} from '../src/translationHistory.ts'

const archived:Letter={id:'old',accountId:'work',time:1,arrived:2,history:true,read:true,folder:'archive',
  from:'Alex',address:'alex@example.org',kind:'read',subject:'Shipment',text:'Can you ship tomorrow?'}
const draft={...makeDraft(archived),text:'可以，明天寄出。'}

function mailbox(t:TestContext,enabled:boolean,sources:string[]){
  const data=useData.getState(),ai=useAI.getState()
  const calls:TranslationRequest[]=[]
  async function translate(input:TranslationRequest){
    calls.push(input)
    if(input.purpose==='reply')return {texts:['Yes, I will ship it tomorrow.'],source:'zh-CN'}
    return {texts:['明天可以寄出吗？','寄送'],source:sources.shift()}
  }
  Object.defineProperty(globalThis,'window',{configurable:true,value:{breeze:{ai:{translate}}}})
  t.after(()=>{
    useData.setState(data,true)
    useAI.setState(ai,true)
    Reflect.deleteProperty(globalThis,'window')
  })
  useAI.setState({account:{provider:'chatgpt',since:Date.now()}})
  useData.setState({box:'local',lang:'zh-CN',local:{letters:[archived],drafts:[draft]},
    translation:{enabled,cloud:enabled,reading:enabled?'zh-CN':'raw',reply:'auto'}})
  return calls
}

test('One-off translation of an old archive preserves its English reply context without opting a saved draft into AI',async t=>{
  const calls=mailbox(t,false,['en'])
  await translateOne(archived,new AbortController().signal)
  const {local,translation}=useData.getState()
  const parent=replySource(local.letters[0],local.letters)!
  assert.equal(parent.text,archived.text)
  assert.equal(makeDraft(parent).subject,'Re: Shipment')
  assert.equal(readingPlan(parent,'zh-CN').letter.text,'明天可以寄出吗？')
  assert.deepEqual(translation,{enabled:false,cloud:false,reading:'raw',reply:'auto'})
  await assert.rejects(translateText(draft.text,'en',undefined,parent),/disabled/)
  assert.deepEqual(calls,[{purpose:'read',target:'zh-CN',texts:[archived.text,archived.subject]}])

  useData.setState({translation:{...translation,enabled:true,cloud:true}})
  const {target}=replyDestination(draft,parent,parent.translation?.source,translation.reply)
  assert.equal(target,'en')
  const result=await translateText(draft.text,target,undefined,parent)
  assert.equal(result.text,'Yes, I will ship it tomorrow.')
  assert.deepEqual(calls.slice(1),[{purpose:'reply',target:'en',texts:[draft.text],context:archived.text}])
  assert.equal(useData.getState().local.drafts[0].text,'可以，明天寄出。')
})

test('History with uncertain language requires a choice until a manual retranslation identifies the sender language',async t=>{
  const calls=mailbox(t,true,['und','en'])
  const {signal}=new AbortController()
  const destination=()=>{
    const [parent]=useData.getState().local.letters
    return replyDestination(draft,parent,readingPlan(parent,'zh-CN').source,'auto').target
  }
  await startHistoryTranslation()
  assert.equal(useData.getState().local.letters[0].translation?.source,'und')
  assert.equal(destination(),undefined)
  await translateOne(useData.getState().local.letters[0],signal)
  assert.equal(destination(),'en')
  assert.deepEqual(calls.map(c=>c.purpose),['read','read'])
})
