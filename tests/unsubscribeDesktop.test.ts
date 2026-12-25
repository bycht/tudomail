import assert from 'node:assert/strict'
import test from 'node:test'
import { createUnsubscriber } from '../desktop/mail/unsubscribe.ts'
import { createMailbox } from '../desktop/mail/service.ts'
import { mailTransport } from '../desktop/mail/transport.ts'
import { MailFailure } from '../desktop/mail/settings.ts'
import { loopback, setupFor, userA } from './mailFixture.ts'

const url='https://news.example.com/opt-out?token=1'
const raw=Buffer.from('synthetic')
const remote={accountId:'demo',validity:'89',uid:12}

test('One click waits for a read in progress. UID mismatch or a paused account cannot authorize a POST',async t=>{
  const fixture=await loopback()
  t.after(()=>fixture.close())
  const wire=mailTransport(async()=>false,fixture.settings)
  const {api,isSending,close}=await createMailbox({read:async()=>[],write:async()=>{}},wire)
  t.after(close)
  const setup=await api.save(setupFor(userA))
  assert.ok(setup.data)
  const accountId=setup.data[0].id
  const target={accountId,validity:'89',uid:7}
  const syncing=api.sync(accountId)
  const click=api.unsubscribe({url,remote:target})
  assert.ok(isSending())
  assert.equal((await api.unsubscribe({url,remote:target})).error,'busy')
  assert.ok((await syncing).data)
  assert.deepEqual(await click,{data:'manual'})
  assert.ok(!isSending())
  assert.ok(fixture.commands.some(row=>row.includes('UID FETCH 7 ')&&row.includes('BODY.PEEK[]')))
  assert.equal((await api.unsubscribe({url,remote:{...target,validity:'90'}})).error,'file')
  assert.equal((await api.unsubscribe({url,remote:{...target,uid:0}})).error,'invalid')
  await api.change(accountId,'pause')
  assert.equal((await api.unsubscribe({url,remote:target})).error,'account')
  assert.equal(fixture.deliveries.length,0)
})

test('A signed URL cannot be replaced by the renderer and requests are never replayed after an ambiguous outcome',async()=>{
  for(const status of ['submitted','unknown','failed'] as const){
    const posted:string[]=[]
    const worker=createUnsubscriber(async source=>{assert.deepEqual(source,remote);return raw},
      async (source,expected)=>source.equals(raw)&&expected===url,async link=>{posted.push(link);return status})
    assert.equal(await worker.submit({url,raw:Buffer.from('changed')}),'manual')
    assert.equal(await worker.submit({url:url+'2',remote}),'manual')
    await assert.rejects(worker.submit({url:'http://news.example.com/',raw}),MailFailure)
    await assert.rejects(worker.submit({url,raw:new Uint8Array(8*1024*1024+1)}),MailFailure)
    assert.equal(await worker.submit({url,remote}),status)
    assert.equal(await worker.submit({url,raw}),status)
    assert.deepEqual(posted,status==='failed'?[url,url]:[url])
  }
})
