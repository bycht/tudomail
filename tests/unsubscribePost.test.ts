import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import type { ClientRequest, IncomingMessage } from 'node:http'
import type { RequestOptions } from 'node:https'
import test from 'node:test'
import { unsubscribePost } from '../desktop/mail/unsubscribePost.ts'

const host='list.example.org'
const link='https://'+host+':443/unsub/a%2Fb?x=a%2Bb&y=1'
const signal=new AbortController().signal
function fixture(result:number|'tls'|'lost'|'closed'|'cancel'=204){
  const controller=new AbortController()
  const lookups:string[]=[],posts:RequestOptions[]=[],bodies:string[]=[]
  let discarded=false
  const network={
    async resolve(name:string){lookups.push(name);return [{address:'8.8.8.8'}]},
    request(options:RequestOptions,respond:(response:IncomingMessage)=>void){
      posts.push(options)
      const req=new EventEmitter() as ClientRequest
      req.end=(body?:unknown)=>{
        bodies.push(String(body))
        if(result==='tls'){req.emit('error',Error('TLS failure'));return req}
        req.emit('finish')
        if(result==='lost')req.emit('error',Error('connection lost'))
        else if(result==='closed')req.emit('close')
        else if(result==='cancel')controller.abort()
        else respond({statusCode:result,headers:{location:'https://other.example.org/'},
          destroy(){discarded=true}} as unknown as IncomingMessage)
        return req
      }
      return req
    },
  }
  return {controller,lookups,posts,bodies,network,discarded:()=>discarded}
}

test('One-click sends only the fixed form to a pinned public IP with the signed host for TLS',async()=>{
  const f=fixture()
  assert.equal(await unsubscribePost(link,signal,f.network),'submitted')
  assert.deepEqual(f.lookups,[host])
  assert.deepEqual(f.bodies,['List-Unsubscribe=One-Click'])
  assert.equal(f.posts.length,1)
  const {signal:deadline,...options}=f.posts[0]
  assert.ok(deadline)
  assert.deepEqual(options,{
    host:'8.8.8.8',port:443,servername:host,agent:false,minVersion:'TLSv1.2',rejectUnauthorized:true,
    method:'POST',path:'/unsub/a%2Fb?x=a%2Bb&y=1',
    headers:{Host:host,'Content-Type':'application/x-www-form-urlencoded','Content-Length':26},
  })
  assert.ok(f.discarded())
})

test('Invalid URLs, credentials and local hosts never reach DNS or HTTP',async()=>{
  const f=fixture()
  for(const raw of ['http://'+host,'https://'+host+':8443','mailto:a@'+host,'https://user:pw@'+host,
    'https://@'+host,'https://127.0.0.1','https://[::1]','https://localhost','https://mail.local',
    'https://0x7f000001',link+'#extra',link+'\r\nX: b',link+'x'.repeat(4096),'https://%xx'])
    assert.equal(await unsubscribePost(raw,signal,f.network),'failed',raw)
  assert.equal(await unsubscribePost(link,AbortSignal.abort(),f.network),'failed')
  assert.deepEqual(f.lookups,[])
  assert.deepEqual(f.posts,[])
})

test('DNS failure, private addresses and late answers cannot trigger a POST',async()=>{
  const f=fixture()
  const blocked=['127.0.0.1','169.254.169.254','10.1.2.3','::ffff:192.168.0.1','::1','fc00::1','fe80::1']
  f.network.resolve=async()=>blocked.map(address=>({address}))
  assert.equal(await unsubscribePost(link,signal,f.network),'failed')
  f.network.resolve=async()=>{throw Error('no DNS')}
  assert.equal(await unsubscribePost(link,signal,f.network),'failed')
  const pending=Promise.withResolvers<{address:string}[]>()
  f.network.resolve=()=>pending.promise
  const result=unsubscribePost(link,f.controller.signal,f.network)
  f.controller.abort()
  assert.equal(await result,'failed')
  pending.resolve([{address:'8.8.8.8'}])
  await pending.promise
  assert.deepEqual(f.posts,[])
})

test('Only 2xx is submitted, with no redirects or retries after an uncertain delivery',async()=>{
  for(const result of [200,202,299,301,307,400,429,500,'tls','lost','closed','cancel'] as const){
    const f=fixture(result)
    const expected=typeof result==='number'&&result<300?'submitted':
      result==='lost'||result==='closed'||result==='cancel'?'unknown':'failed'
    assert.equal(await unsubscribePost(link,f.controller.signal,f.network),expected,String(result))
    assert.equal(f.posts.length,1)
  }
})

test('A deadline after transmission leaves the result unknown even without caller cancellation',async t=>{
  const f=fixture('cancel')
  const timeout=t.mock.method(AbortSignal,'timeout',()=>f.controller.signal)
  assert.equal(await unsubscribePost(link,signal,f.network),'unknown')
  assert.deepEqual(timeout.mock.calls[0].arguments,[12_000])
  assert.equal(f.posts.length,1)
  assert.ok(f.posts[0].signal?.aborted)
})
