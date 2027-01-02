import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import test from 'node:test'
import pkg from '../package.json' with {type:'json'}
import {connectionOptions} from '../server/imap.ts'
import {analyze} from '../src/parse.ts'
import {createPreparationQueue} from '../src/prepareQueue.ts'
import {createMailbox,type MailTransport} from '../desktop/mail/service.ts'
import {newAccount,cursorOf,epoch,validateDelivery,MailFailure,type StoredAccount} from '../desktop/mail/settings.ts'
import {imapOptions,smtpOptions} from '../desktop/mail/transport.ts'
import {mergePage,recordDelivery,withoutAccount,senderFor,detectService,type MailSetup,type MailPage} from '../src/mailAccounts.ts'
import {makeDraft,matchMail,type Inbox,type Letter} from '../src/model.ts'
import {snoozed} from '../src/lists.ts'
import {onToday} from './helpers.ts'

const sample:MailSetup={email:'kai@studio.example',name:'Kai',imapHost:'imap.studio.example',imapPort:993,
  smtpHost:'smtp.studio.example',smtpPort:465,login:'',smtpLogin:'',password:'fixture-only'}
const alt={...sample,email:'mai@work.example',login:'mai',smtpLogin:'outbox',smtpPassword:'second-fixture'}
const body={id:'draft-1',accountId:'a',to:'person@to.example',subject:'Hello',text:'Hi'}
const wire:MailTransport={
  verify:async()=>{},read:async()=>({letters:[],cursor:{high:0,validity:'1'}}),
  deliver:async()=>({messageId:'<a@example.test>',time:50}),download:async()=>true,
}
function store(){
  let saved:StoredAccount[]=[]
  return {read:async()=>structuredClone(saved),write:async (v:StoredAccount[])=>{saved=structuredClone(v)}}
}
function page(accountId:string,uid:number,time:number,validity='7'):MailPage {
  const letter:Letter={id:accountId+validity+'-'+uid,accountId,remote:{validity,uid},messageId:'<id@messages.example>',
    address:'someone@company.example',from:'Mia',subject:'Meeting',text:'Can you join?',folder:'inbox',time,kind:'reply'}
  return {cursor:{validity,high:uid},letters:[letter]}
}

test('Desktop and web IMAP clients and release files use the project version',()=>{
  const lock=JSON.parse(readFileSync(new URL('../package-lock.json',import.meta.url),'utf8'))
  assert.equal(lock.version,pkg.version)
  assert.equal(lock.packages[''].version,pkg.version)
  const guide=readFileSync(new URL('../release/Quick start.txt',import.meta.url),'utf8')
  assert.equal(guide.split(/\r?\n/,1)[0],`${pkg.productName} ${pkg.version} · Windows`)
  for(const file of ['README.md','README.zh-CN.md','docs/guide.md']){
    const readme=readFileSync(new URL('../'+file,import.meta.url),'utf8')
    const links=readme.match(/https:\/\/github\.com\/bycht\/tako-mail\/releases\/[^"\s)]+/g)
    assert.ok(links?.every(link=>link.endsWith('/tag/v'+pkg.version)),file)
    if(file==='docs/guide.md')continue
    const badge=readme.split('\n').find(line=>line.includes('href="./package.json"'))
    assert.ok(badge?.includes(`-${pkg.version}-`) && badge.includes(` ${pkg.version}"`),file)
  }
  assert.equal(imapOptions(newAccount(sample,'a')).clientInfo?.version,pkg.version)
  assert.equal(connectionOptions({email:'fixture@gmail.com',code:'fixture'}).clientInfo?.version,pkg.version)
})

test('Domain settings require secure mail transports, validate identity and block header injection',()=>{
  assert.equal(detectService('a@web.example'),'custom')
  assert.equal(detectService('a@Gmail.com'),'gmail')
  const a=newAccount(sample,'a')
  assert.equal(a.login,sample.email)
  assert.equal(a.smtpLogin,sample.email)
  assert.equal(imapOptions(a).secure,true)
  assert.equal(imapOptions(a).tls?.rejectUnauthorized,true)
  assert.equal(smtpOptions(a).secure,true)
  assert.equal(smtpOptions(a).disableFileAccess,true)
  assert.equal(smtpOptions(a).disableUrlAccess,true)
  const other=newAccount({...alt,imapPort:143,smtpPort:587},'b')
  assert.equal(imapOptions(other).doSTARTTLS,true)
  assert.equal(smtpOptions(other).requireTLS,true)
  assert.equal(smtpOptions(other).tls.rejectUnauthorized,true)
  assert.equal(smtpOptions(other).auth.user,'outbox')
  assert.equal(smtpOptions(other).auth.pass,alt.smtpPassword)
  for(const invalid of [{email:'x'}, {imapHost:'https://mail.example/'},{imapHost:'localhost'},{smtpHost:'127.0.0.1'},
    {smtpHost:'box:pass@www.example'},{smtpPort:25},{imapPort:80},{imapHost:'imap.\r\nexample'},{name:'Jane\nBcc: x@y.example'},{password:''}]){
    assert.throws(()=>newAccount({...sample,...invalid} as MailSetup,'bad'),MailFailure)
  }
  for(const invalid of [{to:'a@b.example, invalid'},{subject:'Hi\r\nBcc: v@test.example'},{text:''},{inReplyTo:'<x>\n'},
    {files:[{name:'C:/abc',bytes:new Uint8Array()}]},{files:[{name:'abc',bytes:new Uint8Array(16*1024*1024)}]}]){
    assert.throws(()=>validateDelivery({...body,...invalid}),MailFailure)
  }
})
test('Gmail app passwords accept pasted groups without changing other providers’ passwords',()=>{
  const password='abcd efgh\u00a0ijkl\u202fmnop '
  const gmail=newAccount({...sample,imapHost:'imap.gmail.com',smtpHost:'smtp.gmail.com',password},'a')
  assert.equal(imapOptions(gmail).auth?.pass,'abcdefghijklmnop')
  assert.equal(smtpOptions(gmail).auth.pass,'abcdefghijklmnop')
  const other=newAccount({...sample,password},'b')
  assert.equal(imapOptions(other).auth?.pass,password)
  assert.equal(smtpOptions(other).auth.pass,password)
})
test('Accounts survive restart. A failed verification or vault write cannot replace the last good settings.',async()=>{
  const storage=store()
  const {api}=await createMailbox(storage,{...wire,verify:async a=>{if(a.password==='bad')throw new MailFailure('smtpLogin')}})
  const first=(await api.save(sample)).data![0]
  assert.ok(!('password' in first))
  assert.equal((await api.save({...sample,email:'KAI@studio.example'})).error,'duplicate')
  assert.equal((await api.save({...sample,id:first.id,password:'bad'})).error,'smtpLogin')
  assert.equal((await storage.read())[0].password,sample.password)
  const second=(await api.save(alt)).data![1]
  assert.ok(!('smtpPassword' in second))
  await api.change(second.id,'default')
  const reopened=(await createMailbox(storage,wire)).api
  assert.equal((await reopened.list()).data?.[0].email,alt.email)
  assert.equal((await reopened.change(second.id,'pause')).data?.[0].paused,true)
  assert.equal((await reopened.sync(second.id)).error,'account')
  assert.equal((await reopened.send({...body,accountId:second.id})).error,'account')
  await reopened.change(second.id,'resume')
  assert.ok((await reopened.sync(second.id)).data)
  assert.deepEqual((await reopened.change(second.id,'remove')).data,[first])
  assert.equal((await storage.read()).length,1)
  const failed=(await createMailbox({...storage,write:async()=>{throw new Error('denied')}},wire)).api
  assert.equal((await failed.save(alt)).error,'storage')
  assert.deepEqual((await failed.list()).data,[first])
  const locked=(await createMailbox({...storage,read:async()=>{throw Error('corrupt')}},wire)).api
  assert.equal((await locked.list()).error,'storage')
  assert.equal((await locked.save(alt)).error,'storage')
})
test('Unified inbox keeps identical deliveries separate by account, respects snooze, draft and reply identity',()=>{
  const a=newAccount(sample,'a'),b=newAccount(alt,'b')
  const empty:Inbox={letters:[],drafts:[]}
  const one=mergePage(empty,'a',page('a',3,100),500)
  one.letters[0].later=800
  const joined=mergePage(one,'b',page('b',3,200),520)
  assert.equal(joined.letters.length,2)
  assert.deepEqual(joined.letters.map(l=>l.accountId).sort(),['a','b'])
  assert.deepEqual(joined.letters.filter(l=>snoozed(l,600)).map(l=>l.accountId),['a'])
  assert.deepEqual(onToday(joined.letters,600),[joined.letters.find(l=>l.accountId==='b')!.id])
  assert.equal(joined.letters.filter(l=>matchMail(l,'meeting')).length,2)
  assert.equal(mergePage(joined,'a',page('a',3,100),700),joined)
  const [original]=one.letters
  const reply={...makeDraft(original),text:'I will attend'}
  assert.equal(senderFor(reply,original,[b,a]),a)
  assert.equal(senderFor(reply,original,[b]),undefined)
  assert.equal(senderFor(reply,original,[b,{...a,paused:true}]),undefined)
  assert.equal(senderFor({...reply,accountId:'b'},original,[a,b]),b)
  assert.equal(senderFor(makeDraft(),undefined,[b,a]),b)
  const moved=mergePage({...joined,drafts:[reply]},'a',page('a',11,100,'20'),600)
  assert.equal(moved.letters.length,2)
  assert.equal(moved.letters.find(l=>l.id===original.id)?.remote?.uid,11)
  const sent=recordDelivery(moved,reply,a,{messageId:'<reply@a.example>',time:720})
  assert.equal(sent.drafts.length,0)
  assert.equal(sent.letters[0].address,a.email)
  assert.equal(sent.letters[0].reference,original.id)
  assert.equal(sent.letters.find(l=>l.id===original.id)?.result,'Replied')
  assert.ok(!sent.letters.find(l=>l.accountId==='b')?.result)
  const disconnected=withoutAccount(moved,'a')
  assert.equal(disconnected.letters.length,1)
  assert.equal(disconnected.letters[0].accountId,'b')
  assert.ok(!disconnected.cursors?.a)
  assert.equal(disconnected.drafts[0].text,reply.text)
  assert.equal(senderFor(disconnected.drafts[0],undefined,[b]),undefined)
})
test('Cancellation blocks an unfinished setup and removal cancels an in-flight sync',async()=>{
  const waiting=Promise.withResolvers<void>()
  const started=Promise.withResolvers<void>()
  const {api}=await createMailbox(store(),{...wire,verify:async()=>waiting.promise,
    read:async(_a,_cursor,_older,signal)=>{started.resolve();return new Promise((_resolve,reject)=>signal.addEventListener('abort',()=>reject(signal.reason)))}})
  const connecting=api.save(sample)
  api.cancel()
  waiting.resolve()
  assert.equal((await connecting).error,'cancelled')
  assert.deepEqual((await api.list()).data,[])
  const id=(await api.save(sample)).data![0].id
  const receiving=api.sync(id)
  await started.promise
  await api.change(id,'remove')
  assert.equal((await receiving).error,'cancelled')
})
test('Sending uses only the stored address and suppresses repeated submissions',async()=>{
  const deliveries:string[]=[]
  const {api}=await createMailbox(store(),{...wire,deliver:async(a,letter)=>{
    deliveries.push(a.email)
    assert.ok(!('from' in letter))
    return {messageId:'<reply@example.test>',time:680}
  }})
  const id=(await api.save(sample)).data![0].id
  const candidate={...body,accountId:id,from:'spoof@address.example'}
  const results=await Promise.all([api.send(candidate),api.send(candidate)])
  assert.equal(results[1].error,'busy')
  assert.deepEqual((await api.send(candidate)).data,results[0].data)
  assert.deepEqual(deliveries,[sample.email])
})

test('Shared mail keeps one action and both delivery routes, even after a disconnect',()=>{
  const source=(account:string,digest='content-1')=>{
    const data=page(account,8,200)
    data.letters[0].contentDigest=digest
    return data
  }
  const empty={letters:[],drafts:[]}
  const one=mergePage(empty,'a',source('a'),400)
  one.letters[0].later=800
  const joined=mergePage(one,'b',source('b'),410)
  assert.equal(joined.letters.length,1)
  assert.equal(joined.letters[0].copies?.[0].accountId,'b')
  assert.equal(mergePage(joined,'b',source('b'),420),joined)
  const keep=withoutAccount(joined,'a')
  assert.equal(keep.letters.length,1)
  assert.equal(keep.letters[0].accountId,'b')
  assert.equal(keep.letters[0].later,800)
  assert.equal(keep.letters[0].id,one.letters[0].id)
  assert.equal(withoutAccount(keep,'b').letters.length,0)
  assert.equal(withoutAccount(joined,'b').letters[0].copies?.length,0)
  assert.equal(mergePage(one,'b',source('b','other attachment'),420).letters.length,2)
})
test('Initial sync and earlier pages do not spend AI credit. A new delivery runs once in the background.',async()=>{
  let box=mergePage({letters:[],drafts:[]},'a',page('a',10,99),100)
  const earlier=page('a',1,25)
  earlier.letters[0].messageId='<earlier@example.test>'
  earlier.cursor.high=10
  box=mergePage(box,'a',earlier,200,true)
  const calls:string[]=[]
  const queue=createPreparationQueue({
    read:()=>box,write:next=>{box=next},prepare:async req=>{calls.push(req.subject);return {card:null}},
    cancel:()=>{},progress:()=>{},pause:()=>assert.fail('unexpected pause'),
  })
  queue.start()
  await Promise.resolve()
  assert.equal(calls.length,0)
  const fresh=page('a',11,150)
  fresh.letters[0].subject='New request'
  fresh.letters[0].messageId='<new@example.test>'
  box=mergePage(box,'a',fresh,300)
  queue.sync();queue.sync()
  await new Promise(resolve=>setImmediate(resolve))
  assert.deepEqual(calls,['New request'])
  assert.equal(box.letters[0].reviewed,'none')
  queue.stop()
})

test('Moving an address to a different server invalidates its UID cursor, but a password rotation keeps it',async()=>{
  const storage=store()
  const {api}=await createMailbox(storage,wire)
  const {id}=(await api.save(sample)).data![0]
  await api.change(id,'pause')
  const newHost={...sample,id,imapHost:'mail.other.example'}
  const change=await api.save(newHost)
  const account=(await storage.read())[0]
  assert.ok(account.namespace)
  assert.equal(change.data![0].paused,true)
  assert.equal('namespace' in change.data![0],false)
  const validity=epoch(17n,account.namespace)
  assert.notEqual(validity,'17')
  assert.deepEqual(cursorOf({validity,high:9}),{validity,high:9,before:undefined})
  assert.throws(()=>cursorOf({validity:'bad_17',high:1}),MailFailure)
  assert.throws(()=>cursorOf({validity:epoch(6553600000n,account.namespace),high:1}),MailFailure)
  const reopened=(await createMailbox(storage,wire)).api
  await reopened.save({...newHost,password:'new-fixture'})
  assert.equal((await storage.read())[0].namespace,account.namespace)
  await reopened.save({...newHost,login:'another-inbox'})
  assert.notEqual((await storage.read())[0].namespace,account.namespace)
})

test('Local actions recognize a dated Chinese response request and respect no-reply notices',()=>{
  assert.equal(analyze({subject:'周五的评审',text:'请明天之前回复周五的评审时间。'}).kind,'reply')
  assert.equal(analyze({subject:'周五的评审',text:'时间已更新，请勿直接回复。'}).kind,'read')
})
