import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import type {ClientRequest,IncomingMessage} from 'node:http'
import type {RequestOptions} from 'node:https'
import test from 'node:test'
import sharp from 'sharp'
import {loadBodyImages} from '../desktop/mail/bodyImages.ts'

const host='images.example.org',link='https://'+host+'/mail/a%2Fb?token=a%2Bb'
const image=()=>sharp({create:{width:100,height:45,channels:3,background:'#218763'}})
const png=await image().png().toBuffer()
const data=(type:string,b:Buffer)=>'data:image/'+type+';base64,'+b.toString('base64')
type Reply={code?:number,type?:string,bytes?:Buffer,headers?:Record<string,string>,complete?:boolean}
function fixture(replies:Reply[]=[{}]){
  const lookups:string[]=[],gets:RequestOptions[]=[]
  let active=0,peak=0
  const network={
    async resolve(name:string){lookups.push(name);return [{address:'8.8.8.8'}]},
    get(options:RequestOptions,respond:(response:IncomingMessage)=>void){
      const {code=200,type='image/png',bytes=png,headers,complete=true}=replies[gets.length]||{}
      gets.push(options)
      peak=Math.max(peak,++active)
      const req=new EventEmitter() as ClientRequest
      setImmediate(()=>{
        const res=new EventEmitter() as IncomingMessage
        res.headers={'content-type':type,...headers}
        res.statusCode=code
        res.complete=complete
        res.destroy=()=>{res.destroyed=true;return res}
        respond(res)
        if(!res.destroyed)res.emit('data',bytes.subarray(0,10))
        if(!res.destroyed)res.emit('data',bytes.subarray(10))
        if(!res.destroyed)res.emit('end')
        res.emit('close')
        req.emit('close')
        active--
      })
      return req
    },
  }
  return {network,gets,lookups,peak:()=>peak}
}

test('Body images pin a public IP, retain TLS checks and never transmit credentials, cookies or referrers',async()=>{
  const f=fixture()
  assert.deepEqual(await loadBodyImages([link,link+'#a'],f.network),[data('png',png),data('png',png)])
  assert.deepEqual(f.lookups,[host])
  assert.equal(f.gets.length,1)
  const {signal,...options}=f.gets[0]
  assert.ok(signal)
  assert.deepEqual(options,{
    host:'8.8.8.8',port:443,servername:host,agent:false,minVersion:'TLSv1.2',rejectUnauthorized:true,
    path:'/mail/a%2Fb?token=a%2Bb',headers:{Host:host,Accept:'image/png, image/jpeg, image/gif, image/webp'},
  })
})

test('Only bounded batches of valid HTTPS URLs can reach DNS. Private answers and DNS failures stop there',async()=>{
  const f=fixture()
  const bad=[null,42,{},'https://localhost/','https://127.0.0.1','https://[::1]/','https://mail.local',
    'http://'+host,'https://'+host+':8080','https://user:pass@'+host,'https://@'+host,'https://%xx',
    'https://'+host+'\\test',link+'\r\nCookie: a',link+'a'.repeat(4096),'data:image/png;base64,x']
  assert.deepEqual(await loadBodyImages(link,f.network),[])
  assert.deepEqual(await loadBodyImages(Array(33).fill(link),f.network),[])
  assert.deepEqual(await loadBodyImages(bad,f.network),bad.map(()=>null))
  assert.deepEqual(f.lookups,[])
  f.network.resolve=async()=>['::1','10.1.2.3','::ffff:192.168.0.1','169.254.169.254','fe80::1'].map(address=>({address}))
  assert.deepEqual(await loadBodyImages([link],f.network),[null])
  f.network.resolve=async()=>{throw Error('DNS failed')}
  assert.deepEqual(await loadBodyImages([link],f.network),[null])
  assert.deepEqual(f.gets,[])
})

test('An expired deadline prevents a late DNS result from opening a socket',async t=>{
  const f=fixture(),controller=new AbortController()
  t.mock.method(AbortSignal,'timeout',()=>controller.signal)
  const result=Promise.withResolvers<{address:string}[]>()
  const started=Promise.withResolvers<void>()
  f.network.resolve=()=>{started.resolve();return result.promise}
  const reading=loadBodyImages([link],f.network)
  await started.promise
  controller.abort()
  assert.deepEqual(await reading,[null])
  result.resolve([{address:'8.8.8.8'}])
  await result.promise
  assert.equal(f.gets.length,0)
})

test('Raster images preserve order and bytes across bounded concurrent requests',async()=>{
  const formats=['png','jpeg','gif','webp','webp','jpeg'] as const
  const images=await Promise.all([png,image().jpeg().toBuffer(),image().gif().toBuffer(),
    image().webp().toBuffer(),image().webp({lossless:true}).toBuffer(),image().jpeg({progressive:true}).toBuffer()])
  const f=fixture(images.map((bytes,i)=>({type:'image/'+formats[i]+'; charset=binary',bytes})))
  const actual=await loadBodyImages(images.map((_,i)=>link+i),f.network)
  assert.deepEqual(actual,images.map((bytes,i)=>data(formats[i],bytes)))
  assert.equal(f.peak(),4)
})

test('No redirects, markup, MIME mismatches, oversized canvases, truncated transfers or over-budget streams',async()=>{
  const huge=Buffer.from(png)
  huge.writeUInt32BE(20000,16)
  const jpeg=await image().jpeg().toBuffer()
  const replies:Reply[]=[
    {code:302,headers:{location:'https://other.example.org/'}},{code:404},{type:'image/svg+xml'},
    {bytes:Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"></svg>')},{type:'image/jpeg'},
    {headers:{'content-encoding':'gzip'}},{complete:false},{bytes:huge},{headers:{'content-length':'2097153'}},
    {bytes:Buffer.alloc(2*1024*1024+1)},{bytes:jpeg.subarray(0,-2),type:'image/jpeg'},
  ]
  const f=fixture(replies)
  assert.deepEqual(await loadBodyImages(replies.map((_,i)=>link+i),f.network),replies.map(()=>null))
  assert.equal(f.gets.length,replies.length)
})

test('Small files cannot fill an unbounded raster canvas across a single message',async()=>{
  const bytes=Buffer.from(png)
  bytes.writeUInt32BE(4000,16)
  bytes.writeUInt32BE(4000,20)
  const f=fixture(Array(4).fill({bytes}))
  const results=await loadBodyImages([1,2,3,4].map(n=>link+n),f.network)
  assert.equal(results.filter(Boolean).length,3)
})

test('The per-message budget also counts rejected streams and repeated data in the IPC response',async()=>{
  const bytes=Buffer.concat([png.subarray(0,-12),Buffer.alloc(2*1024*1024-png.length),png.subarray(-12)])
  const f=fixture([{bytes},...Array<Reply>(3).fill({bytes:Buffer.alloc(bytes.length)})])
  const results=await loadBodyImages([link,link,link,link,link,link+1,link+2,link+3,link+4],f.network)
  assert.deepEqual(results.map(Boolean),[true,true,true,true,false,false,false,false,false])
})
