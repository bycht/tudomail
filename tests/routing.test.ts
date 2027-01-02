import test from 'node:test'
import assert from 'node:assert/strict'
import {setImmediate} from 'node:timers/promises'
import {routeMail,readyReply} from '../src/route.ts'
import {analyze} from '../src/parse.ts'
import type {Inbox,Letter} from '../src/model.ts'
import {tasksOn} from '../src/board.ts'
import {ASTRA_MODEL,eligible,excerpt,checkCard,viewGoal,type MailExcerpt,type Preparation} from '../src/prepared.ts'
import {createPreparationQueue} from '../src/prepareQueue.ts'
import {generate} from '../desktop/ai/generate.ts'
import {createAssistant,type Persistence} from '../desktop/ai/service.ts'

const message=(text:string,subject='通知')=>({...analyze({text,subject,from:'Studio',address:'studio@example.org'}),arrived:100})
const box=(letters:Letter[]):Inbox=>({letters,drafts:[]})
const settle=async()=>{await setImmediate();await setImmediate()}
const source="const n=Number(state.n??1);return '<label>Quantity<input name=n type=number value='+n+'></label><b>'+n*2+'</b>'"
const row=(label:string)=>({label,value:'',note:'',at:'',amount:0,state:'',options:[]})
const automatic={title:'Confirm order size',summary:'Order whole boxes.',card:{kind:'form',due:'',mode:'',part:'',start:'',end:'',place:'',before:'',amount:0,was:0,unit:'',every:'',note:'',ref:'',
  rows:[row('箱数'),row('收货地址')],answers:[],template:'订货信息：{choice}',wire:'',link:0},doubt:{why:'none',say:'',quotes:[]},marks:[],topic:'',topicLine:'',replaces:0,highlight:'',points:[]}
const request=message('每箱有 12 件，至少订 4 箱。请回复需要订几箱。','报价')
const existing:Letter={...request,id:'old',kind:'action',live:{source,state:'{"n":24}'}}
const manual='改成倒推预算，标出差额。'

test('Local suggestions render immediately. Receipts and subscriptions still get an independent Astra decision',()=>{
  const quiet=[
    message('收到，谢谢！','回复：请提交名单'),message('Thanks, got it!','Re: Could you review?'),
    message('收到，谢谢！'),message('收到啦，谢谢！'),message('感谢分享'),message('Appreciate it!'),
    message('Thanks, got it!'),message('All good, thank you.'),message('好的，辛苦了。'),
    message('已收到，谢谢。'),message('你的申请已受理。周五会通知结果。','申请回执'),
    message('We received your application. No action is required.','Acknowledgement'),
    message('Booking confirmed for Friday.'),message('受付が完了しました。返信不要です。'),
  ]
  for(const letter of quiet){
    assert.equal(routeMail(letter),'quiet',letter.text)
    assert.equal(letter.kind,'read')
    assert.equal(eligible(letter,box([letter])),true)
  }
  assert.deepEqual(tasksOn(quiet,Date.now()),[])
  for(const text of ['请确认收到。','收到后请回复。','Please confirm receipt.','Can you confirm receipt of this email?']){
    const l=message(text)
    assert.equal(l.kind,'reply',text)
    assert.match(l.plan!.draft,/已收到|Received/)
    assert.equal(l.plan?.provisional,true)
    assert.equal(eligible(l,box([l])),true)
  }
  for(const text of ['明天上午有空吗？','Are you free tomorrow?','Can you make it?']){
    const l=message(text)
    assert.equal(routeMail(l),'direct',text)
    assert.equal(l.plan,undefined)
  }
  for(const text of ['取件码：XZ-3074。','Your pickup code is XZ-3074.']){
    const l=message(text)
    assert.equal(l.plan?.blocks[0].items[0].value,'XZ-3074')
    assert.equal(l.plan?.action,'complete')
    assert.equal(excerpt(l),undefined)
  }
  const ambiguous=message('取件码 ABC5；另外一件取件码 ABC6。')
  assert.equal(ambiguous.plan,undefined)
  assert.equal(excerpt(ambiguous),undefined)
  assert.equal(message('取件码 ABC5 已失效。').plan,undefined)
  assert.equal(routeMail(message('验证码 230497，十分钟内有效。')),'native')
  assert.equal(routeMail(message('本期很精彩，点击退订。')),'native')
  assert.equal(eligible(message('本期很精彩，点击退订。'),box([])),true)
  assert.equal(eligible(message('验证码 230497，十分钟内有效。'),box([])),false)
})
test('Mixed receipts and ambiguous requests remain eligible. Only explicit options create chips',()=>{
  for(const l of [
    message('受理回执：申请已受理。周五前把发票发给我。'),
    message('我们已收到付款。余款 400 元在本周五以前付清。'),
    message('收到，谢谢！周三前还要提交一份证明。'),
    message('Payment received. Send the remaining documentation by Friday.'),
    message('Application received. Upload a photo.'),
    message('收到，谢谢！','周三之前提交资料'),message('Your booking is confirmed.','Complete your profile'),
  ]){
    assert.equal(routeMail(l),'assistant',l.text)
    assert.equal(eligible(l,box([l])),true,l.text)
  }
  for(const text of ['你的申请已受理。请在周五前补齐发票。','Application received. Please provide proof of address. Do not reply.',
    '已收到，但还需要补交报告。','请确认收到并按明细算一下实际要支付多少。',request.text]){
    const l=message(text)
    assert.equal(routeMail(l),'assistant',text)
    assert.equal(eligible(l,box([l])),true,text)
  }
  assert.equal(readyReply(request),true)
  assert.equal(readyReply(message('这个行业为什么在增长？')),false)
  assert.deepEqual(checkCard({action:'none',title:'',ui:source},request),{card:null})
  const native=checkCard({...automatic,ui:source,choices:['A','B'],draft:'{unresolved}'},request)
  assert.ok('card' in native&&native.card)
  assert.equal(native.live,undefined)
  assert.equal(native.card.spec?.kind,'form')
  assert.deepEqual(native.card.blocks,[])
  const old=checkCard({action:'reply',title:'Confirm order size',facts:['12 件'],ui:source,choices:['A','B'],draft:'{unresolved}'},request)
  assert.ok('card' in old&&old.card)
  assert.equal(old.live,undefined)
  assert.equal(old.card.detail,'12 件')
  assert.deepEqual(old.card.blocks.map(b=>b.type),['choices'])
  assert.deepEqual(old.card.blocks[0].items.map(i=>i.reply),['A','B'])
  assert.equal(old.card.draft,'')
  const rejected=checkCard({...automatic,ui:'<script>return true</script>'},request)
  assert.ok('card' in rejected&&rejected.card)
  assert.equal(rejected.live,undefined)
  assert.deepEqual(checkCard({ui:source,to:'someone@example.org'},{...request,goal:manual}),{error:'invalid'})
})
test('An explicit reply request after an acknowledgment or calculation stays usable during generation',()=>{
  for(const text of ['请按给出的单价估算并回复具体金额。','已收到申请，请在周五前回复发票抬头。',
    'Application received, please reply with your arrival time.','请周五前回传修改好的两行字幕。']){
    const item=message(text)
    assert.equal(item.kind,'reply',text)
    assert.equal(eligible(item,box([item])),true,text)
    assert.equal(readyReply(item),true,text)
  }
  for(const text of ['请勿回复本邮件。','已收到申请，请不要回复。','如有问题请回复此邮件。','申请已受理，我们会尽快回复。']){
    assert.equal(readyReply(message(text)),false,text)
  }
})
test('A goal is a separate opt-in input. It cannot contain detected secrets, links or addresses',()=>{
  for(const g of ['','q'.repeat(601),'write to me@example.org','https://example.com','my password=hello','验证码 221459','取件码 1370'])assert.equal(viewGoal(g),undefined)
  assert.equal(viewGoal('  '+manual+'  '),manual)
  assert.deepEqual(excerpt({...existing,goal:manual}),{subject:request.subject,text:request.text})
})
function runner(letters:Letter[]){
  let inbox=box(letters),editing='',stops=0
  const calls:{input:MailExcerpt,action:ReturnType<typeof Promise.withResolvers<Preparation>>}[]=[]
  const queue=createPreparationQueue({
    read:()=>inbox,write:next=>{inbox=next;queue.sync()},
    prepare:input=>{const action=Promise.withResolvers<Preparation>();calls.push({input,action});return action.promise},
    editing:id=>id===editing,cancel:()=>{stops++},progress:()=>{},pause:()=>{},
  })
  return {queue,calls,read:()=>inbox,stops:()=>stops,edit:(id:string)=>{editing=id;queue.sync()},
    change:(letters:Letter[])=>{inbox=box(letters);queue.sync()}}
}
test('The queue revisits provisional replies, prioritizes a direct ask and interleaves a user preview without exposing field values',async()=>{
  const later=message('有一件事想和你聊聊。')
  const r=runner([later,existing,request,message('请确认收到。'),message('已收到，谢谢。')])
  const {queue,calls}=r
  queue.start()
  await settle()
  assert.equal(calls.length,1)
  assert.equal(calls[0].input.subject,request.subject)
  const ctrl=new AbortController()
  const design=queue.createView(existing,manual,ctrl.signal)
  const card=checkCard(automatic,request)
  calls[0].action.resolve(card)
  await settle()
  assert.equal(calls.length,2)
  assert.deepEqual(calls[1].input,{...excerpt(existing),arrived:existing.arrived,goal:manual})
  const custom={card:null,live:{source:"return '<input name=custom>'",goal:manual}}
  calls[1].action.resolve(custom)
  assert.deepEqual(await design,custom)
  await settle()
  assert.equal(r.read().letters.find(l=>l.id===request.id)?.live,undefined)
  assert.equal(r.read().letters.find(l=>l.id===request.id)?.plan?.spec?.kind,'form')
  assert.deepEqual(r.read().letters.find(l=>l.id===existing.id)?.live,existing.live)
  assert.equal(calls.length,3)
  assert.equal(calls[2].input.text,'请确认收到。')
  calls[2].action.resolve({card:null})
  await settle()
  assert.equal(calls[3].input.text,later.text)
  calls[3].action.resolve({card:null,summary:'Only an update.'})
  await settle()
  assert.equal(r.read().letters[0].kind,'read')
  assert.equal(r.read().letters[0].reviewed,'none')
  assert.equal(calls[4].input.text,'已收到，谢谢。')
  calls[4].action.resolve({card:null})
  await settle()
  assert.equal(calls.length,5)
})
test('Cancellation, mailbox changes, account removal and draft edits take precedence over generated views',async()=>{
  for (const action of ['cancel','replace','stop']){
    const r=runner([existing])
    r.queue.start()
    const ctrl=new AbortController()
    const task=r.queue.createView(existing,manual,ctrl.signal)
    await settle()
    assert.equal(r.calls.length,1)
    if(action==='cancel')ctrl.abort()
    else if(action==='replace')r.change([{...existing,text:'Changed original'}])
    else r.queue.stop()
    assert.deepEqual(await task,{error:'cancelled'})
    assert.equal(r.stops(),1)
    r.calls[0].action.resolve({card:null,live:{source:'return "old"'}})
    await settle()
    assert.equal(r.read().letters[0].live?.source,source)
  }
  const r=runner([request])
  r.queue.start()
  await settle()
  r.edit(request.id)
  r.calls[0].action.resolve(checkCard(automatic,request))
  await settle()
  assert.equal(r.stops(),1)
  assert.equal(r.read().letters[0].live,undefined)
  r.queue.stop()
})
test('An explicit request cannot bypass history, credentials, duplicate requests or the account date boundary',async()=>{
  for(const l of [{...existing,history:true},{...existing,arrived:99},{...existing,folder:'trash' as const},
    {...existing,code:'123456'},{...existing,result:'Done' as const}]){
    const r=runner([l])
    r.queue.start(100)
    assert.deepEqual(await r.queue.createView(l,manual,new AbortController().signal),{error:'disabled'})
    assert.equal(r.calls.length,0)
  }
  const r=runner([existing])
  r.queue.start()
  const ctl=new AbortController()
  const pending=r.queue.createView(existing,manual,ctl.signal)
  assert.deepEqual(await r.queue.createView(existing,manual,ctl.signal),{error:'disabled'})
  ctl.abort()
  assert.deepEqual(await pending,{error:'cancelled'})
})
test('Astra receives only masked current mail plus the deliberate goal, including a bounded repair attempt',async()=>{
  let content:Awaited<ReturnType<Persistence['read']>>
  const stored:Persistence={read:async()=>content,write:async next=>{content=structuredClone(next)}}
  const bodies:string[]=[]
  const ai=await createAssistant(stored,async()=>assert.fail(),async(url,init)=>{
    if(url.endsWith('/models'))return Response.json({data:[{id:ASTRA_MODEL}]})
    bodies.push(String(init.body))
    const packet={type:'response.completed',response:{status:'completed',model:ASTRA_MODEL,
      output:[{type:'message',content:[{type:'output_text',text:JSON.stringify({ui:source})}]}]}}
    return new Response('data: '+JSON.stringify(packet)+'\n\n')
  })
  const setup=await ai.checkKey({provider:'openai',key:'test-only'})
  assert.ok('id' in setup)
  await ai.connect({id:setup.id,provider:'openai',model:ASTRA_MODEL,includeExisting:false})
  const mail={...existing,text:'Ship from office@example.org at https://example.org/a\n> private history',goal:manual,arrived:Date.now(),draft:'not shared'}
  assert.deepEqual(await ai.prepare({...mail,goal:'login code 123456'}),{error:'invalid'})
  assert.deepEqual(await ai.prepare({...mail,arrived:10}),{error:'disabled'})
  assert.equal(bodies.length,0)
  assert.deepEqual(await ai.prepare(mail),{card:null,live:{source,goal:manual}})
  assert.deepEqual(await ai.prepare({...mail,retryView:true}),{card:null,live:{source,goal:manual}})
  await ai.prepare({...mail,retryView:'click'})
  await ai.prepare({...mail,retryView:'input'})
  await ai.prepare({...mail,retryView:'private debug text'})
  const body=JSON.parse(bodies[0])
  assert.ok(body.input[0].content.includes(manual))
  assert.ok(body.input[0].content.includes('[address]'))
  assert.ok(body.input[0].content.includes('[link]'))
  assert.doesNotMatch(bodies.join(''),/example\.org|private history|not shared|state\.n\?\?1|test-only|\\?"n\\?":24/)
  assert.equal(bodies.length,5)
  for(const raw of bodies){
    const req=JSON.parse(raw)
    assert.equal(req.model,'gpt-6.3-astra')
    assert.equal(req.store,false)
    assert.equal(req.text.format.name,'mail_view')
    assert.equal(req.temperature,undefined)
  }
  assert.ok(JSON.parse(bodies[1]).instructions.includes('Rebuild from scratch'))
  assert.match(JSON.parse(bodies[2]).instructions,/Buttons did not work/)
  assert.match(JSON.parse(bodies[3]).instructions,/changed field did not update/)
  assert.doesNotMatch(bodies[4],/private debug text|Rebuild from scratch/)
})
test('A code stays local even with an occupied model queue, missing digits, hidden formatting or a manual request',async()=>{
  const r=runner([request])
  r.queue.start()
  await settle()
  assert.equal(r.calls.length,1)
  const codes=[
    message('驗證碼：001024（有效時間 5 分鐘）','一次性付款驗證碼'),
    message('取貨碼為 XZ-1340。'), message('取餐碼 0214。'),
    message('請儘速使用。','登入驗證碼'),message('驗\u200b證 碼: AZQ4F'),
    message('取件碼 ABC5；另外一件取件碼 ABC6。'),
    message('取貨碼 0233 已失效。'),message('Your one-time passcode will arrive shortly.'),
    message('取件码 A103 或 A104。'),message('Pickup code 0045 / 0910.'),
  ]
  r.change([request,...codes])
  await settle()
  assert.equal(codes[0].code,'001024')
  assert.equal(codes[1].plan?.blocks[0].items[0].value,'XZ-1340')
  assert.equal(codes[2].plan?.blocks[0].items[0].value,'0214')
  assert.equal(codes[5].plan,undefined)
  assert.equal(codes[6].plan,undefined)
  assert.equal(codes[8].plan,undefined)
  assert.equal(codes[9].plan,undefined)
  for(const letter of codes){
    assert.equal(excerpt(letter),undefined)
    assert.equal(eligible(letter,box(codes)),false)
    assert.deepEqual(await r.queue.createView(letter,'Make a tool',new AbortController().signal),{error:'invalid'})
  }
  for(const goal of ['登入驗證碼','驗證代碼','取件碼','取貨碼','取餐碼','密鑰','動態密碼'])assert.equal(viewGoal(goal),undefined)
  r.calls[0].action.resolve({error:'limit'})
  await settle()
  assert.equal(r.calls.length,1)
  assert.equal(r.read().letters[1].code,'001024')
})
test('The main-process boundary independently blocks codes in messages and goals before any network call',async()=>{
  const calls:string[]=[]
  const store:Persistence={read:async()=>({host:'urn:uuid:sample',active:{
    provider:'openai',base:'https://api.openai.com/v1',model:ASTRA_MODEL,key:'sample',
  }}),write:async()=>assert.fail()}
  const ai=await createAssistant(store,async()=>assert.fail(),async url=>{calls.push(url);throw Error('unexpected')})
  for(const signal of ['驗證碼','取貨碼','認證碼','付款驗證代碼','一次性付款密碼','安全碼','Login PIN','ワンタイムパスワード']){
    for(const field of ['subject','text','goal']){
      assert.deepEqual(await ai.prepare({subject:'Event',text:'Please review.',[field]:signal+' 132089'}),{error:'invalid'})
    }
  }
  for(const text of ['Your ChatGPT code is 032984','032984 is your OpenAI code','Enter code 032984 to sign in.',
    '一次性代碼','OTP 032984 / 111222','验证码 032984 已过期','验 证 码 0 3 2 9 8 4']){
    assert.deepEqual(await ai.prepare({subject:'Sign in',text}),{error:'invalid'})
    assert.deepEqual(await ai.prepare({subject:'Event',text:'Please review.',goal:text}),{error:'invalid'})
  }
  assert.ok(excerpt({subject:'Claude Code',text:'Please review the Claude Code 2.1 release notes.'}))
  assert.deepEqual(calls,[])
})
test('Astra writes programs exclusively for explicit reader requests, never during a background review',async()=>{
    for(const goal of [undefined,manual]){
      const result=await generate(async(_url,init)=>{
        const body=JSON.parse(String(init.body))
        assert.equal(body.model,'gpt-6.3-astra')
        assert.equal(_url,'https://api.openai.com/v1/responses')
        const schema=body.text.format.schema
        assert.equal(schema.required.includes('ui'),!!goal)
        assert.equal(Object.hasOwn(schema.properties,'ui'),!!goal)
        assert.equal(body.instructions.includes('JavaScript'),!!goal)
        assert.equal(schema.additionalProperties,false)
        assert.deepEqual(schema.required,Object.keys(schema.properties))
        if(goal)assert.deepEqual(schema.required,['ui'])
        else for(const key of ['card','doubt','marks','topic','points'])assert.ok(schema.required.includes(key))
        const text=JSON.stringify(goal?{ui:source}:automatic)
        const payload={type:'response.completed',response:{status:'completed',output:[{type:'message',content:[{type:'output_text',text}]}]}}
        return new Response('data: '+JSON.stringify(payload)+'\n\n')
      },new AbortController().signal,'credential',{...excerpt(request)!,goal})
      assert.ok('card' in result)
      if(goal)assert.equal(result.live?.source,source)
      else {assert.equal(result.live,undefined);assert.deepEqual(result.card?.spec,{kind:'form',rows:[{label:'箱数'},{label:'收货地址'}],template:'订货信息：{choice}'})}
    }
})
