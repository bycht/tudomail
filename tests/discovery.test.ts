import test from 'node:test'
import assert from 'node:assert/strict'
import { discover,globalAddress } from '../desktop/mail/discover.ts'
import { parseConfig } from '../desktop/mail/config.ts'
import table from '../desktop/mail/ispdb.json' with {type:'json'}

const domain='studio.example.org'
const example=`<clientConfig version="1.1"><emailProvider id="studio">
<domain>studio.example.org</domain>
<incomingServer type="imap">
<hostname>imap.example.org</hostname><port>993</port><socketType>SSL</socketType>
<authentication>password-cleartext</authentication><username>%EMAILLOCALPART%</username>
</incomingServer>
<outgoingServer type="smtp">
<hostname>smtp.example.org</hostname><port>587</port><socketType>STARTTLS</socketType>
<authentication>password-cleartext</authentication><username>%EMAILADDRESS%</username>
</outgoingServer>
</emailProvider></clientConfig>`
const none={srv:async()=>[],mx:async()=>[],config:async()=>undefined}
const mx=(exchange:string)=>({...none,mx:async()=>[{exchange,priority:5}]})

test('Published settings work offline. Unsupported domains or an address never leave the app.',async()=>{
  let calls=0
  const network=async()=>{calls++;return []}
  const sources={srv:network,mx:network,config:async()=>{calls++;return undefined}}
  assert.deepEqual(await discover(' YAHOO.COM ',sources),{imapHost:'imap.mail.yahoo.com',imapPort:993,smtpHost:'smtp.mail.yahoo.com',smtpPort:465})
  const seen=new Set<string>()
  for(const provider of table.providers){
    const {domains,...hint}=provider
    assert.ok([993,143].includes(hint.imapPort)&&[465,587].includes(hint.smtpPort))
    for(const name of domains){
      assert.ok(!seen.has(name))
      seen.add(name)
      assert.deepEqual(await discover(name,sources),hint)
    }
  }
  assert.ok(seen.size>500)
  for(const name of ['localhost','a.example','mail.local','mail.home.arpa','127.0.0.1','https://evil.com','abc@domain.com','a\nb.com','../a.org',42])
    assert.equal(await discover(name,sources),undefined)
  assert.equal(calls,0)
})
test('Custom domains accept secure IMAP and submission records, without using arbitrary MX machines',async()=>{
  const srv=async(name:string)=>[
    {priority:1,weight:0,port:993,name:'imap.unrelated.com'},
    {priority:5,weight:0,port:993,name:'mail.'+domain+'.'},
    {priority:0,weight:1,port:993,name:'not'+domain},
    {priority:3,weight:0,port:name.startsWith('_imaps.')?993:name.startsWith('_submission.')?587:25,name:'primary.'+domain},
  ].filter(r=>name.startsWith('_imaps.')||r.port!==993)
  assert.deepEqual(await discover(domain,{...none,srv}),{imapHost:'primary.'+domain,smtpHost:'primary.'+domain,imapPort:993,smtpPort:587})
  const providers=new Map([['ASPMX.L.GOOGLE.COM.','imap.gmail.com'],['smtp.google.com','imap.gmail.com'],
    ['in1-smtp.messagingengine.com','imap.fastmail.com'],['mx02.mail.icloud.com','imap.mail.me.com'],['mx2.zoho.com','imappro.zoho.com'],
    ['mxbiz1.qq.com','imap.exmail.qq.com'],['mx1.qiye.aliyun.com','imap.qiye.aliyun.com'],['mxn.mxhichina.com','imap.qiye.aliyun.com'],
    ['mx1.feishu.cn','imap.feishu.cn'],['mx.qiye.163.com','imap.qiye.163.com']])
  for(const [host,incoming] of providers)assert.equal((await discover(domain,mx(host)))?.imapHost,incoming)
  for(const host of ['mx.forwarding.org','smtp.google.com.other.com','badmx.zoho.com','some.imap.com','.'])
    assert.equal(await discover(domain,mx(host)),undefined)
  assert.equal(await discover(domain,{...none,mx:async()=>[{exchange:'unknown.com',priority:1},{exchange:'smtp.google.com',priority:2}]}),undefined)
})
test('HTTPS settings require an exact domain, TLS and usable login templates. Both paths are domain-only.',async()=>{
  const urls:string[]=[]
  const config=async(host:string,path:string)=>{
    urls.push(host+path)
    if(host.startsWith('autoconfig.'))return example.replace(domain,'wrong.example.org')
    return example
  }
  assert.deepEqual(await discover(domain,{...none,config}),{imapHost:'imap.example.org',smtpHost:'smtp.example.org',imapPort:993,smtpPort:587,localLogin:true})
  assert.deepEqual(urls,['autoconfig.'+domain+'/mail/config-v1.1.xml',domain+'/.well-known/autoconfig/mail/config-v1.1.xml'])
  for(const raw of [example.replace('SSL','plain'),example.replace('587','25'),example.replace('%EMAILADDRESS%','literal'),
    example.replace('imap.example.org','127.0.0.1'),example.replace('password-cleartext','OAuth2'),
    '<!DOCTYPE root>'+example,example+' '.repeat(131072)])assert.deepEqual(parseConfig(raw),[])
  assert.equal(await discover(domain,{...none,config:async()=>{throw Error('offline')}}),undefined)
})
test('Automatic HTTPS configuration cannot request loopback, private, link-local or mapped local destinations',()=>{
  for(const ip of ['127.0.0.1','10.0.0.1','192.168.1.1','172.16.1.2','169.254.169.254','::1','fe80::1','::ffff:192.168.1.3','fc00::1','bad'])
    assert.equal(globalAddress(ip),false,ip)
  for(const ip of ['8.8.8.8','2606:4700:4700::1111'])assert.ok(globalAddress(ip))
})
