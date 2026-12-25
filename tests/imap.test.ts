import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { connectionOptions, MailError, readRecent, type MailboxReader } from '../server/imap.ts'
import { makeServer } from '../server/serve.ts'

test('Only the four configured providers are resolved and credentials are never logged',()=>{
  for (const [domain,host] of [['qq.com','imap.qq.com'],['163.com','imap.163.com'],['gmail.com','imap.gmail.com'],['icloud.com','imap.mail.me.com']]){
    const user='fixture@'+domain
    const cfg=connectionOptions({email:user,code:'test\u00a0fix\u202fture',host:'ignored.example',port:1})
    assert.equal(cfg.host,host)
    assert.equal(cfg.port,993)
    assert.equal(cfg.secure,true)
    assert.equal(cfg.tls?.rejectUnauthorized,true)
    assert.equal(cfg.tls?.servername,host)
    assert.equal(cfg.logger,false)
    assert.equal(cfg.logRaw,false)
    if (domain==='gmail.com') assert.equal(cfg.auth?.pass,'testfixture')
    else assert.equal(cfg.auth?.pass,'test\u00a0fix\u202fture')
  }
  for(const input of [null,{}, {email:'hello@gmx.example',code:'fake'},{email:'a@gmail.com\nb',code:'fake'}, {email:'fixture@qq.com',code:'  '}]){
    assert.throws(()=>connectionOptions(input), MailError)
  }
})

test('Last 10 use a read-only lock, fetch stored UIDs, skip large mail and release the lock',async()=>{
  const calls:unknown[]=[]
  const source=Buffer.from('From: Sky <test@breeze.example>\r\nSubject: Sign in code\r\n\r\nYour verification code is 002138.')
  const client:MailboxReader={
    mailbox:{exists:35,readOnly:true},
    async getMailboxLock(...args){calls.push(args);return {release(){calls.push('release')}}},
    async fetchAll(...args){
      calls.push(args)
      if (args[1].size) return [{uid:729,size:1},{uid:741,size:source.length},{uid:899,size:9*1024*1024}]
      return [{uid:741,source},{uid:1020,source}]
    }
  }
  const {letters,skipped}=await readRecent(client,new AbortController().signal)
  assert.deepEqual(calls,[['INBOX',{readOnly:true}],['26:35',{uid:true,size:true}],['741,729',{uid:true,source:true},{uid:true}],'release'])
  assert.equal(skipped,2)
  assert.equal(letters.length,1)
  assert.equal(letters[0].code,'002138')
  assert.equal(letters[0].from,'Sky')
})
test('Cancellation, empty folders, unexpected read-write access, and parsing errors close cleanly',async()=>{
  let released=0
  const client:MailboxReader={
    mailbox:{exists:0},
    async getMailboxLock(){return {release(){released++}}},
    async fetchAll(){throw new Error('interrupted')}
  }
  const abort=new AbortController()
  assert.deepEqual(await readRecent(client,abort.signal),{letters:[],skipped:0})
  client.mailbox={exists:2,readOnly:false}
  await assert.rejects(()=>readRecent(client,abort.signal),/Read-only/)
  client.mailbox={exists:2,readOnly:true}
  await assert.rejects(()=>readRecent(client,abort.signal),/interrupted/)
  abort.abort()
  await assert.rejects(()=>readRecent(client,abort.signal),{name:'AbortError'})
  assert.equal(released,3)
})
test('An isolated loopback server serves the built app only and does not expose private fields on errors',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'breeze-test-'))
  t.after(()=>rm(dir,{recursive:true,force:true}))
  await mkdir(join(dir,'assets'))
  for(const file of ['index.html','manifest.webmanifest','touch.png','mark.png','sw.js','notices.txt','not-public.html']){
    await writeFile(join(dir,file),'<html lang="zh-CN"></html>')
  }
  let calls=0
  const server=await makeServer(dir,async()=>{
    calls++
    if(calls===1)throw new Error('private diagnostic - test only')
    return {letters:[],skipped:0}
  })
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  t.after(()=>{server.close();server.closeAllConnections()})
  const address=server.address()
  assert.ok(address && typeof address!=='string')
  const origin='http://127.0.0.1:'+address.port
  const index=await fetch(origin)
  assert.equal(index.status,200)
  assert.match(await index.text(),/data-local-mail="enabled"/)
  assert.equal((await fetch(origin+'/not-public.html')).status,404)
  assert.equal((await fetch(origin+'/api/preview')).status,404)
  const headers={origin,'sec-fetch-site':'same-origin','content-type':'application/json','x-breeze-local':'preview'}
  const call=(change:Record<string,string>,body='{}')=>fetch(origin+'/api/preview',{method:'POST',body,headers:{...headers,...change}})
  for(const change of [{origin:'https://another.example'},{'sec-fetch-site':'cross-site'},{'x-breeze-local':''},{'content-type':'text/plain'}] as Record<string,string>[]){
    assert.equal((await call(change)).status,403)
  }
  assert.equal((await call({},'x'.repeat(4097))).status,413)
  assert.equal((await call({},'bad json')).status,400)
  assert.equal(calls,0)
  const failed=await call({})
  assert.equal(failed.status,400)
  assert.doesNotMatch(await failed.text(),/private diagnostic/)
  const result=await call({})
  assert.equal(result.headers.get('cache-control'),'no-store')
  assert.equal(result.headers.get('access-control-allow-origin'),null)
  assert.deepEqual(await result.json(),{letters:[],skipped:0})
  assert.equal(calls,2)
})
