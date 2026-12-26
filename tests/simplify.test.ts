import assert from 'node:assert/strict'
import test from 'node:test'
import {analyze,parseRaw} from '../src/parse.ts'
import {earlierContext,checkCard,eligible} from '../src/prepared.ts'
import {applyPreparation,preparationInput} from '../src/prepareQueue.ts'
import {pendingActions,tasksFor,searchMail,matchMail,matchingFile,complete,moveLetter,isBriefing,type Letter} from '../src/model.ts'
import {briefings,newBriefing} from '../src/brief.ts'
import {versions,expiredCode} from '../src/versions.ts'
import {sameSpeaker,chatTarget,conversations} from '../src/contacts.ts'
import {scheduleInbox} from '../src/inboxReminder.ts'
import {missingAttachment} from '../src/attachmentHint.ts'
import {automaticInput} from '../desktop/ai/generate.ts'
import {invitation} from '../src/invitation.ts'
const at=Date.parse('2026-11-03T02:00:00Z')
const item=(id:string,n=0,props:Partial<Letter>={}):Letter=>({id,address:'interview@mountain.example',from:'山海科技',
  time:at+n,arrived:at+n,folder:'inbox',kind:'reply',subject:'产品经理一面',text:'请确认面试时间。',...props})
const pending=(letters:Letter[])=>pendingActions(letters,at+100,'smart')
const brief=(letters:Letter[])=>newBriefing(tasksFor(letters,at+100,'pending','smart').find(isBriefing),letters)
const issue=(id:string,n:number,text:string,props:Partial<Letter>={})=>item(id,n,{kind:'newsletter',listId:'daily',text,summary:text,...props})
test('The same interview gets the newest entrance and one stable slot. Closing and archiving do not revive it',()=>{
  const first=scheduleInbox(item('old',1,{text:'周三面试。https://old.example/meet',messageId:'<old@mountain.example>'}),at+8000,'remind','提前十分钟',at)
  const current=item('new',2,{text:'已改到周五 14:00，请用 https://new.example/session 参加面试。',replyTargets:[first.messageId!]})
  const separate=item('other',0,{subject:'设计师一面'})
  const box={letters:[separate,current,first],drafts:[]}
  const {mail,prior}=preparationInput(current,box)
  assert.equal(prior[0],first)
  assert.equal(mail.earlier?.length,2)
  const input=automaticInput(mail)
  assert.ok(!input.includes('old.example')&&!input.includes('new.example'))
  const proposal=checkCard({action:'complete',title:'山海科技一面',lead:'周五 14:00',primary:1,
    replaces:1,tools:[{type:'open',label:'进入面试',link:1}]},mail)
  const latest=applyPreparation(current,proposal,prior)
  const letters=[latest,separate,first]
  assert.equal(latest.replaces,first.id)
  assert.equal(latest.tools?.[0]?.link,1)
  assert.equal(pending(letters).length,2)
  assert.equal(pending(letters).find(t=>t.id==='old')?.item.id,'new')
  assert.deepEqual(tasksFor(letters,at+30,'later','smart'),[])
  assert.equal(versions(letters).newer.get(first.id),latest)
  assert.equal(pending([first,moveLetter(latest,'archive')]).length,0)
  assert.equal(pending([first,{...latest,...complete('Done')}]).length,0)
  const notice=item('cancel',3,{text:'本次面试取消。'})
  const closed=applyPreparation(notice,{card:null,replaces:1,summary:'已取消'},[latest])
  assert.equal(pending([first,closed,latest]).length,0)
  assert.equal(versions([first,closed,latest]).newer.get(first.id),closed)
  assert.ok(first.watch)
  assert.ok(matchMail(first,'周三'))
})
test('Scope is the mailbox and sender. Unrelated mail, OTPs, drafts, older history and self-reported indices do not enter the chain',()=>{
  const l=item('new',20)
  const code=item('code',1,{kind:'otp',code:'123456'})
  const secret=item('card',2,{text:'Verification code: 125489'})
  const related=item('related',3,{text:'下周审核。team@example.org https://old.example/x/secret?token=3'})
  const other=[item('company',1,{address:'other@mountain.example'}),item('account',1,{accountId:'another'}),
    item('draft',1),item('gone',1,{folder:'trash'}),item('future',50),item('mine',1,{folder:'sent'}),
    item('late',1,{history:true}),item('before-consent',-10),item('list',2,{listId:'private list'}),code,secret]
  const box={letters:[...other,l,related],drafts:[{id:'d',to:'',text:'',subject:'',time:0,parent:'draft'}]}
  const {prior,mail}=preparationInput(l,box,at)
  assert.deepEqual(prior,[related])
  assert.doesNotMatch(JSON.stringify(mail),/@|old\.example|125489|secret\?/)
  assert.equal(earlierContext(mail.earlier,mail.sentAt,at+5),undefined)
  assert.equal(earlierContext([...mail.earlier!,{}],mail.sentAt),undefined)
  assert.equal(earlierContext(mail.earlier,mail.sentAt,at)?.length,1)
  assert.equal(applyPreparation(l,checkCard({action:'none',replaces:2},mail),prior).replaces,undefined)
  assert.equal(applyPreparation(l,{card:null,replaces:1},[{...related,reviewed:'manual'}]).replaces,undefined)
  assert.equal(pending([l,related]).length,2)
  assert.equal(eligible(code,box),false)
  const relay=(id:string,from:string,n:number)=>item(id,n,{address:'noreply-hire@mail.feishu.cn',from})
  const a=relay('a','星海',1),b=relay('b','山河',2)
  assert.deepEqual(preparationInput(b,{letters:[a,b],drafts:[]}).prior,[])
})
test('An instant identical redelivery is one task. Two occurrences or two changed links remain independent',()=>{
  const first=item('one',1,{text:'A long enough precise notification for the same meeting. https://example.org/a'})
  const next={...first,id:'two',time:first.time+1}
  assert.equal(pending([first,next]).length,1)
  for(const message of [{...next,time:next.time+86_400_000},{...next,text:first.text+'b'},
    {...next,accountId:'other'},{...next,files:['new.pdf']},{...next,to:'other@studio.example'}]){
    assert.equal(pending([first,message]).length,2)
  }
})
test('Real MIME calendar changes respect event UID, occurrence and SEQUENCE even if the old message arrived last',async()=>{
  const invite=async(seq:number,method='REQUEST',instance='')=>{
    const ics=['BEGIN:VCALENDAR','VERSION:2.0','METHOD:'+method,'BEGIN:VEVENT','UID:interview99',
      'SEQUENCE:'+seq,'DTSTART:20261109T060000Z','ATTENDEE;RSVP=TRUE:mailto:one@studio.example',
      instance&&'RECURRENCE-ID:'+instance,'END:VEVENT','END:VCALENDAR'].filter(Boolean).join('\r\n')
    return parseRaw(['From: hr@mountain.example','To: one@studio.example','Subject: Interview','Message-ID: <'+method+seq+instance+'@example.org>',
      'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary=group','','--group','Content-Type: text/plain','','Interview schedule.',
      '--group','Content-Type: text/calendar; charset=utf-8; method='+method,'Content-Disposition: attachment; filename="meeting.ics"','',ics,'--group--',''].join('\r\n'),at+10-seq)
  }
  const old=await invite(0),next=await invite(2),cancel=await invite(3,'CANCEL'),different=await invite(1,'REQUEST','20261110T060000Z')
  assert.equal(old.invitation?.uid,'interview99')
  assert.equal(old.kind,'reply')
  assert.equal(next.invitation?.sequence,2)
  assert.deepEqual(pending([old,next]).map(t=>t.item.id),[next.id])
  assert.equal(pending([old,next,cancel,different])[0].item,different)
  assert.equal(pending([old,next,cancel]).length,0)
  assert.equal((await invite(9,'REPLY')).invitation,undefined)
})
test('Duplicate calendar parts count once. A plain cancellation can retire an invitation without connecting another event',()=>{
  const file={mimeType:'text/calendar',content:'BEGIN:VCALENDAR\r\nVERSION:2.0\r\nMETHOD:REQUEST\r\nBEGIN:VEVENT\r\nUID:round1\r\nSEQUENCE:1\r\nEND:VEVENT\r\nEND:VCALENDAR'}
  const copy={mimeType:'application/octet-stream',filename:'event.ics',content:file.content}
  const event=invitation([file,copy])!
  assert.equal(event.uid,'round1')
  assert.equal(invitation([file,{...copy,content:copy.content.replace('round1','round2')}]),undefined)
  const two=item('second',3,{invitation:{...event,uid:'round2'},replaces:'first'})
  const cancel=item('cancel',2,{kind:'read',text:'取消这次面试。',replaces:'first'})
  const first=item('first',1,{invitation:event})
  assert.equal(pending([first,two]).length,2)
  assert.deepEqual(pending([first,two,cancel]).map(t=>t.item),[two])
  assert.equal(versions([first,two,cancel]).newer.get('first'),cancel)
  const update=item('update',4,{invitation:{...event,sequence:2}})
  assert.deepEqual(pending([update,cancel,first]).map(t=>t.item),[update])
  const later=item('text',5,{replaces:'update',kind:'read',reviewed:'manual'})
  assert.deepEqual(pending([first,update,later]),[])
})
test('A resend cooldown is not an expiry and does not displace the stated duration',()=>{
  const code=(s:string)=>analyze({text:'验证码 526715。'+s,time:at}).expires
  assert.equal(code('请勿在 60 秒内重新发送。'),undefined)
  assert.equal(code('30 秒后可以重发，有效期为 5 分钟。'),at+300_000)
  assert.equal(code('请在 5 分钟内进行验证。'),at+300_000)
  assert.equal(code('Valid for 3 minutes. You can resend after 15 seconds.'),at+180_000)
  assert.equal(code('Request another code within 2 minutes.'),undefined)
})
test('An expired OTP vanishes from pending and snoozed, never guesses a lifetime and keeps the original searchable',()=>{
  const first=analyze({address:'news@example.org',text:'验证码 123456，60 秒内有效。',time:at})
  assert.equal(first.expires,at+60_000)
  const second=analyze({address:'news@example.org',text:'验证码 654321。',time:at})
  assert.equal(expiredCode(first,at+59_999),false)
  assert.equal(expiredCode(first,at+60_000),true)
  assert.equal(expiredCode(second,at+86_400_000),false)
  assert.equal(tasksFor([{...first,later:at+70_000}],at+60_000,'later','smart').length,0)
  assert.equal(pendingActions([first,second],at+60_000,'recent')[0].item,second)
  assert.equal(matchMail(first,'123456'),true)
  assert.equal(tasksFor([{...first,...complete('Copied')}],at+60_000,'done','recent').length,1)
})
test('File search chooses the real attachment ordinal, preserves multiple versions, and ignores inline signature images',async()=>{
  const file='样片-4.PDF'
  const first=item('one',1,{files:['image.png',file],inlineFiles:[0]})
  const second=item('two',2,{files:[file]})
  const body=item('other',5,{text:'我见过样片-4.PDF'})
  const letters=[body,first,second,moveLetter({...second,id:'bin'},'trash')]
  assert.deepEqual(searchMail(letters,'样片-4.pdf').map(r=>[r.letter.id,r.file?.index]),[['two',0],['one',1],['other',undefined]])
  assert.ok(matchMail(first,'山海 样片-４'))
  assert.equal(matchingFile(first,'pdf')?.index,1)
  assert.equal(matchMail(first,'image.png'),false)
  assert.equal(matchMail(first,'logo.jpg'),false)
  const raw=['From: tester@example.org','Subject: Files','Content-Type: multipart/mixed; boundary=group','','--group','Content-Type: text/plain','','Title',
    '--group','Content-Type: image/png','Content-Disposition: inline; filename="signature.png"','','xx',
    '--group','Content-Type: application/pdf','Content-Disposition: attachment; filename="real-file.pdf"','','xx','--group--'].join('\r\n')
  const m=await parseRaw(raw)
  assert.equal(matchMail(m,'signature.png'),false)
  assert.equal(matchingFile(m,'real-file.pdf')?.index,1)
})
test('Show the sender once per run and reveal address changes, new days and sent turns',()=>{
  const first=item('1'),next=item('2',1000),other=item('3',2000,{address:'help@mountain.example'})
  const out=item('4',3000,{folder:'sent',to:next.address})
  assert.equal(sameSpeaker(next,first),true)
  assert.equal(sameSpeaker({...next,replyTo:'inquiries@example.org'},first),false)
  for(const l of [other,out,{...next,accountId:'other'},{...next,time:at+86_400_000}])assert.equal(sameSpeaker(l,first),false)
  assert.equal(sameSpeaker({...out,cc:'other@example.org'},out),false)
  assert.equal(sameSpeaker({...out,id:'5'},out),true)
  const [group]=conversations([first,next,out])
  assert.equal(chatTarget(next,group),first.address)
})
test('A daily briefing contains only unread changes. A promotion can be silent while payment failure is a separate task',()=>{
  const old=issue('old',0,'旧功能上线')
  const read=issue('read',1,'消息支持离线',{read:true})
  const repeat=issue('repeat',2,'消息支持离线')
  const fresh=issue('new',3,'消息支持离线，本周新增翻译。',{highlight:'本周新增翻译。'})
  const resend=issue('resend',4,'本周新增翻译。')
  const promo=issue('ad',5,'限时促销',{highlight:''})
  const payment=item('pay',6,{inBriefing:true,kind:'action'})
  const all=[old,read,repeat,fresh,resend,promo,payment]
  assert.deepEqual(brief(all)?.sources.map(l=>l.id),['resend'])
  assert.deepEqual(pending(all).map(t=>t.id),['pay'])
  assert.equal(briefings(all).flatMap(g=>g.messages).length,all.length)
  assert.equal(brief(all.map(l=>l===resend?{...l,read:true}:l)),undefined)
  assert.equal(brief([read,{...old,accountId:'other'}])?.item.id,'old')
  assert.equal(brief([read,{...old,listId:'different'}])?.item.id,'old')
  const freshOnly=brief([old,read,fresh,repeat,promo])
  assert.equal(freshOnly?.item.highlight,'本周新增翻译。')
})
test('Missing attachment hints check only the current author, disappear after upload and do not block submission',()=>{
  for(const text of ['简历见附件。','您好，请查收附件。','报告已附上','合同在附件中','Please see the attached PDF.',
    'I’ve attached the file.','Please find attached my CV.','資料を添付しました。']){
    assert.ok(missingAttachment({text}),text)
    assert.equal(missingAttachment({text,files:[{name:'cv.pdf',bytes:new Uint8Array([1])}]}),false)
  }
  for(const text of ['无需附件','附件不用发了','你好，附件已收到。','麻烦附上简历','收到你的附件了','请把附件发我','简历见附件 https://example.org/file','谢谢\n> 简历见附件',
    '好的\nOn Monday, Mia wrote:\nI attached the file.','收到\n-----原始邮件-----\n请查收附件','谢谢\n-- \n简历见附件','没有附件',
    'Not attached.','Please attach your CV.','I will attach the file later.','Please see https://example.org/cv.pdf']){
    assert.equal(missingAttachment({text}),false,text)
  }
})
