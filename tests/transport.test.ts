import assert from 'node:assert/strict'
import test from 'node:test'
import { connect, createServer } from 'node:net'
import { createServer as createProxy } from 'node:http'
import { setTimeout as delay } from 'node:timers/promises'
import { once } from 'node:events'
import { newAccount } from '../desktop/mail/settings.ts'
import { smtpOptions,imapOptions } from '../desktop/mail/transport.ts'
import PostalMime from 'postal-mime'
import {loopback,setupFor,message,userA,userB} from './mailFixture.ts'
import {mailTransport} from '../desktop/mail/transport.ts'
import {createMailbox} from '../desktop/mail/service.ts'
import {mergePage,senderFor,recordDelivery} from '../src/mailAccounts.ts'
import {makeDraft} from '../src/model.ts'

test('Gmail setup and sync can recover from a failed direct IMAP connection through a local proxy', {timeout:15000},async t=>{
  const f=await loopback()
  t.after(()=>f.close())
  const tunnels:string[]=[]
  const proxy=createProxy()
  let stall=false
  proxy.on('connect',(req,client,head)=>{
    tunnels.push(req.url!)
    if(stall)return
    const target=connect(f.imap,'127.0.0.1',()=>{
      client.write('HTTP/1.1 200 Connection Established\r\n\r\n')
      if(head.length)target.write(head)
      target.pipe(client).pipe(target)
    })
    client.on('error',()=>target.destroy())
    target.on('error',()=>client.destroy())
    client.on('close',()=>target.destroy())
  })
  proxy.listen(0,'127.0.0.1')
  await once(proxy,'listening')
  t.after(()=>proxy.close())
  const local='PROXY 127.0.0.1:'+(proxy.address() as {port:number}).port
  const setup={...setupFor(userA),imapHost:'imap.gmail.com'}
  const settings={...f.settings,imapOptions(a:Parameters<typeof imapOptions>[0]){
    const o=imapOptions(a)
    // Keep the real Gmail host and port for CONNECT, but never resolve them on the network.
    o.tls={...f.settings.imapOptions(a).tls,lookup:(_host,_options,cb)=>{
      cb(Object.assign(new Error('offline'),{code:'ENOTFOUND'}),'',4)
    }}
    return o
  }}
  let route=local
  const resolutions:string[]=[]
  const wire=mailTransport(async()=>false,settings,undefined,async (url:string)=>{
    resolutions.push(url)
    return route
  })
  const {api}=await createMailbox({read:async()=>[],write:async()=>{}},wire)
  const result=await api.save(setup)
  assert.ok(result.data,result.error)
  const page=await api.sync(result.data[0].id)
  assert.equal(page.data?.letters.length,2)
  assert.deepEqual(tunnels,['imap.gmail.com:993','imap.gmail.com:993'])
  assert.deepEqual(resolutions,['https://imap.gmail.com:993','https://imap.gmail.com:993'])
  assert.equal(f.deliveries.length,0)
  const other={...setup,email:userB}
  assert.equal((await api.save({...other,password:'wrong'})).error,'login')
  assert.equal(tunnels.length,3)
  for(route of ['DIRECT; '+local,'PROXY 192.0.2.1:8080; '+local,'PROXY user@127.0.0.1:1234',local+'x']){
    assert.equal((await api.save(other)).error,'incoming')
  }
  const before=resolutions.length
  route=local
  assert.equal((await api.save({...other,imapHost:'imap.example.org'})).error,'incoming')
  assert.equal(resolutions.length,before)
  assert.equal(tunnels.length,3)
  stall=true
  const waiting=once(proxy,'connect')
  const saving=api.save(other)
  const [,socket]=await waiting
  try{
    api.cancel()
    const result=await Promise.race([saving,delay(500,undefined,{ref:false})])
    assert.equal(result?.error,'cancelled')
  }finally{socket.destroy()}
})

test('TLS IMAP and SMTP round trip for two inboxes, including reply headers, attachments and rejected delivery', {timeout:25000},async t=>{
  const fixture=await loopback()
  t.after(()=>fixture.close())
  const files:string[]=[]
  const wire=mailTransport(async (name,data)=>{files.push(name+' '+new TextDecoder().decode(data));return true},fixture.settings)
  const {api}=await createMailbox({read:async()=>[],write:async()=>{}},wire)
  const denied=await api.save({...setupFor(userA),password:'invalid'})
  assert.equal(denied.error,'login')
  const badOutgoing=await api.save({...setupFor(userA),smtpPassword:'invalid'})
  assert.equal(badOutgoing.error,'smtpLogin')
  assert.deepEqual((await api.list()).data,[])
  const first=await api.save(setupFor(userA))
  assert.ok(!first.error,first.error+' '+fixture.commands.slice(-5).join(','))
  const second=await api.save(setupFor(userB))
  assert.ok(second.data)
  assert.equal(fixture.deliveries.length,0)
  const [a,b]=second.data
  const [aa,bb]=await Promise.all([api.sync(a.id),api.sync(b.id)])
  assert.ok(aa.data,aa.error+' '+fixture.commands.slice(-6).join(','))
  assert.ok(bb.data,bb.error)
  assert.deepEqual(aa.data.letters.map(l=>l.remote?.uid),[7,3])
  assert.ok(aa.data.letters[0].read&&aa.data.letters[0].star)
  assert.equal(aa.data.letters[1].kind,'reply')
  const both=mergePage(mergePage({drafts:[],letters:[]},a.id,aa.data,1),b.id,bb.data,2)
  assert.equal(both.letters.length,3)
  assert.equal(both.letters.find(l=>l.messageId==='<m3@design.example>')?.copies?.[0].accountId,b.id)
  const parent=aa.data.letters[1]
  assert.deepEqual(parent.files,['notes.txt'])
  const file={accountId:a.id,validity:'89',uid:3,index:0}
  assert.equal((await api.download(file)).data,true)
  assert.match(files[0],/^notes.txt Sample notes/)
  assert.equal((await api.download({...file,validity:'88'})).error,'file')
  const reply=makeDraft(parent)
  const account=senderFor(reply,parent,[b,a])
  assert.equal(account?.id,a.id)
  const request={id:reply.id,accountId:account!.id,to:b.email,subject:reply.subject,text:'可以，明天见。',inReplyTo:parent.messageId,
    references:['<root@design.example>',parent.messageId!],
    files:[{name:'notes.txt',bytes:new TextEncoder().encode('Round trip')}]}
  const sent=await api.send(request)
  assert.ok(sent.data,sent.error)
  assert.equal(fixture.deliveries.length,1)
  const delivery=fixture.deliveries[0]
  assert.equal(delivery.from,userA)
  assert.equal(delivery.login,userA)
  assert.equal(delivery.to,userB)
  const parsed=await PostalMime.parse(delivery.raw)
  assert.equal(parsed.from?.address,userA)
  assert.equal(parsed.inReplyTo,parent.messageId)
  assert.equal(parsed.references,request.references.join(' '))
  assert.ok(parent.messageId)
  assert.equal(parsed.subject,'Re: Design review')
  assert.equal(parsed.text?.trim(),request.text)
  const more=await api.sync(b.id,bb.data.cursor)
  assert.equal(more.data?.letters.length,1)
  assert.equal(more.data?.letters[0].text.trim(),request.text)
  assert.equal(more.data?.letters[0].accountId,b.id)
  assert.equal((await api.sync(b.id,more.data?.cursor)).data?.letters.length,0)
  assert.equal((await api.download({...file,accountId:b.id,uid:15})).data,true)
  assert.match(files[1],/^notes.txt Round trip/)
  const failed=await api.send({...request,id:'retry',to:'reject@breeze.example'})
  assert.equal(failed.error,'recipient')
  assert.equal(fixture.deliveries.length,1)
  assert.ok(fixture.commands.some(s=>s.startsWith('EXAMINE')))
  assert.ok(fixture.commands.some(s=>s.includes('BODY.PEEK[]')))
  assert.ok(!fixture.commands.some(s=>/^(SELECT|APPEND|STORE|EXPUNGE|UID STORE)\b/.test(s)))
})

test('Wire pagination loads history and catches up after a burst even if the previous watermark was expunged',{timeout:20000},async t=>{
  const f=await loopback()
  t.after(()=>f.close())
  const {api}=await createMailbox({read:async()=>[],write:async()=>{}},mailTransport(async()=>false,f.settings))
  const id=(await api.save(setupFor(userA))).data![0].id
  const rows=Array.from({length:65},(_,i)=>({uid:i*3+1,source:message(i*3+1)}))
  f.boxes.set(userA,rows)
  const first=(await api.sync(id)).data!
  assert.equal(first.letters.length,50)
  assert.equal(first.cursor.before,46)
  const older=(await api.sync(id,first.cursor,true)).data!
  assert.equal(older.letters.length,15)
  assert.equal(older.cursor.before,undefined)
  assert.equal(older.cursor.high,193)
  rows.pop()
  for(let n=0;n<57;n++)rows.push({uid:200+2*n,source:message(200+2*n)})
  const new1=(await api.sync(id,older.cursor)).data!
  assert.equal(new1.letters.length,50)
  assert.ok(new1.more)
  const new2=(await api.sync(id,new1.cursor)).data!
  assert.equal(new2.letters.length,7)
  assert.equal(new2.cursor.high,312)
  assert.equal(new2.cursor.before,undefined)
  const ids=new Set([...first.letters,...older.letters,...new1.letters,...new2.letters].map(l=>l.id))
  assert.equal(ids.size,122)
})

test('IDLE wakes only the right account and reuses the session. A closed connection can resume and pause stops it.',{timeout:16000},async t=>{
  const f=await loopback(true)
  const changes:string[]=[]
  const wait=async(check:()=>boolean)=>{
    for(let i=0;i<150&&!check();i++)await new Promise(r=>setTimeout(r,25))
    assert.ok(check(),JSON.stringify({changes,wire:f.commands.slice(-6)}))
  }
  const wire=mailTransport(async()=>false,f.settings,event=>changes.push(event.id+':'+event.type))
  const box=await createMailbox({read:async()=>[],write:async()=>{}},wire)
  t.after(()=>{box.close();f.close()})
  const {api}=box
  const a=(await api.save(setupFor(userA))).data![0]
  const b=(await api.save(setupFor(userB))).data![1]
  const first=(await api.sync(a.id)).data!
  assert.equal(first.live,true)
  assert.equal((await api.sync(b.id)).data?.live,true)
  await wait(()=>f.commands.filter(s=>s==='IDLE').length>=2)
  const opened=f.commands.filter(s=>s.startsWith('EXAMINE')).length
  f.push(userA,{uid:8,source:message(8)})
  await wait(()=>changes.length>0)
  assert.deepEqual(changes,[a.id+':new'])
  const page=(await api.sync(a.id,first.cursor)).data!
  assert.equal(page.letters.length,1)
  assert.equal(page.letters[0].remote?.uid,8)
  assert.equal(f.commands.filter(s=>s.startsWith('EXAMINE')).length,opened)
  f.listeners.get(userA)?.destroy()
  await wait(()=>changes.includes(a.id+':closed'))
  f.push(userA,{uid:11,source:message(11)})
  const next=(await api.sync(a.id,page.cursor)).data!
  assert.equal(next.letters[0].remote?.uid,11)
  assert.equal(next.live,true)
  await api.change(a.id,'pause')
  await wait(()=>!f.listeners.has(userA))
  assert.ok(f.listeners.has(userB))
  await api.change(b.id,'remove')
  await wait(()=>!f.listeners.has(userB))
  assert.deepEqual(changes,[a.id+':new',a.id+':closed'])
})

test('Forwarded mail replies using an attached sending address without opening an extra inbox', {timeout:25000},async t=>{
  const fixture=await loopback(true)
  t.after(()=>fixture.close())
  const wire=mailTransport(async()=>true,fixture.settings,()=>{})
  let value:unknown
  const storage={read:async()=>value,write:async(next:unknown)=>{value=structuredClone(next)}}
  const client=await createMailbox(storage,wire)
  t.after(()=>client.close())
  const {api}=client
  const a=(await api.save(setupFor(userA))).data![0]
  const b=(await api.save(setupFor(userB))).data![1]
  const alias={accountId:a.id,name:'Studio',email:'news@paper.example'}
  const page=await api.sync(a.id)
  assert.ok(page.data?.live)
  const list=await api.saveAlias(alias)
  assert.equal(list.data?.length,2)
  const first=list.data![0].aliases![0]
  assert.equal((await api.saveAlias({...alias,email:userB})).error,'duplicate')
  assert.equal((await api.save({...setupFor(userA),email:alias.email})).error,'duplicate')
  assert.equal((await api.sync(first.id)).error,'account')
  assert.equal((await api.change(first.id,'remove')).error,'account')
  assert.equal((await api.change(a.id,'removeAlias')).error,'account')
  assert.equal(fixture.deliveries.length,0)
  fixture.push(userA,{uid:43,source:message(43,alias.email,'New request')})
  const letter=(await api.sync(a.id,page.data.cursor)).data!.letters[0]
  const reply=makeDraft(letter)
  assert.deepEqual(letter.remote?.recipients,[alias.email])
  const chosen=senderFor(reply,letter,list.data!)
  assert.equal(chosen?.id,first.id)
  const override=senderFor({...reply,accountId:b.id},letter,list.data!)
  assert.equal(override?.id,b.id)
  const request={id:reply.id,accountId:first.id,to:userB,subject:reply.subject,text:'Hi!',inReplyTo:letter.messageId}
  assert.ok((await api.send(request)).data)
  const sent=fixture.deliveries[0]
  assert.equal(sent.login,userA)
  assert.equal(sent.from,alias.email)
  const parsed=await PostalMime.parse(sent.raw)
  assert.equal(parsed.from?.address,alias.email)
  assert.equal(parsed.from?.name,'Studio')
  const server={smtpHost:'mail.breeze.test',smtpPort:465 as const,smtpLogin:userB,password:'fixture-only'}
  const other={...alias,email:'press@paper.example'}
  assert.equal((await api.saveAlias({...other,server:{...server,password:'invalid'}})).error,'smtpLogin')
  assert.equal((await api.list()).data?.[0].aliases?.length,1)
  const saved=await api.saveAlias({...other,server})
  const address=saved.data![0].aliases![1]
  assert.ok(!JSON.stringify(saved).includes('fixture-only'))
  assert.equal(fixture.deliveries.length,1)
  const primary=await api.change(address.id,'default')
  assert.equal(senderFor(makeDraft(),undefined,primary.data!)?.id,address.id)
  assert.equal(senderFor(makeDraft(letter),letter,primary.data!)?.id,first.id)
  assert.equal(senderFor(makeDraft(letter),{...letter,remote:{uid:9,validity:'9',recipients:[b.email]}},primary.data!)?.id,a.id)
  client.close()
  const {api:again}=await createMailbox(storage,wire)
  assert.deepEqual((await again.list()).data,primary.data)
  assert.ok((await again.send({...request,id:'letter-2',accountId:address.id})).data)
  assert.equal(fixture.deliveries[1].login,userB)
  assert.equal(fixture.deliveries[1].from,address.email)
  const paused=await again.change(a.id,'pause')
  assert.equal((await again.send({...request,id:'letter-3'})).error,'account')
  assert.equal(senderFor({...reply,accountId:first.id},letter,paused.data!),undefined)
  await again.change(a.id,'resume')
  const after=await again.change(address.id,'removeAlias')
  assert.equal(senderFor(makeDraft(),undefined,after.data!)?.id,a.id)
  assert.equal((await again.send({...request,id:'letter-3',accountId:address.id})).error,'account')
  assert.equal((await again.change(a.id,'remove')).data?.length,1)
  assert.equal((await again.send({...request,id:'letter-4'})).error,'account')
})

test('SMTP keeps blind copies out of the wire headers and retries only undelivered recipients', {timeout:25000},async t=>{
  const f=await loopback()
  t.after(()=>f.close())
  const {api}=await createMailbox({read:async()=>[],write:async()=>{}},mailTransport(async()=>true,f.settings))
  const a=(await api.save(setupFor(userA))).data![0]
  const draft={...makeDraft(),accountId:a.id,subject:'Design',text:'Please review.',
    to:userB+'； public@studio.example, reject@studio.example',cc:'review@river.example',bcc:'hidden@river.example;reject@river.example'}
  const result=await api.send(draft)
  assert.ok(result.data,result.error)
  assert.deepEqual(result.data.rejected,['reject@studio.example','reject@river.example'])
  assert.deepEqual(f.deliveries.map(m=>m.to),[userB,'public@studio.example','review@river.example','hidden@river.example'])
  for(const mail of f.deliveries){
    assert.doesNotMatch(mail.raw,/^bcc:|hidden@river|reject@river/im)
    assert.match(mail.raw,/^cc: review@river.example/im)
  }
  const after=recordDelivery({letters:[],drafts:[draft]},draft,a,result.data)
  assert.equal(after.letters[0].to,userB+', public@studio.example')
  assert.equal(after.letters[0].bcc,'hidden@river.example')
  assert.equal(after.drafts.length,1)
  const retry=after.drafts[0]
  assert.notEqual(retry.id,draft.id)
  assert.equal(retry.to,'reject@studio.example')
  assert.equal(retry.cc,undefined)
  assert.equal(retry.bcc,'reject@river.example')
  const again=await api.send({...retry,to:'',bcc:'another@river.example',accountId:a.id})
  assert.ok(again.data,again.error)
  assert.equal(f.deliveries.length,5)
  assert.equal(f.deliveries.at(-1)?.to,'another@river.example')
  assert.doesNotMatch(f.deliveries.at(-1)!.raw,/another@river|^bcc:/im)
  for(const fields of [
    {to:'',cc:'',bcc:''},{cc:userB.toUpperCase()},{bcc:'a@b.example\nCc: c@d.example'},
    {bcc:42},{to:Array.from({length:51},(_,i)=>i+'@test.example').join(',')},
  ])assert.equal((await api.send({...draft,...fields} as typeof draft)).error,'recipient')
  assert.equal(f.deliveries.length,5)
})

test('IMAP and SMTP do not authenticate when a server refuses the required TLS upgrade', {timeout:12000},async t=>{
  const log:string[]=[]
  async function plaintext(imap:boolean){
    const server=createServer(socket=>{
      socket.setEncoding('utf8')
      socket.on('error',()=>{})
      socket.write(imap?'* OK [CAPABILITY IMAP4rev1 AUTH=PLAIN] Hello\r\n':'220 test.local ESMTP\r\n')
      socket.on('data',raw=>{
        for(const line of String(raw).split('\r\n').filter(Boolean)){
          log.push(line)
          const tag=line.split(' ')[0]
          if(imap){
            if(/\sCAPABILITY/i.test(line))socket.write('* CAPABILITY IMAP4rev1 AUTH=PLAIN\r\n'+tag+' OK Listed\r\n')
            else socket.end(tag+' NO Encryption unavailable\r\n')
          }else if(line.startsWith('EHLO'))socket.write('250-test.local\r\n250 AUTH PLAIN\r\n')
          else socket.end('454 TLS unavailable\r\n')
        }
      })
      socket.setTimeout(2500,()=>socket.destroy())
    })
    const ready=once(server,'listening')
    server.listen(0,'127.0.0.1')
    t.after(()=>server.close())
    await ready
    return (server.address() as {port:number}).port
  }
  const imap=await plaintext(true),smtp=await plaintext(false)
  const account=newAccount({...setupFor(userA),imapPort:143,smtpPort:587},'test-account')
  const wire=mailTransport(async()=>true,{
    imapOptions:a=>({...imapOptions(a),host:'127.0.0.1',port:imap}),
    smtpOptions:a=>({...smtpOptions(a),host:'127.0.0.1',port:smtp as 587}),
  })
  const signal=AbortSignal.timeout(9000)
  await assert.rejects(wire.verify(account,signal))
  await assert.rejects(wire.verifySending!(account,signal))
  assert.ok(log.some(line=>line.startsWith('EHLO')))
  assert.ok(log.some(line=>line.includes('STARTTLS')))
  assert.ok(!log.some(line=>/AUTHENTICATE|LOGIN|^AUTH |fixture-only|@studio/.test(line)))
})
