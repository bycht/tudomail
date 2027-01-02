import assert from 'node:assert/strict'
import test from 'node:test'
import {createMailbox} from '../desktop/mail/service.ts'
import {mailTransport} from '../desktop/mail/transport.ts'
import {fetchBody,sourceLimit} from '../desktop/mail/receive.ts'
import {loopback,message,setupFor,userA} from './mailFixture.ts'

test('An older message can recover the same display body as a new sync, without exposing MIME or writing flags', {timeout:15000},async t=>{
  const fixture=await loopback(true)
  t.after(()=>fixture.close())
  const rich=(label:string)=>message(3,userA,'Test','<p><strong>'+label+'</strong></p>').replace('text/plain; charset','text/html; charset')
  fixture.boxes.get(userA)![0].source=rich('Inbox copy')
  fixture.sentBoxes.set(userA,[{uid:3,source:rich('Sent copy')}])
  const box=await createMailbox({read:async()=>[],write:async()=>{}},mailTransport(async()=>false,fixture.settings,()=>{}))
  t.after(()=>box.close())
  const {api}=box
  const accountId=(await api.save(setupFor(userA))).data![0].id
  const inbox=(await api.sync(accountId)).data!
  const sent=(await api.sync(accountId,undefined,false,true)).data!
  const incoming={accountId,uid:3,validity:inbox.cursor.validity}
  const outgoing={accountId,uid:3,validity:sent.cursor.validity,sent:true}
  const start=fixture.commands.length
  // Sent can acquire the same account as soon as Inbox releases it.
  const [refresh,history,recovered]=await Promise.all([
    api.sync(accountId,inbox.cursor),api.sync(accountId,sent.cursor,false,true),api.readBody!(incoming),
  ])
  assert.ok(refresh.data)
  assert.ok(history.data)
  assert.ok(recovered.data,recovered.error)
  assert.deepEqual(recovered.data,inbox.letters.find(l=>l.remote?.uid===3)?.bodyHtml)
  assert.match(JSON.stringify(recovered.data),/Inbox copy/)
  assert.doesNotMatch(JSON.stringify(recovered.data),/Sample notes|MIME-Version|notes\.txt/)
  const restored=await api.readBody!(outgoing)
  assert.ok(restored.data,restored.error)
  assert.deepEqual(restored.data,sent.letters[0].bodyHtml)
  assert.match(JSON.stringify(restored.data),/Sent copy/)
  assert.equal((await api.readBody!({...incoming,uid:7})).data,null)
  const commands=fixture.commands.slice(start)
  assert.ok(commands.some(line=>line.startsWith('UID FETCH 3 ')&&line.includes('BODY.PEEK[]')))
  assert.ok(!commands.some(line=>/^(SELECT|APPEND|STORE|EXPUNGE|UID STORE)\b/.test(line)))
  const beforeInvalid=fixture.commands.length
  assert.equal((await api.readBody!({...incoming,uid:0})).error,'invalid')
  assert.equal((await api.readBody!({...incoming,validity:'*'})).error,'invalid')
  assert.equal((await api.readBody!({...incoming,sent:'true' as unknown as boolean})).error,'invalid')
  assert.equal((await api.readBody!({...incoming,accountId:'absent'})).error,'account')
  assert.equal(fixture.commands.length,beforeInvalid)
  assert.ok((await api.readBody!({...outgoing,validity:incoming.validity})).error)
  assert.ok(!fixture.commands.slice(beforeInvalid).some(line=>line.includes('BODY.PEEK[]')))
  assert.ok((await api.change(accountId,'pause')).data)
  assert.equal((await api.readBody!(incoming)).error,'account')
})

test('A queued body read times out without cancelling sync and cannot follow a changed account',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const gate=Promise.withResolvers<void>()
  let bodies=0
  const box=await createMailbox({read:async()=>[],write:async()=>{}},{
    verify:async()=>{},
    read:async()=>{await gate.promise;return {letters:[],cursor:{validity:'42',high:3}}},
    readBody:async()=>{bodies++;return null},
    deliver:async()=>{throw Error('unexpected send')},
    download:async()=>false,
  })
  t.after(()=>box.close())
  const {api}=box
  const accountId=(await api.save(setupFor(userA))).data![0].id
  const input={accountId,validity:'42',uid:3}
  const refresh=api.sync(accountId)
  const expired=api.readBody!(input)
  t.mock.timers.tick(30_000)
  assert.equal((await expired).error,'busy')
  const pending=api.readBody!(input)
  assert.ok((await api.save({...setupFor(userA),id:accountId,imapHost:'replacement.breeze.test'})).data)
  gate.resolve()
  assert.equal((await refresh).error,'cancelled')
  assert.equal((await pending).error,'account')
  assert.equal(bodies,0)
})

test('Body recovery checks the returned UID and source size before parsing',async()=>{
  const input={accountId:'one',uid:3,validity:'42'}
  for(const [uid,length,reason] of [[4,100,'gone'],[3,0,'file'],[3,sourceLimit+1,'file']] as const){
    const client={fetchOne:async()=>({uid,source:{length}})} as unknown as Parameters<typeof fetchBody>[0]
    await assert.rejects(fetchBody(client,input.validity,input),{reason})
  }
})
