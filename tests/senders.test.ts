import assert from 'node:assert/strict'
import test from 'node:test'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {answerRoute,conversations,mergeMany,splitContact} from '../src/contacts.ts'
import {senderIdentity} from '../src/senders.ts'
import {lookupDomain} from '../src/senderDomain.ts'
import data from '../src/assets/sender-logos.json' with {type:'json'}
import type {Letter} from '../src/model.ts'
import {createLogoLookup} from '../desktop/logos.ts'
import {keyOf} from './helpers.ts'

function incoming(address:string,from:string,time=1):Letter{
  return {id:'m'+time,address,from,subject:'Update '+time,kind:'read',text:'Hello',folder:'inbox',time}
}

test('Public suffixes, role addresses and domain aliases identify organizations independently of their icons',()=>{
  const a=senderIdentity('Support+orders@Mail.FreshGarden.co.uk')
  assert.equal(a.organization?.key,'org:freshgarden.co.uk')
  assert.equal(a.lookup,'freshgarden.co.uk')
  assert.equal(a.lookup,senderIdentity('news@freshgarden.co.uk').lookup)
  assert.equal(keyOf('news@freshgarden.co.uk'),keyOf('no-reply-29z3@accounts.freshgarden.co.uk'))
  assert.notEqual(keyOf('news@freshgarden.co.uk'),keyOf('billing@other.co.uk'))
  assert.equal(keyOf('updates@shop.amazon.co.jp'),keyOf('orders@amazon.com'))
  assert.equal(keyOf('alerts@discordapp.com'),keyOf('billing@discord.com'))
  assert.equal(keyOf('health@aws.com',undefined,'Amazon Web Services'),keyOf('no-reply@verify.signin.aws'))
  assert.equal(senderIdentity('news@microsoft.com').organization?.name,'Microsoft')
  assert.equal(keyOf('hello@claude.ai'),keyOf('help@anthropic.com'))
  assert.equal(senderIdentity('info@cursor.com').organization?.name,'Cursor')
  assert.equal(senderIdentity('info@deepseek.com').organization?.name,'DeepSeek')
  assert.equal(senderIdentity('notifications@cursor.com').lookup,undefined)
  assert.ok(Number.isInteger(senderIdentity('notifications@cursor.com').icon))
  assert.notEqual(keyOf('jobs@alice.github.io'),keyOf('jobs@bob.github.io'))
  assert.equal(senderIdentity('help@alice.github.io').lookup,undefined)
  assert.notEqual(keyOf('team@shop-one.vercel.app'),keyOf('team@shop-two.vercel.app'))
})

test('A friendly display name cannot acquire a brand or group personal mailboxes',()=>{
  for(const host of ['gmail.com','outlook.com','icloud.com','qq.com','163.com','proton.me','yahoo.co.jp',
    'substack.com','medium.com','stripe.com','mailchimp.com','groups.google.com','sendgrid.net',
    'privaterelay.appleid.com','amazonses.com','news.italent.cn','mail.mokahr.com']){
    const a='support@'+host,b='billing@'+host
    assert.notEqual(keyOf(a),keyOf(b),host)
    assert.equal(senderIdentity(a,'Claude').lookup,undefined,host)
    assert.equal(senderIdentity(a,'Claude').organization,undefined,host)
  }
  const one=incoming('ada@freshgarden.co.uk','Ada')
  const two=incoming('mia.chen@freshgarden.co.uk','Mia',2)
  const fake=incoming('noreply@claude.ai.unknown-company.net','Claude',3)
  assert.equal(conversations([one,two,fake]).length,3)
  assert.equal(senderIdentity(fake.address,fake.from).stamp,undefined)
  assert.equal(senderIdentity(one.address,one.from).lookup,undefined)
  assert.equal(senderIdentity('amy@anthropic.com','Amy Chen').organization,undefined)
  assert.equal(senderIdentity('kai.zhou@github.com','Kai Zhou').organization,undefined)
  assert.equal(senderIdentity('noreply@notify.proton.me').organization,undefined)
  assert.ok(Number.isInteger(senderIdentity('noreply@notify.proton.me').icon))
  assert.equal(senderIdentity('hello@openai.com.bad.example','ChatGPT').organization,undefined)
  assert.notEqual(keyOf('hello@cedar-cove.de',undefined,'同名科技'),keyOf('hello@cedar-cove.io',undefined,'同名科技'))
})

test('A new organization includes earlier outgoing mail once across aliases without changing reply recipients',()=>{
  const a=incoming('support@cloud.freshgarden.co.uk','FreshGarden',2)
  const b={...incoming('payments@freshgarden.co.uk','FreshGarden',3),folder:'archive' as const}
  const sent={...incoming('local@mail.example','Me'),folder:'sent' as const,to:a.address,cc:b.address,bcc:'private@other.org'}
  const previous=structuredClone([b,sent,a])
  const [group,...rest]=conversations([b,sent,a])
  assert.equal(rest.length,0)
  assert.equal(group.name,'FreshGarden')
  assert.deepEqual(group.letters.map(l=>l.time),[1,2,3])
  assert.equal(group.unread,2)
  assert.deepEqual(group.addresses,[a.address,b.address])
  for(const l of [a,b])assert.deepEqual(answerRoute(l,group),{to:undefined,elsewhere:undefined,deaf:false})
  assert.equal(answerRoute(sent,group).to,a.address)
  assert.equal(answerRoute({...a,replyTo:b.address},group).elsewhere,b.address)
  assert.deepEqual([b,sent,a],previous)
})

test('Manual separation, merge and pre-upgrade names survive subsequent delivery and restarts',()=>{
  const a=incoming('help@wild-lantern.com','Wild Lantern')
  const b=incoming('info@wild-lantern.com','Wild Lantern',2)
  const c=incoming('updates@news.wild-lantern.com','Wild Lantern',3)
  const [group]=conversations([a,b])
  const book=structuredClone(splitContact(undefined,group,a.address))
  const groups=conversations([a,b,c],book)
  assert.equal(groups.length,2)
  assert.deepEqual(groups[0].addresses,[b.address,c.address])
  assert.equal(groups[1].key,'mail:'+a.address)
  const manual=mergeMany(book,groups[0],[groups[1]])
  assert.equal(conversations([a,b,c],structuredClone(manual)).length,1)
  const legacy={links:{[c.address]:'mail:'+a.address},names:{['mail:'+a.address]:'My support contact'}}
  const named=conversations([a,b,c],legacy)
  assert.equal(named.length,2)
  assert.equal(named[0].name,'My support contact')
  assert.equal(named[0].primary.address,a.address)
  assert.deepEqual(named[0].addresses,[a.address,c.address])
})

test('Two employers behind the exact same hiring relay stay distinct, can merge, and split again',()=>{
  const email='noreply-hire@mail.feishu.cn'
  const one=incoming(email,'山海科技',1),two=incoming(email,'灯塔工作室',2)
  const three=incoming(email,'山海科技',3)
  const letters=[one,two,three]
  const groups=conversations(letters)
  assert.equal(groups.length,2)
  assert.deepEqual(groups[0].letters,[one,three])
  assert.equal(groups[1].name,two.from)
  assert.equal(groups[1].key,keyOf(email,undefined,two.from))
  assert.notEqual(senderIdentity(email,one.from).symbol,senderIdentity(email,two.from).symbol)
  const merged=mergeMany(undefined,groups[0],[groups[1]])
  const [combined]=conversations(letters,merged)
  assert.equal(combined.letters.length,3)
  assert.equal(combined.members.length,2)
  assert.deepEqual(combined.addresses,[email])
  for(const id of combined.members.map(m=>m.id)){
    const restored=splitContact(merged,combined,id)
    assert.equal(conversations(letters,restored).length,2)
  }
  const ambiguous={...incoming('local@home.example','Me',4),folder:'sent' as const,to:email}
  assert.equal(conversations([...letters,ambiguous]).length,3)
  assert.equal(conversations([one,three,ambiguous]).length,1)
})

test('The shipped logo index matches the raster sheets, with every icon in bounds',async()=>{
  const {side,rows}=data
  const slots=new Set(rows.map(row=>Number(row[2])))
  assert.ok(slots.size>=3000)
  assert.equal(Math.max(...slots),slots.size-1)
  const css=await readFile('src/assets/sender-logos.css','utf8')
  for(let i=0;i<Math.ceil(slots.size/(side**2));i++){
    assert.ok(css.includes('.sender-sheet-'+i+'{background-image:url(./sender-logos-'+i+'.webp)}'))
    const image=sharp('src/assets/sender-logos-'+i+'.webp')
    const {width,height,format}=await image.metadata()
    assert.equal(format,'webp')
    assert.equal(width,height)
    assert.ok(width%side===0)
  }
})

const png=async(width=64)=>new Uint8Array(await sharp({create:{width,height:64,channels:4,background:'#2676ee'}}).png().toBuffer())
const response=(body:Uint8Array<ArrayBuffer>,status=200)=>new Response(body,{status,headers:{'Content-Type':'image/png'}})
test('Lookups send only a public registrable site to one fixed host, coalescing concurrent requests',async()=>{
  const image=await png()
  let requests=0
  const lookup=createLogoLookup(async(url,init)=>{
    requests++
    assert.equal(url,'https://twenty-icons.com/freshgarden.co.uk/64')
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.equal(init.referrerPolicy,'no-referrer')
    return response(image)
  })
  for(const sample of [null,42,'company.local','user@freshgarden.co.uk','gmail.com','co.uk','example.com','foo.github.io',
    '127.0.0.1','-bad.com','a-.com','a..com','https://freshgarden.co.uk','news.freshgarden.co.uk','freshgarden.co.uk/x','freshgarden.co.uk?mail=private']){
    assert.equal(lookupDomain(sample),false,String(sample))
    assert.equal(await lookup(sample),undefined)
  }
  assert.equal(requests,0)
  const [a,b]=await Promise.all([lookup('freshgarden.co.uk'),lookup('freshgarden.co.uk')])
  assert.ok(a?.startsWith('data:image/png;base64,'))
  assert.equal(a,b)
  assert.equal(await lookup('freshgarden.co.uk'),a)
  assert.equal(requests,1)
})
test('Missing, oversized, redirected, invalid and unavailable icons fall back quietly and are negative-cached',async()=>{
  const small=await png(1),large=await png(800),valid=await png()
  const redirect=response(valid)
  Object.defineProperty(redirect,'redirected',{value:true})
  for(const answer of [undefined,redirect,response(valid,404),response(small),response(large),response(new Uint8Array(99*1024)),
    response(valid.slice(0,29)),response(new TextEncoder().encode('<svg/>')),new Response(valid,{headers:{'Content-Type':'text/html'}})]){
    let calls=0
    const lookup=createLogoLookup(async()=>{
      calls++
      if(!answer)throw Error('offline')
      return answer
    })
    assert.equal(await lookup('freshgarden.co.uk'),undefined)
    assert.equal(await lookup('freshgarden.co.uk'),undefined)
    assert.equal(calls,1)
  }
})
