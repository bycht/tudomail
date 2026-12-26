import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {bodyDictionary,bodyPhrases} from '../src/bodyTranslation.ts'
import type {Letter} from '../src/model.ts'
import {useAI,useData} from '../src/store.ts'
import {translateHistoryLetter,translateOne} from '../src/translation.ts'
import type {TranslationRequest,TranslationResult} from '../src/translationApi.ts'
import {readingPlan,type SavedTranslation} from '../src/translationCore.ts'

const target='zh-CN'
const href='https://mail.example.org/view?t=abc123'
const text='Order 42\r\nView receipt '+href
const translated='订单 42\r\n查看收据 '+href
const saved:SavedTranslation={target,source:'en',pairs:[[text,translated],['Notice','通知']]}
const letter:Letter={id:'one',address:'mailer@example.org',from:'Store',subject:'Notice',text,
  time:1,folder:'inbox',kind:'read',bodyHtml:new Blob(['{"tree":"[]"}'])}

test('Old text translations match exact lines and linked labels without guessing across cells',()=>{
  const words=bodyDictionary({...saved,pairs:[...saved.pairs,
    ['First\nSecond','合并的一行'],['Exit\nBack','退出\n返回'],['Exit\nEnter','出口\n入口']]})
  assert.equal(words.get('Order 42'),'订单 42')
  assert.equal(words.get('View receipt'),'查看收据')
  assert.equal(words.get('View receipt '+href),'查看收据 '+href)
  for(const key of ['Order','View','First','Second','Exit'])assert.equal(words.has(key),false)
  assert.equal(words.get('Back'),'返回')
  const updated=bodyDictionary({...saved,pairs:[...saved.pairs,['View receipt','查看订单收据']]})
  assert.equal(updated.get('View receipt'),'查看订单收据')
})

test('A cached label survives spaces added on both sides of a link at a line boundary',()=>{
  const source='查看您的帳戶 '+href+' \n幫助中心 '+href+' \n結束'
  const result='查看您的账户  '+href+'\n帮助中心 '+href+'x \n结束'
  const words=bodyDictionary({target,pairs:[[source,result]]})
  assert.equal(words.get('查看您的帳戶'),'查看您的账户')
  assert.equal(words.has('幫助中心'),false)
  assert.equal(words.get('結束'),'结束')
})

test('An altered number or destination invalidates a cached cell even for a direct match',()=>{
  const words=bodyDictionary({target,pairs:[
    ['Amount 42','金额 43'],['Open '+href,'打开 '+href+'x'],[href,'删除链接'],
    ['Card 25\nContact support@example.org\nSafe','卡 30\n联系 hello@example.org\n安全']]})
  for(const key of ['Amount 42','Open '+href,'Open',href,'Card 25','Contact support@example.org']){
    assert.equal(words.has(key),false,key)
  }
  assert.equal(words.get('Safe'),'安全')
})

test('Screen fragments are checked together before filtering or deduplicating text nodes',()=>{
  assert.deepEqual(bodyPhrases([' New ',href,'49.00','mail@example.org','New','Order 42']),['New','Order 42'])
  for(const split of [['API','key:','private'],['pass','word: value'],['Your sign-in','code is','123456']]){
    assert.deepEqual(bodyPhrases(['New',...split]),[])
  }
})

test('Only uncovered phrases enter the translation plan and authored wording takes precedence',()=>{
  const cached={...letter,translation:saved}
  const fields=['Order 42','View receipt','Delivery date','Delivery date']
  const plan=readingPlan(cached,target,fields)
  assert.deepEqual(plan.missing,['Delivery date'])
  assert.equal(plan.source,'en')
  assert.equal(plan.letter.bodyHtml,letter.bodyHtml)
  assert.equal(plan.letter.text,translated)
  assert.equal(cached.text,text)
  assert.deepEqual(readingPlan(cached,'ja',fields).missing,[text,letter.subject,'Order 42','View receipt','Delivery date'])
  const mine=readingPlan({...cached,folder:'sent',authored:{language:target,text:'原稿'}},target,fields)
  assert.equal(mine.letter.text,'原稿')
  assert.deepEqual(mine.missing,[])
})

function mock(t:TestContext,letters:Letter[],translate:(input:TranslationRequest)=>Promise<TranslationResult>,auto=false){
  const old=useData.getState(),ai=useAI.getState()
  Object.defineProperty(globalThis,'window',{configurable:true,value:{setTimeout,clearTimeout,breeze:{ai:{translate}}}})
  useAI.setState({account:{provider:'chatgpt'}})
  useData.setState({box:'local',translation:{enabled:auto,cloud:auto,reading:target,reply:'auto'},local:{letters,drafts:[]}})
  t.after(()=>{
    useData.setState(old,true)
    useAI.setState(ai,true)
    Reflect.deleteProperty(globalThis,'window')
  })
}

test('Single-message consent includes visible phrases without enabling any other translation',async t=>{
  const calls:TranslationRequest[]=[]
  const other={...letter,id:'two'}
  mock(t,[letter,other],async input=>{
    calls.push(input)
    return {source:'en',texts:[translated,'通知','查看收据']}
  })
  const {signal}=new AbortController()
  await translateOne(letter,signal,['View receipt','View receipt'])
  await assert.rejects(translateHistoryLetter(other,target,signal),/disabled/)
  assert.deepEqual(calls,[{purpose:'read',target,texts:[text,letter.subject,'View receipt']}])
  const {local,translation}=useData.getState()
  assert.equal(translation.cloud,false)
  assert.equal(local.letters[1].translation,undefined)
  assert.equal(local.letters[0].translation?.source,'en')
  assert.equal(bodyDictionary(local.letters[0].translation).get('View receipt'),'查看收据')
})

test('Incremental reading fields keep existing rich phrases and the original source language',async t=>{
  const translation:SavedTranslation={...saved,pairs:[...saved.pairs,['Delivery date','配送日期']]}
  const cached={...letter,translation,summary:'Shipped'}
  const calls:TranslationRequest[]=[]
  mock(t,[cached],async input=>{
    calls.push(input)
    return {source:'und',texts:['已发货']}
  },true)
  await translateHistoryLetter(cached,target,new AbortController().signal)
  assert.deepEqual(calls,[{purpose:'read',target,texts:['Shipped']}])
  const updated=useData.getState().local.letters[0]
  const plan=readingPlan(updated,target,['Delivery date','View receipt'])
  assert.equal(plan.source,'en')
  assert.equal(plan.letter.summary,'已发货')
  assert.deepEqual(plan.missing,[])
})

test('A late phrase translation cannot overwrite the replacement layout of the same message',async t=>{
  const started=Promise.withResolvers<void>()
  const pending=Promise.withResolvers<TranslationResult>()
  mock(t,[letter],async()=>{started.resolve();return pending.promise})
  const task=translateOne(letter,new AbortController().signal,['Pay'])
  await started.promise
  const replacement={...letter,bodyHtml:new Blob(['{"tree":"[]","version":2}']),star:true}
  useData.setState({local:{letters:[replacement],drafts:[]}})
  pending.resolve({source:'en',texts:[translated,'通知','支付']})
  await assert.rejects(task,/cancelled/)
  assert.equal(useData.getState().local.letters[0],replacement)
})
