import assert from 'node:assert/strict'
import test from 'node:test'
import { analyze, parseRaw } from '../src/parse.ts'
import { checkCard, excerpt } from '../src/prepared.ts'
import { createPreparationQueue } from '../src/prepareQueue.ts'
import { latestText, summaryOf } from '../src/brief.ts'
import { ownGist } from '../src/gist.ts'
import { issues, subscriptions } from '../src/lists.ts'
import { cardSpec } from '../src/cards/older.ts'
import { tasksOn } from '../src/board.ts'
import { keyOf } from './helpers.ts'
import { answerRoute, brandOf, conversations, importDirection, mergeMany, parties, splitContact } from '../src/contacts.ts'
import { subscriptionGroups } from '../src/unsubscribe.ts'
import { demoInbox } from '../src/seed.ts'
import { makeDraft, sourceKey, type Inbox, type Letter } from '../src/model.ts'
import { mergePage, mergeSentPage, recordDelivery, senderFor, withoutAccount } from '../src/mailAccounts.ts'
import { createMailbox } from '../desktop/mail/service.ts'
import { mailTransport } from '../desktop/mail/transport.ts'
import { loopback, message, setupFor, userA } from './mailFixture.ts'

const mail=(address:string,text:string,time=1)=>analyze({address,text,time,subject:'Update',from:'Same display name'})
test('Merely mentioning alternatives never creates buttons. An explicit model decision survives translation',()=>{
  for(const text of [
    'We now support PDF or Word. Can you check the numbers?',
    'Please bring PDF and Word. For help call or email us.',
    'Please send PDF and Word. Which time works?',
    'Which time works? We have supported PDF and Word since May.',
    'You can use PDF or Word. No reply needed.',
    'Do you support PDF or Word?',
    'Is PDF or Word available?',
    '请问是否支持 PDF 或 Word？',
    'A new option for PDF and Word has launched.',
    'Can you send both PDF and Word?',
    '新版支持 PDF 或 Word。请查收。',
    '这次需要 PDF 和 Word。下周三或周四见。',
    '无需选择 PDF 或 Word。',
    'Please reply.\nOn Friday, Mia wrote:\nPick PDF or Word.',
  ]){
    const r=checkCard({action:'reply',title:'Respond',choices:[]},{subject:'Formats',text})
    assert.ok('card' in r&&r.card)
    assert.deepEqual(r.card.blocks,[])
  }
  const original=mail('a@b.com','Would you like PDF or Word?')
  const result=checkCard({action:'reply',title:'Format',choices:['PDF 版本','Word 版本']},original)
  assert.ok('card' in result&&result.card)
  assert.deepEqual(cardSpec({...original,kind:'action',plan:result.card})?.answers?.map(a=>a.label),['PDF 版本','Word 版本'])
})

test('A task-free message can retain a paraphrased synopsis, independently of action fields',()=>{
  const email={subject:'Weekly status',text:'Thank you for your application. We have received it. We will decide on Friday.'}
  const wire={action:'none',title:'',summary:'Application received. Decision due Friday.'}
  assert.deepEqual(checkCard(wire,email),{card:null,summary:wire.summary})
  for(const summary of ['申请已收，周五预计出结果。','预计周 5 有答复。',email.subject,email.text]){
    assert.deepEqual(checkCard({...wire,summary},email),{card:null,summary})
  }
  assert.deepEqual(checkCard({...wire,summary:42},email),{card:null})
})

test('Local key points skip greetings, signatures, footer links and obsolete quoted mail',()=>{
  const text='你好，\n感谢你一直以来的支持。\n评审已改到周四 15:30，在 302 会议室集合。请在明天中午前回复。\n\n谢谢！\n发件人：上封邮件\n周三 14:00 集合。'
  const l=mail('team@co.example',text)
  assert.match(summaryOf(l),/周四 15:30/)
  assert.match(summaryOf(l),/明天/)
  assert.doesNotMatch(summaryOf(l),/你好|感谢|周三|发件人/)
  assert.equal(l.text,text)
  const news=mail('news@site.example','View in browser https://x.example/tracking\nHello reader,\nWelcome back!\nThe project report now flags delays and unassigned tasks.\nUnsubscribe https://x.example/u')
  assert.match(summaryOf(news),/flags delays/)
  assert.doesNotMatch(summaryOf(news),/browser|reader|https|Unsubscribe|Welcome/)
  assert.equal(latestText('Reply\n\nOn Monday, Jo wrote:\n> Old'), 'Reply')
  for(const start of ['\t> Previous','- - Original Message - -','差出人：someone','-- \r','---------- Forwarded message ---------']){
    assert.equal(excerpt({subject:'Reply',text:'Thanks\n'+start+'\nquoted history'})?.text,'Thanks')
  }
})

test('A line in the list says what matters even without an assistant, and never repeats the subject or a long address',()=>{
  const l=mail('events@example.org','小王你好，想跟你同步一下，我们把产品评审的时间从周三上午改到了周四下午 2 点。由于项目排期紧张，麻烦你明天下午五点前确认是否参加，谢谢！')
  assert.match(ownGist(l),/从周三上午改到周四下午 2 点/)
  assert.equal(ownGist({...l,summary:'Written by the assistant'}),'')
  assert.equal(ownGist(mail('a@b.example','Update')),'')
  const long='https://shop.example/track/'+'a1b2c3'.repeat(40)
  assert.doesNotMatch(ownGist(mail('ship@shop.example','Your parcel left Osaka on Friday '+long)),/a1b2c3a1b2c3/)
  const wait=mail('finance@example.org','您好，您的申请尚未通过审核。我们会在 3 个工作日内通知您审核结果，无需重复申请。')
  assert.equal(summaryOf(wait),'申请尚未通过审核。3 个工作日内通知审核结果，无需重复申请。')
})

test('One request saves the summary even for a digest. Sent copies stay out of the queue',async()=>{
  const status=mail('ops@sample.example','The deployment has been postponed until Monday.')
  const question=mail('team@sample.example','The trip moved to Friday. Can you join?')
  const news=mail('news@sample.example','Newsletter: new event on Tuesday.')
  const sent={...status,id:'sent',folder:'sent' as const}
  let box:Inbox={letters:[status,question,news,sent],drafts:[]}
  let calls=0
  const queue=createPreparationQueue({
    read:()=>box,write:next=>{box=next},progress:()=>{},cancel:()=>{},pause:()=>assert.fail('Unexpected pause'),
    prepare:async letter=>{
      calls++
      return checkCard(letter.text.includes('trip')?
        {action:'reply',title:'Confirm attendance',summary:'Trip moved to Friday.'}:
        {action:'none',title:'',summary:letter.text.includes('Tuesday')?'Tuesday event.':'Deployment delayed until Monday.'},letter)
    },
  })
  queue.start()
  await new Promise<void>(done=>setImmediate(done))
  queue.sync()
  await new Promise<void>(done=>setImmediate(done))
  queue.stop()
  assert.equal(calls,3)
  assert.equal(box.letters[0].reviewed,'none')
  assert.equal(summaryOf(box.letters[0]),'Deployment delayed until Monday.')
  assert.equal(box.letters[1].summary,'Trip moved to Friday.')
  assert.equal(box.letters[2].kind,'newsletter')
  assert.equal(summaryOf(box.letters[2]),'Tuesday event.')
  assert.equal(box.letters[2].reviewed,'none')
  assert.equal(box.letters[3],sent)
})

test('Subscriptions are kept apart by list and receiving mailbox, and stay off Today',()=>{
  const newsletter=mail('news@anthropic.com','Newsletter\nNew workspace roles are available.')
  const items=[newsletter,{...newsletter,id:'2',time:5,text:'Faster search is now available.'},
    {...newsletter,id:'3',listId:'other'},{...newsletter,id:'4',accountId:'other'},
    {...newsletter,id:'5',folder:'trash' as const}]
  const box={letters:items,drafts:[]},groups=subscriptions(box)
  assert.equal(groups.length,3)
  assert.deepEqual(groups[0].letters.map(l=>l.id),['2',newsletter.id])
  assert.deepEqual(issues(box).map(l=>l.id).sort(),['2','3','4'])
  assert.deepEqual(tasksOn(items,10),[])
})

test('Known mail domains group organizations, unrelated names, public mailboxes and hosted newsletters stay separate',()=>{
  for(const address of ['billing@anthropic.com','help@claude.ai','hello@email.claude.com','a@News.Anthropic.Com'])assert.equal(brandOf(address)?.stamp,'claude')
  assert.equal(keyOf('news@mail.openai.com'),keyOf('support@chatgpt.com'))
  assert.equal(brandOf('news@email.openai.com')?.stamp,'openai')
  for(const deceptive of ['help@notopenai.com','a@openai.com.thief.example','b@claude.ai.bad.com','Claude','a@bad..openai.com','a@anthropic.com@evil.com'])assert.equal(brandOf(deceptive),undefined)
  for(const host of ['gmail.com','outlook.com','icloud.com','substack.com','medium.com','studio.example']){
    assert.notEqual(keyOf('a@'+host),keyOf('b@'+host))
  }
  const original=mail('first@studio.example','Please confirm.')
  const second=mail('other@studio.example','Thanks!')
  const before=structuredClone([original,second])
  const empty=[{...second,id:'unknown',address:''},{...second,id:'trash',folder:'trash' as const}]
  const groups=conversations([original,second,...empty])
  assert.equal(groups.length,2)
  const merged=mergeMany(undefined,groups[0],[groups[1]])
  const together=conversations([original,second],merged)
  assert.equal(together.length,1)
  for(const address of [original.address,second.address]){
    const book=splitContact(merged,together[0],address)
    assert.equal(conversations([original,second],book).length,2)
  }
  assert.deepEqual([original,second],before)
  assert.notEqual(sourceKey(original),sourceKey(second))
})

test('An archived issue does not offer another automatic request after a newer receipt',()=>{
  const base=mail('news@site.example','Newsletter')
  const old={...base,folder:'archive' as const,unsubscribe:{url:'https://site.example/u',source:new Uint8Array([1]),oneClick:true}}
  assert.ok(subscriptionGroups([old],[],true)[0].request)
  for(const unsubscribeStatus of ['submitted','unknown'] as const){
    const receipt={...base,id:'newer',time:4,unsubscribeStatus}
    const group=subscriptionGroups([old,receipt],[],true)[0]
    assert.equal(group.request,undefined)
    assert.equal(group.letter,receipt)
    assert.ok(subscriptionGroups([old,receipt,{...old,id:'new issue',time:8}],[],true)[0].request)
  }
})

test('Explicit import identity and sent aliases preserve the right side and the intended sender across mailboxes',async()=>{
  const source=['From: Me <Alias@home.example>','To: Dev <dev@anthropic.com>','Cc: support@claude.ai',
    'Bcc: extra@private.example','Subject: Status','Message-ID: <abc@home.example>','','Can we use the new feature?'].join('\r\n')
  const parsed=await parseRaw(source)
  assert.equal(importDirection(parsed,'me@home.example'),parsed)
  assert.equal(importDirection(parsed,''),parsed)
  const sent=importDirection(parsed,'me@home.example, alias@home.example')
  assert.equal(sent.folder,'sent')
  assert.equal(sent.kind,'read')
  assert.deepEqual(parties(sent),['dev@anthropic.com','support@claude.ai'])
  assert.equal(conversations([sent]).length,1)
  assert.equal(answerRoute(sent,conversations([sent])[0]).to,'dev@anthropic.com')
  assert.equal(sent.bcc,undefined)
  const account={...setupFor(userA),id:'a',paused:false,aliases:[{id:'alias',name:'',email:'alias@home.example'}]}
  assert.equal(senderFor(makeDraft(sent),sent,[account])?.id,'alias')
  const remote={...sent,accountId:'a',remote:{sent:true,validity:'1',uid:5}}
  const draft=makeDraft(remote)
  assert.equal(draft.accountId,undefined)
  assert.equal(senderFor(draft,remote,[account])?.id,'alias')
  assert.equal(senderFor(draft,remote,[{...account,aliases:[]}]),undefined)
  assert.equal(senderFor(draft,remote,[{...account,id:'elsewhere'}]),undefined)
})

test('A conversation runs in order across subjects and folders. Mail to several people never becomes a group answer',()=>{
  const shop=conversations(demoInbox().letters,demoInbox().contacts).find(g=>g.addresses.includes('print@qinglan.example'))!
  assert.ok(shop.addresses.length>1&&shop.letters.length>2)
  assert.deepEqual(shop.letters.map(l=>l.time),shop.letters.map(l=>l.time).sort((a,b)=>a-b))
  const last=shop.letters.findLast(l=>l.folder!=='sent')!
  assert.deepEqual(answerRoute(last,shop),{to:undefined,elsewhere:undefined,deaf:false})
  assert.equal(answerRoute({...last,replyTo:'updates@elsewhere.example'},shop).elsewhere,'updates@elsewhere.example')
  const groupMail={...last,folder:'sent' as const,to:'a@claude.ai, b@anthropic.com',cc:'a@elsewhere.com',bcc:'secret@friend.com'}
  const grouped=conversations([groupMail])
  assert.equal(grouped.length,2)
  assert.equal(grouped[0].letters.length,1)
  assert.ok(!parties(groupMail).includes('secret@friend.com'))
  for(const g of grouped)assert.ok(g.addresses.includes(answerRoute(groupMail,g).to!))
  assert.equal(answerRoute({...last,address:'noreply@qinglan.example'},shop).deaf,true)
})

test('Read-only IMAP Sent discovery, separate cursors, duplicate UIDs, attachment routing and no phantom inbox notices', {timeout:15000},async t=>{
  const f=await loopback(true)
  t.after(()=>f.close())
  const target='support@claude.ai'
  const sent=(uid:number)=>message(uid,target,'Other subject','Thanks for your help.').replace('Nina Park <nina@design.example>','User <'+userA+'>')
    .replace('Subject: ',(uid===7?'In-Reply-To: <before@design.example>\r\n':'')+'Subject: ')
  f.sentBoxes.set(userA,Array.from({length:53},(_,i)=>({uid:i+1,source:sent(i+1)})))
  const saved:string[]=[]
  const events:unknown[]=[]
  const wire=mailTransport(async name=>{saved.push(name);return true},f.settings,event=>events.push(event))
  const {api}=await createMailbox({read:async()=>[],write:async()=>{}},wire)
  const account=(await api.save(setupFor(userA))).data![0]
  const id=account.id
  t.after(()=>wire.release?.(id))
  const initial=(await api.sync(id)).data!
  const first=await api.sync(id,undefined,false,true)
  assert.ok(first.data,first.error+' '+f.commands.slice(-10).join(','))
  assert.equal(first.data.letters.length,50)
  const l=first.data.letters.find(l=>l.remote?.uid===7)!
  assert.equal(l.address,userA)
  assert.equal(l.to,target)
  assert.equal(l.folder,'sent')
  assert.equal(l.kind,'read')
  assert.equal(l.remote?.sent,true)
  assert.deepEqual(l.threadRefs,['<before@design.example>'])
  assert.equal(l.replyTargets,undefined)
  assert.notEqual(l.id,initial.letters.find(l=>l.remote?.uid===7)?.id)
  assert.notEqual(first.data.cursor.validity,initial.cursor.validity)
  const query={accountId:id,sent:true,validity:first.data.cursor.validity,uids:[7]}
  const previous=f.commands.length
  const restored=await api.threadInfo!(query)
  assert.deepEqual(restored.data,[{uid:7,threadId:null,refs:['<before@design.example>']}])
  const upgrade=f.commands.slice(previous)
  assert.ok(upgrade.some(line=>line.includes('HEADER.FIELDS')))
  assert.ok(!upgrade.some(line=>line.includes('BODY.PEEK[]')))
  assert.equal((await api.threadInfo!({...query,validity:initial.cursor.validity})).error,'incoming')
  assert.equal((await api.threadInfo!({...query,uids:[-1]})).error,'invalid')
  assert.equal((await api.threadInfo!({...query,uids:Array(101).fill(7)})).error,'invalid')
  const inbox=mergePage({letters:[],drafts:[]},id,initial,123)
  const combined=mergeSentPage(inbox,id,first.data)
  assert.deepEqual(combined.cursors,inbox.cursors)
  const earlier=(await api.sync(id,combined.sentCursors![id],true,true)).data!
  assert.equal(earlier.letters.length,3)
  const full=mergeSentPage(combined,id,earlier)
  assert.equal(full.letters.length,55)
  assert.equal(full.sentCursors![id].before,undefined)
  assert.equal(mergeSentPage(full,id,earlier),full)
  assert.equal((await api.sync(id,full.sentCursors![id],false,true)).data?.letters.length,0)
  const file={accountId:id,uid:7,validity:first.data.cursor.validity,index:0}
  assert.equal((await api.download(file)).error,'file')
  assert.equal((await api.download({...file,sent:true})).data,true)
  assert.deepEqual(saved,['notes.txt'])
  assert.deepEqual(events,[])
  assert.equal(withoutAccount(full,id).letters.length,0)
  assert.ok(!f.commands.some(c=>/^(?:SELECT|APPEND|STORE|EXPUNGE|UID STORE)\b/.test(c)))
  assert.ok(f.commands.some(c=>c.includes('EXAMINE "Outbox Archive"')))
  f.sentBoxes.delete(userA)
  assert.equal((await api.sync(id,undefined,false,true)).error,'unavailable')
  assert.equal((await api.sync(id,initial.cursor)).data?.letters.length,0)
})

test('A server copy of an SMTP receipt is deduplicated in either arrival order, while distinct bodies survive',()=>{
  const sender={id:'work',email:'me@work.example',name:'Me'}
  const draft={...makeDraft(),to:'contact@work.example',subject:'Intro',text:'Hello'}
  const receipt={messageId:'<u@work.example>',time:10}
  const empty={letters:[],drafts:[draft]}
  const saved=recordDelivery(empty,draft,sender,receipt)
  const remote:Letter={...saved.letters[0],id:'remote',remote:{uid:3,validity:'1',sent:true}}
  const page={letters:[remote],cursor:{high:3,validity:'1'}}
  const first=mergeSentPage(saved,'work',page)
  const second=recordDelivery(mergeSentPage(empty,'work',page),draft,sender,receipt)
  for(const state of [first,second])assert.deepEqual(state.letters,saved.letters)
  assert.equal(mergeSentPage(saved,'work',{...page,letters:[{...remote,text:'Changed'}]}).letters.length,2)
})
