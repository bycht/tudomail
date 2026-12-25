import assert from 'node:assert/strict'
import test from 'node:test'
import {automaticInput} from '../desktop/ai/generate.ts'
import {briefings,summaryOf,todayCopy} from '../src/brief.ts'
import {calendarFile} from '../src/calendarFile.ts'
import {reconcileFollowUps} from '../src/followUp.ts'
import {cancelInbox,dueInbox,scheduleInbox,reminders,markInboxNotified,pendingInboxNotice} from '../src/inboxReminder.ts'
import {buttonCaption,localDateTime,mailWebUrl,operations,originalLink,readActions,sheetText,suggestedTime,todayToolIndex} from '../src/mailActions.ts'
import {complete,getPhase,matchMail,pendingActions,type Letter} from '../src/model.ts'
import {analyze} from '../src/parse.ts'
import {applyPreparation} from '../src/prepareQueue.ts'
import {cardSchema,checkCard,eligible,excerpt} from '../src/prepared.ts'
import {recordUnsubscribe,subscriptionGroups} from '../src/unsubscribe.ts'

const now=Date.parse('2026-04-10T08:30:00Z')
const original:Letter={...analyze({subject:'Workshop',text:'Changes to the workshop on 28 February 2027.',
  from:'Workshop',address:'a@studio.example',time:now}),messageId:'<thread@studio.example>',accountId:'work'}
const news:Letter={...original,kind:'newsletter',link:'https://studio.example/stop'}
const tools=operations.map((type,i)=>({type,label:'操作 '+i,text:' 内容 A\r\n 内容 B ',link:1}))

test('Evaluate as of receipt, keep separate sent time, and number just the body links in order',()=>{
  const letter={subject:'Event',text:'Password reset info https://studio.example/a\nJoin https://studio.example/b\nOn Friday, Jo wrote:\nhttps://other.example/'}
  const source=excerpt(letter)!
  assert.equal(source.text,'Password reset info [link]\nJoin [link]')
  const message=automaticInput({...source,arrived:now,sentAt:now-60000})
  assert.match(message,/^Message date 2026-04-10.* · Assess as of 2026-04-10/)
  assert.match(message,/\[link 1\]\nJoin \[link 2\]/)
  assert.doesNotMatch(message,/\.example|goal|undefined|previous/i)
  assert.equal(originalLink(letter,2),'https://studio.example/b')
  assert.equal(originalLink(letter,3),undefined)
  assert.equal(originalLink({text:'[link] www.studio.example/page.'},2),'https://www.studio.example/page')
  assert.equal(originalLink({text:'http://studio.example/a'},1),'http://studio.example/a')
  for(const bad of ['http://user@studio.example','http://studio.example/\na','file:///a','javascript:1','mailto:x@studio.example',{}])assert.equal(mailWebUrl(bad),undefined)
  assert.equal(originalLink({text:'mailto:hello@studio.example'},1),undefined)
  assert.equal(originalLink(letter,0),undefined)
})
test('A password change, long order number or sign-in notification does not disqualify the email',()=>{
  for(const text of ['Your sign in link','Password reset','API key for access','账单已生成，编号 12345678912345','密码已变更']){
    assert.ok(excerpt({subject:'Update',text}))
  }
  const mail=excerpt({subject:'Change',text:'Check your order 12345678912345. Password: a123abcd'})
  assert.equal(mail?.text,'Check your order [number]. [hidden]')
  assert.deepEqual(excerpt(mail),mail)
})
test('A malformed action or extra URL never discards the other tools and cannot add an eighth operation',()=>{
  const list=readActions([...tools,null,{type:'open',label:'Bad',link:2},{type:'open',label:'Bad',link:'1'},
    {type:'draft',label:'No draft'},{type:'send',label:'Send'},{type:'organize',label:{}},{type:'remind',label:' '}],1)
  assert.deepEqual(list.map(s=>s.type),operations)
  assert.equal(list[0].text,'内容 A\n 内容 B')
  assert.deepEqual(readActions([{type:'open',label:'See agenda',link:1,url:'https://other.example/'}],1),
    [{type:'open',label:'See agenda',link:1}])
  assert.equal(readActions(false,1).length,0)
})
test('Today uses one short lead and the selected tool, with the full task preserved in the reader',()=>{
  const letter={...original,text:'Intro https://studio.example/intro\nJoin https://studio.example/join'}
  const proposal={action:'complete',title:'Studio workshop',lead:'Doors open at 10, check in by noon.',primary:3,
    summary:'Check in at the new entrance. Bring a ticket.',facts:['Members only'],deadline:'Friday noon',
    checklist:['Bring a ticket','Check in'],tools:[{type:'remind',label:'Remind me'},
      {type:'open',label:'Map',link:1},{type:'open',label:'Check in',link:2}]}
  const l=applyPreparation(letter,checkCard(proposal,excerpt(letter)!))
  assert.deepEqual(todayCopy(l),{title:proposal.title,text:proposal.lead})
  assert.equal(todayToolIndex(l),2)
  assert.equal(originalLink(l,l.tools![todayToolIndex(l)!].link),'https://studio.example/join')
  assert.equal(l.tools?.length,3)
  assert.equal(l.extra,'Members only')
  assert.equal(l.summary,proposal.summary)
  assert.deepEqual(l.plan?.blocks.map(b=>b.type),['deadline','checklist'])
  assert.equal(matchMail(l,'Doors open'),true)
  assert.ok(['title','lead','primary'].every(k=>cardSchema.required.includes(k)))
})
test('Short labels stay specific and verbose legacy buttons keep the original operation and destination',()=>{
  const mail={...original,text:'Details https://studio.example/map\nSchedule https://studio.example/hours'}
  const task=applyPreparation(mail,checkCard({action:'complete',title:'Workshop',primary:2,tools:[
    {type:'open',label:'查看地图',link:1},
    {type:'open',label:'查看场地开放时间和停车申请的完整说明',link:2},
  ]},excerpt(mail)!))
  const [first,second]=task.tools!
  assert.equal(buttonCaption(first,'zh-CN'),'查看地图')
  assert.equal(buttonCaption(second,'zh-CN'),'打开链接')
  assert.equal(second.label,'查看场地开放时间和停车申请的完整说明')
  assert.equal(todayToolIndex(task),1)
  assert.equal(originalLink(task,second.link),'https://studio.example/hours')
  assert.equal(buttonCaption({...first,label:'Check times'},'en'),'Check times')
  assert.equal(buttonCaption({...first,label:'Open the complete weekly schedule in a new tab'},'en'),'Open link')
  assert.equal(buttonCaption({...first,label:'日程を確認'},'ja'),'日程を確認')
  for(const type of operations){
    const label=buttonCaption({type,label:'这是一段远比按钮更长的详细说明'},'zh-CN')
    assert.ok(label.length>0&&label.length<=6&&!label.includes('…'))
  }
})
test('An invalid tool cannot shift the main action onto a sibling',()=>{
  const proposal={action:'review',title:'Workshop',summary:'Check access soon.',tools:[
    {type:'open',link:2,label:'Missing target'},{type:'save',label:'Keep this'},{type:'track',label:'Follow up'}]}
  const prepare=(primary:unknown)=>applyPreparation(original,checkCard({...proposal,primary},original))
  assert.equal(todayToolIndex(prepare(3)),1)
  assert.equal(todayToolIndex(prepare(2)),0)
  for(const primary of [1,0,4,-1,null,1.5,'2']){
    const item=prepare(primary)
    assert.equal(item.tools?.length,2)
    assert.equal(todayToolIndex(item),undefined)
  }
  const tracked=scheduleInbox(prepare(3),now+120_000,'track','Follow up',now,1)
  assert.equal(todayToolIndex(tracked),undefined)
  assert.equal(todayToolIndex(cancelInbox(tracked,1)),1)
})
test('Legacy cards keep their summary and first shortcut. A deliberate details choice stays in effect',()=>{
  const proposal={action:'complete',title:'Workshop',summary:'Meet at the studio.',tools:[{type:'calendar',label:'Calendar'}]}
  const old=applyPreparation(original,checkCard(proposal,original))
  assert.equal(todayToolIndex(old),0)
  assert.equal(todayCopy(old).text,proposal.summary)
  const details=applyPreparation(original,checkCard({...proposal,primary:0,lead:'Workshop'},original))
  assert.equal(todayCopy(details).text,proposal.summary)
  assert.equal(todayToolIndex(details),undefined)
  const reply=applyPreparation(original,checkCard({...proposal,action:'reply'},original))
  assert.equal(todayToolIndex(reply),undefined)
  const quiet=applyPreparation(original,checkCard({...proposal,action:'none',lead:'Ignore',primary:1},original))
  assert.equal(quiet.plan,undefined)
  assert.equal(todayToolIndex(quiet),undefined)
  assert.deepEqual(pendingActions([quiet],now,'smart'),[])
  assert.equal(quiet.tools?.length,1)
})
test('A summary plus optional reader tools creates no task, reminder, draft, invitation, or saved copy',()=>{
  const result=checkCard({action:'none',summary:'活动调整至 2027 年 2 月 28 日。',tools},{subject:'Update',text:'[link]'})
  const l=applyPreparation(news,result)
  const box={letters:[l],drafts:[]}
  assert.equal(l.kind,'newsletter')
  assert.equal(l.tools?.length,7)
  assert.equal(eligible(l,box),false)
  assert.equal(l.watch,undefined)
  assert.equal(l.savedSheets,undefined)
  assert.equal(l.plan,undefined)
  assert.deepEqual(pendingActions([l],now,'smart'),[])
  assert.equal(briefings([l])[0].highlights[0],summaryOf(l))
  assert.equal(matchMail(l,'操作 3'),true)
  assert.equal(matchMail({...l,savedSheets:[{label:'Notes',kind:'save',text:'independent thought'}]},'thought'),true)
})
test('A subscription can carry a real task without losing its digest or completing the work on unsubscribe',()=>{
  const task=applyPreparation(news,checkCard({action:'review',title:'确认资料',summary:'主办方已发布更新。'},news))
  assert.equal(task.kind,'action')
  assert.equal(briefings([task])[0].latest,task)
  assert.equal(pendingActions([task],now,'smart').length,1)
  const [group]=subscriptionGroups([task],[],false)
  const box=recordUnsubscribe({letters:[task],drafts:[]},group,'submitted',now)
  assert.equal(box.letters[0].result,undefined)
  assert.equal(box.letters[0].unsubscribeStatus,'submitted')
})
test('Long paraphrases, newlines, localized deadlines and independent blocks survive malformed siblings',()=>{
  const long='带上最终版，另准备一份可离线打开的备份。'.repeat(11)
  const proposal={action:'complete',title:'准备材料',summary:'预计 2027 年 2 月 28 日前有结果。',deadline:'下月底前',
    facts:['材料 A\n材料 B','春季','已受理','线上','等通知'],change:['only one'],reference:{},
    checklist:[long,'按时抵达','按时抵达',null],timeline:['第一阶段\n递交','第二阶段\n审核'],tools:[{type:'track',label:'跟进答复'}]}
  const l=applyPreparation(original,checkCard(proposal,original))
  assert.equal(l.summary,proposal.summary)
  assert.equal(l.plan?.detail,'材料 A 材料 B · 春季 · 已受理 · 线上 · 等通知')
  assert.deepEqual(l.plan?.blocks.map(b=>b.type),['deadline','timeline','checklist'])
  assert.equal(l.plan?.blocks[2].items[0].value,long)
  assert.equal(sheetText({...l,checked:[0]},{type:'organize',label:'整理材料'}),'[x] '+long+'\n[ ] 按时抵达')
  assert.equal(l.tools?.[0].label,'跟进答复')
})
test('Reminder creation is explicit, reversible, reschedulable, and preserves the original surface',()=>{
  for(const letter of [news,{...original,kind:'read' as const}]){
    assert.equal(scheduleInbox(letter,now,'remind','check',now),letter)
    const l=scheduleInbox(letter,now+1000,'remind','check',now)
    assert.equal(getPhase(l,now),'later')
    assert.equal(l.action,'check')
    assert.equal(dueInbox(l,now),false)
    assert.equal(dueInbox(l,now+1000),true)
    assert.equal(pendingActions([l],now+1000,'smart').length,1)
    const edit=scheduleInbox({...l,watch:{...l.watch!,notified:true}},now+2000,undefined,undefined,now+1000)
    assert.equal(edit.watch?.notified,undefined)
    assert.equal(edit.watch?.mode,'remind')
    assert.equal(cancelInbox(edit).kind,letter.kind)
    assert.equal(cancelInbox(edit).plan,undefined)
    assert.equal(dueInbox({...edit,...complete('Done',now)},now+5000),false)
  }
  const task=applyPreparation(original,checkCard({action:'complete',title:'File report'},original))
  assert.equal(cancelInbox(scheduleInbox(task,now+1000,'track','check',now)).plan,task.plan)
})
test('Two date controls on the same email keep independent times and cancellation restores the reader',()=>{
  const one=scheduleInbox(news,now+4000,'track','Check result',now,3)
  const both=scheduleInbox(one,now+1000,'remind','Submit form',now,1)
  assert.equal(both.later,now+1000)
  assert.deepEqual(reminders(both).map(w=>w.slot),[1,3])
  const seen=markInboxNotified(both,now+2000)
  assert.equal(pendingInboxNotice(seen,now+3000),undefined)
  assert.equal(pendingInboxNotice(seen,now+5000),now+4000)
  const edited=scheduleInbox(seen,now+6000,'track','Check result',now+2000,3)
  assert.deepEqual(reminders(edited).map(w=>w.due),[now+1000,now+6000])
  const incoming={...original,id:'reply',messageId:'<new@studio.example>',replyTargets:[original.messageId!],
    time:now+2400,arrived:now+2400,remote:{validity:'A',uid:37}}
  const advanced=reconcileFollowUps([edited,incoming])[0]
  assert.deepEqual(reminders(advanced).map(w=>w.replyId),['reply',undefined])
  assert.equal(advanced.later,undefined)
  const second=cancelInbox(edited,1)
  assert.equal(second.later,now+6000)
  assert.equal(second.action,'Check result')
  assert.equal(cancelInbox(second,3).kind,'newsletter')
})

test('Tracking advances on a new matching inbound reference. Reminders and unrelated deliveries stay unchanged',()=>{
  const watched=scheduleInbox(original,now+86400000,'track','Follow up',now)
  const response:Letter={...original,id:'reply',messageId:'<new@studio.example>',replyTargets:[original.messageId!],
    time:now+1,arrived:now+1,remote:{validity:'A',uid:37}}
  const incoming=reconcileFollowUps([watched,response])[0]
  assert.equal(incoming.watch?.replyId,'reply')
  assert.equal(incoming.later,undefined)
  assert.equal(dueInbox(incoming,now+86400000),false)
  for(const patch of [{address:'wrong@example.org'},{accountId:'personal'},{remote:undefined},{arrived:now-1},
    {replyTargets:[]},{history:true},{folder:'sent' as const},{folder:'trash' as const}]){
    assert.equal(reconcileFollowUps([watched,{...response,...patch}])[0],watched)
  }
  const simple=scheduleInbox(original,now+1000,'remind','Check',now)
  assert.equal(reconcileFollowUps([simple,response])[0],simple)
})
test('Editable calendar suggestions round trip and exports fold by UTF-8 octets without injecting event fields',()=>{
  const at='2026-04-10T10:30:00+02:00'
  assert.equal(suggestedTime(at),now)
  assert.equal(suggestedTime(localDateTime(now)),now)
  assert.equal(suggestedTime('tomorrow'),undefined)
  const title='春季工作坊'.repeat(12)+' ,; \r\nATTENDEE:x'
  const file=calendarFile({title,start:now,end:now+3600000},now)!
  assert.ok(file.split('\r\n').every(s=>Buffer.byteLength(s)<=75))
  assert.match(file,/DTSTART:20260410T083000Z\r\nDTEND:20260410T093000Z/)
  assert.doesNotMatch(file,/\r\nATTENDEE:/)
  assert.match(file.replaceAll('\r\n ',''),/\\,\\; \\nATTENDEE:x/)
  for(const bad of [{start:NaN},{start:0},{end:now},{end:now-1},{title:''},{end:'2026-04-11'}])
    assert.equal(calendarFile({title,start:now,...bad}),undefined)
})
