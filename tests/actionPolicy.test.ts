import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate} from 'node:timers/promises'
import {checkCard,fieldReply,ASTRA_MODEL,type MailExcerpt} from '../src/prepared.ts'
import {analyze} from '../src/parse.ts'
import {canDesign,noticeFor,visibleView} from '../src/actionPolicy.ts'
import {createAssistant} from '../desktop/ai/service.ts'
import {createPreparationQueue} from '../src/prepareQueue.ts'
import type {Inbox} from '../src/model.ts'
import {nativeInbox} from '../src/nativeExamples.ts'

test('The offline walkthrough uses all eight native pieces, retains three quiet messages and starts no program',()=>{
  const {letters,drafts}=nativeInbox()
  assert.equal(letters.length,10)
  assert.deepEqual(drafts,[])
  assert.equal(letters.filter(l=>l.kind==='read').length,3)
  assert.ok(letters.every(l=>!l.live))
  assert.deepEqual(new Set(letters.flatMap(l=>l.plan?.blocks.map(part=>part.type)||[])),
    new Set(['fields','choices','timeline','deadline','checklist','copy','change','comparison']))
  assert.equal(letters.find(l=>l.id==='native-bill')?.plan?.action,'review')
  assert.equal(letters.find(l=>l.id==='native-access')?.plan,undefined)
})

const simple={action:'reply',title:'回复参会信息',summary:'主办方在收集出席信息。'}
const base:MailExcerpt={subject:'工作坊',text:'请在周五前回复参会人数、到场时间和是否需要停车。',lang:'zh-CN'}
const labels=['参会人数','到场时间','是否需要停车']
const code="return '<b>Done</b>'"
const conditional={...base,text:'应用对你账户的访问权限已更新。如果你已批准此次访问，则无需采取任何操作。如果你未批准，请在设置中核对。'}
const request={...base,text:'A GitHub App installed on your account is requesting updated permissions. Visit settings to review.'}
const payment={...base,text:'The payment to Example was unsuccessful. Please update your billing information by Friday.'}
const card=(text:string,props:Record<string,unknown>)=>{
  const result=checkCard({...simple,...props},{...base,text})
  assert.ok('card' in result&&result.card,JSON.stringify(result))
  assert.equal(result.live,undefined)
  return result.card
}

test('Quoted response fields plus a deadline create one editable outline, never an automatic commitment',()=>{
  const c=card(base.text,{replyFields:labels,deadline:'周五前',draft:'我们一定全部到场。',facts:labels,checklist:labels,ui:code})
  assert.deepEqual(c.blocks.map(b=>b.type),['deadline','fields'])
  assert.equal(c.detail,'')
  assert.equal(c.draft,'')
  assert.equal(fieldReply(labels,['2 人','10:00','不用']),'参会人数：2 人\n到场时间：10:00\n是否需要停车：不用')
  assert.equal(fieldReply(['Arrival time','Team'],[' 5 PM ','Studio']),'Arrival time: 5 PM\nTeam: Studio')
  assert.equal(fieldReply(['Name','Email'],['Max','max@example.org']),'Name: Max\nEmail: max@example.org')
  for(const fields of [['2','','yes'],['2','10:00'],['2','10:00',' '],['2','10:00','<img>']])
    assert.equal(fieldReply(labels,fields),undefined)
})
test('Form and deadline controls are checked independently even across languages',()=>{
  const c=card('Please send arrival time and head count by Friday.',{replyFields:[...labels.slice(0,2),false,labels[1]],deadline:'周五前'})
  assert.deepEqual(c.blocks.map(b=>b.type),['deadline','fields'])
  assert.deepEqual(c.blocks[1].items.map(i=>i.value),labels.slice(0,2))
  assert.deepEqual(card(base.text,{replyFields:['姓名','姓名'],deadline:'周五前'}).blocks.map(b=>b.type),['deadline'])
  assert.deepEqual(card(base.text,{action:'review',replyFields:labels}).blocks,[])
  assert.deepEqual(card('Please confirm your presence by Monday.',{deadline:'by Monday'}).blocks.map(b=>b.type),['deadline'])
})
test('Comparisons and schedules support paraphrases, remain non-selectable and never double up as polls',()=>{
  const rows=['方案甲含印刷和运费，交期七天','方案乙仅含印刷，交期三天']
  const text=rows.join('。')+'。请比较交期，反馈意见。'
  const c=card(text,{comparison:rows,facts:rows})
  assert.deepEqual(c.blocks.map(b=>b.type),['comparison'])
  assert.deepEqual(c.blocks[0].items.map(i=>i.value),rows)
  assert.equal(c.detail,'')
  assert.deepEqual(card(text,{comparison:['含运费，7 天','仅印刷，3 天']}).blocks.map(b=>b.type),['comparison'])
  assert.deepEqual(card(text,{comparison:[rows[0],rows[0]]}).blocks,[])
  const times=['周三提交打样','周五确认最终版本']
  const schedule=card(times.join('。'),{action:'complete',timeline:times,comparison:times,checklist:times})
  assert.deepEqual(schedule.blocks.map(b=>b.type),['timeline'])
  assert.deepEqual(card(text,{timeline:['周三提交打样',null]}).blocks,[])
  const choose=card('请在红色或蓝色中选择一个。',{choices:['红色','蓝色'],comparison:['红色','蓝色'],replyFields:['红色','蓝色']})
  assert.deepEqual(choose.blocks.map(b=>b.type),['choices'])
})
test('A conditional notice gets the no-action branch with the important exception kept in the summary',()=>{
  assert.equal(noticeFor(conditional),'conditional-access')
  const result=checkCard({...simple,action:'none',summary:'仅在未经你授权时需要核对。',choices:['确认','移除'],ui:code},conditional)
  assert.ok('card' in result)
  assert.equal(result.card,null)
  assert.match(result.summary||'',/未经你授权/)
  assert.equal(result.live,undefined)
  assert.equal(noticeFor({...conditional,text:'You granted access to an app. If this was you, no action is required.'}),'conditional-access')
  assert.equal(noticeFor({...base,text:'请在周五回复你需要的材料。'}),undefined)
})
test('Automatic decisions stay model-owned for account notices, independently of manual program restrictions',()=>{
  for(const [mail,kind] of [[request,'access'],[payment,'billing'],[{...base,text:'您最近的交易被拒絕，需要更多入金。'},'billing'],
    [{...base,text:'卡片已暫時凍結，請在五天內回覆。'},'billing']] as const){
    assert.equal(noticeFor(mail),kind)
    const result=checkCard({...simple,ui:code,replyFields:labels,draft:'I have updated my payment method.',summary:'I have updated my payment method.',deadline:'by Friday'},mail)
    assert.ok('card' in result&&result.card)
    assert.equal(result.live,undefined)
    assert.equal(result.card.action,'reply')
    assert.equal(result.card.draft,'')
    assert.equal(result.summary,'I have updated my payment method.')
    assert.deepEqual(result.card.blocks.map(b=>b.type),['deadline','fields'])
    assert.equal(result.tools,undefined)
    assert.equal(canDesign(mail),false)
    assert.deepEqual(checkCard({ui:code},{...mail,goal:'Add a button'}),{error:'invalid'})
  }
  assert.equal(card(base.text,{draft:'I have updated my payment method.'}).draft,'I have updated my payment method.')
  assert.equal(card(base.text,{action:'review',reference:'123',checklist:labels,replyFields:labels}).action,'review')
})
test('A declined custom request never reaches the network, even if the renderer sends the request anyway',async()=>{
  const ai=await createAssistant({read:async()=>({host:'urn:uuid:test',active:{provider:'openai',base:'https://api.openai.com/v1',model:ASTRA_MODEL,key:'dummy'}}),write:async()=>assert.fail()},async()=>assert.fail(),async()=>assert.fail())
  for(const mail of [payment,conditional,request])assert.deepEqual(await ai.prepare({...mail,goal:'Make a tool'}),{error:'invalid'})
  assert.deepEqual(await ai.prepare({...base,goal:'移除应用权限'}),{error:'invalid'})
})
test('An explicit local tool is kept after restart, legacy background code is inert, offline examples stay available',()=>{
  const old={...analyze(base),live:{source:code}}
  assert.equal(visibleView(old,false),undefined)
  assert.ok(visibleView(old,true))
  const custom={source:code,goal:'Estimate the number of seats'}
  assert.deepEqual(visibleView({...old,live:custom},false),custom)
  assert.equal(visibleView({...old,text:payment.text,live:custom},false),undefined)
  assert.deepEqual(checkCard({ui:code},{...base,goal:custom.goal}),{card:null,live:custom})
  assert.equal(checkCard({...simple,ui:code},base).hasOwnProperty('live'),false)
})
test('No-action results with stray facts, references or dates do not count as failures or pause the next request',async()=>{
  const data=['We recorded your ticket Q-12.','We recorded your ticket A-33.','We recorded your ticket X-17.','A note about the room change.']
  let box:Inbox={letters:data.map((text,i)=>({...analyze({text,subject:'Record '+i}),arrived:123})),drafts:[]}
  let calls=0
  const q=createPreparationQueue({read:()=>box,write:b=>{box=b},progress:()=>{},cancel:()=>{},pause:()=>assert.fail(),
    prepare:async mail=>{
      calls++
      if(calls===4)return {card:{action:'complete',title:'Review the note',detail:'',draft:'',blocks:[]},live:{source:code}}
      return checkCard({action:'none',title:'',facts:['ticket'],change:['X-17'],reference:'Q-12',summary:'Ticket logged.'},mail)
    }})
  q.start()
  await setImmediate()
  assert.equal(calls,4)
  assert.ok(box.letters.slice(0,3).every(l=>l.reviewed==='none'&&l.summary==='Ticket logged.'))
  assert.equal(box.letters[3].kind,'action')
  assert.equal(box.letters[3].live,undefined)
})
