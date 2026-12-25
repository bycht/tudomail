import test from 'node:test'
import assert from 'node:assert/strict'
import {assignLabels,colors,deliveredTo,identityFor,mailboxIdentities,ownerOf} from '../src/identities.ts'
import {mergePage,recordDelivery,withoutAccount,type MailAccount} from '../src/mailAccounts.ts'
import {reconcileFollowUps,replyTargets,scheduleFollowUp,waiting} from '../src/followUp.ts'
import {day,folderItems,makeDraft,moveLetter,tasksFor,type Draft,type Inbox,type Letter} from '../src/model.ts'
import {parseRaw} from '../src/parse.ts'
import {loopback,setupFor,message,userA,userB} from './mailFixture.ts'
import {createMailbox} from '../desktop/mail/service.ts'
import {mailTransport} from '../desktop/mail/transport.ts'
import {newCodes} from '../src/notices.ts'

const alias={id:'alias',email:'alias@studio.example',name:'Nina'}
const a:MailAccount={...setupFor(userA),id:'a',paused:false,aliases:[alias]}
const b:MailAccount={...setupFor(userB),id:'b',paused:false}
const now=new Date(2026,11,30,14,30).getTime()
const draft:Draft={...makeDraft(),time:now-day,to:userB,subject:'Review',text:'When works?',followDays:3}
const empty:Inbox={letters:[],drafts:[]}
const receipt={time:now,messageId:'<sent@studio.example>'}
const sent=recordDelivery(empty,draft,alias,receipt,a.id).letters[0]
const answer:Letter={id:'answer',messageId:'<answer@river.example>',accountId:a.id,remote:{uid:1,validity:'1'},
  from:'Design',address:userB,subject:'Re: Review',text:'Tomorrow',time:now+1,kind:'read',folder:'inbox',
  replyTargets:[receipt.messageId],contentDigest:'same'}

test('mailbox identity survives default changes, aliases, copies and removal without changing SMTP',()=>{
  const labels=assignLabels([a,b],{})
  assert.notEqual(labels.a.tone,labels.b.tone)
  labels.a={tone:2,label:'工作'}
  assert.equal(assignLabels([b,a],labels),labels)
  assert.equal(ownerOf([a,b],alias.id),a)
  assert.deepEqual(mailboxIdentities([a,b],labels,sent),[{color:colors[2][1],name:'工作',email:userA,id:a.id}])
  assert.equal(sent.from,alias.name)
  assert.equal(sent.address,alias.email)
  const copy={...answer,copies:[{...answer.remote!,accountId:b.id}]}
  assert.equal(deliveredTo(copy,b.id),true)
  assert.equal(deliveredTo(sent,a.id),true)
  assert.deepEqual(mailboxIdentities([b,a],labels,copy).map(i=>i.name),['工作',userB])
  const left=withoutAccount({...empty,letters:[sent,copy]},a.id)
  assert.equal(left.letters[1].accountId,b.id)
  assert.equal(left.letters[0].followUp,undefined)
  assert.deepEqual(assignLabels([b],labels),{b:labels.b})
  const many=Array.from({length:12},(_,i)=>({...a,id:String(i)}))
  const extended=assignLabels(many,{})
  assert.equal(new Set(many.map(m=>identityFor(m,extended).color)).size,many.length)
})

test('opt-in timers start on delivery, advance by calendar days and stay in Sent',()=>{
  assert.equal(scheduleFollowUp(makeDraft(),now),undefined)
  const scheduled=new Date(2027,0,2,14,30).getTime()
  assert.equal(sent.followUp?.due,scheduled)
  const saved=recordDelivery({...empty,drafts:[draft]},draft,alias,receipt,a.id)
  assert.equal(recordDelivery(saved,draft,alias,receipt,a.id),saved)
  assert.equal(saved.drafts.length,0)
  assert.equal(tasksFor([sent],scheduled-1,'later','smart').length,1)
  assert.equal(tasksFor([sent],scheduled-1,'pending','smart').length,0)
  assert.equal(tasksFor([sent],scheduled,'pending','smart')[0].item,sent)
  assert.equal(folderItems([sent],'all').length,0)
  assert.equal(folderItems([sent],'sent')[0],sent)
  assert.equal(moveLetter(sent,'trash').followUp,undefined)
  const next=makeDraft({...sent,cc:'cc@river.example',bcc:'private@river.example'})
  assert.equal(next.to,userB)
  assert.equal(next.accountId,alias.id)
  assert.equal(next.bcc,undefined)
  assert.equal(next.cc,undefined)
  assert.equal(next.subject,'Re: Review')
  assert.equal(recordDelivery(saved,next,alias,{...receipt,messageId:'<second@studio.example>'},a.id).letters[1].followUp,undefined)
})

test('only a threaded reply from an accepted recipient in the sending mailbox ends a timer',()=>{
  for(const change of [
    {replyTargets:undefined},{replyTargets:['<unrelated@studio.example>']},{address:'stranger@river.example'},
    {accountId:b.id},{remote:undefined},{address:alias.email},
  ]){
    const items=[sent,{...answer,...change}]
    assert.equal(reconcileFollowUps(items),items)
  }
  const partial=recordDelivery(empty,{...draft,cc:'other@river.example'},a,{...receipt,rejected:[userB]})
  assert.equal(partial.drafts[0].to,userB)
  assert.ok(waiting(reconcileFollowUps([...partial.letters,answer])[0]))
  assert.equal(reconcileFollowUps([...partial.letters,{...answer,address:'OTHER@river.example'}])[0].followUp?.replyId,answer.id)
  const early=recordDelivery({...empty,letters:[answer]},draft,alias,receipt,a.id)
  assert.equal(early.letters[0].followUp?.replyId,answer.id)
  assert.equal(tasksFor(early.letters,now+5*day,'pending','smart').length,0)
  const elsewhere={...answer,id:'copy',accountId:b.id}
  const merged=mergePage({...empty,letters:[sent,elsewhere]},a.id,{letters:[answer],cursor:{high:1,validity:'1'}},now)
  assert.equal(merged.letters.length,2)
  assert.equal(merged.letters[0].followUp?.replyId,'copy')
})

test('MIME reply matching ignores quotations, auto replies, reports, lists and unrelated subjects',async()=>{
  const parse=(header:string)=>parseRaw(['From: '+userB,'Subject: Re: Review',header,'','Quoted '+receipt.messageId].join('\r\n'))
  const refs='References: <old@river.example>\r\n '+receipt.messageId
  assert.deepEqual((await parse(refs)).replyTargets,['<old@river.example>',receipt.messageId])
  assert.deepEqual((await parse('Auto-Submitted: no\r\nIn-Reply-To: '+receipt.messageId)).replyTargets,[receipt.messageId])
  assert.equal((await parse('X-Other: '+receipt.messageId)).replyTargets,undefined)
  for(const header of ['Auto-Submitted: auto-replied','X-Autoreply: yes','X-Autorespond: true','List-Id: <list.example>','Precedence: bulk','Content-Type: multipart/report']){
    assert.equal((await parse(refs+'\r\n'+header)).replyTargets,undefined,header)
  }
  assert.equal(replyTargets([{key:'references',value:'<'+('x'.repeat(300))+'>'}]),undefined)
})

test('local SMTP to IMAP round trip resolves its reminder and exposes only a new sign-in code',{timeout:15000},async t=>{
  const fixture=await loopback()
  const box=await createMailbox({read:async()=>[],write:async()=>{}},mailTransport(async()=>false,fixture.settings))
  t.after(()=>{box.close();fixture.close()})
  const {api}=box
  assert.ok((await api.save(setupFor(userA))).data)
  const accounts=await api.save(setupFor(userB))
  assert.ok(accounts.data)
  const [one,two]=accounts.data
  const first=(await api.sync(one.id)).data!
  const second=(await api.sync(two.id)).data!
  let local=mergePage(empty,one.id,first,Date.now())
  const msg={...draft,accountId:one.id,id:crypto.randomUUID()}
  const accepted=await api.send({id:msg.id,to:userB,subject:msg.subject,text:msg.text,accountId:one.id})
  assert.ok(accepted.data)
  local=recordDelivery(local,msg,one,accepted.data)
  const incoming=(await api.sync(two.id,second.cursor)).data!.letters[0]
  assert.equal(incoming.messageId,accepted.data.messageId)
  const response=await api.send({id:crypto.randomUUID(),to:userA,subject:'Different subject',text:'Yes',accountId:two.id,inReplyTo:incoming.messageId})
  assert.ok(response.data)
  fixture.push(userA,{uid:60,source:message(60,userA,'Your sign-in code','Your sign-in code is 001277, valid for 5 minutes.')})
  const page=(await api.sync(one.id,first.cursor)).data!
  const updated=mergePage(local,one.id,page,Date.now())
  const reply=updated.letters.find(l=>l.messageId===response.data.messageId)
  assert.ok(reply)
  assert.equal(updated.letters.find(l=>l.id==='sent-'+msg.id)?.followUp?.replyId,reply.id)
  assert.deepEqual(newCodes(local,updated,Date.now()).map(l=>l.code),['001277'])
  assert.equal(fixture.deliveries.length,2)
})
