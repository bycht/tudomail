import test from 'node:test'
import assert from 'node:assert/strict'
import type { MailAccount } from '../src/mailAccounts.ts'
import { getPhase, resultText, tasksFor, type Inbox, type Letter } from '../src/model.ts'
import { parseFile, parseRaw } from '../src/parse.ts'
import { recordUnsubscribe, submitUnsubscribes, subscriptionGroups, unsubscribeRequest } from '../src/unsubscribe.ts'

const accounts:MailAccount[]=['home','work'].map(id=>({
  id,name:id,email:id+'@example.org',paused:false,login:id,smtpLogin:id,
  imapHost:'imap.example.org',imapPort:993,smtpHost:'smtp.example.org',smtpPort:465,
}))
const url='https://news.example.com/unsubscribe?token=abc%2B123'
const list='List-Unsubscribe: <'+url+'>'
const post='List-Unsubscribe-Post: List-Unsubscribe=One-Click'
// The renderer only recognizes a candidate. The desktop verifier still needs the original bytes.
const signature='DKIM-Signature: v=1; h=from:list-unsubscribe:list-unsubscribe-post; b=placeholder'
function message(headers:string[]){
  return ['From: News <news@example.com>','To: home@example.org','Subject: Newsletter',
    ...headers,'Content-Type: text/html; charset=utf-8','','<a href="'+url+'">Unsubscribe</a>',''].join('\r\n')
}
function issue(uid:number,listId='weekly',accountId='home'):Letter{
  const link=url+'&issue='+uid
  return {id:accountId+'-'+uid,accountId,listId,remote:{uid,validity:'10'},time:uid,
    from:'News',address:'news@example.com',subject:'Newsletter',text:'Digest',folder:'inbox',
    kind:'newsletter',link,unsubscribe:{url:link,oneClick:true}}
}

test('Selection separates accounts, recipient aliases and lists, choosing the newest eligible issue per group',()=>{
  const old=issue(1),current=issue(2),ordinary=issue(3)
  ordinary.unsubscribe!.oneClick=false
  const alias=issue(4)
  alias.remote!.recipients=['alias@example.org']
  const work=issue(1,'weekly','work'),other=issue(5,'monthly')
  const groups=subscriptionGroups([old,work,alias,ordinary,current,other],accounts,true)
  assert.equal(groups.length,4)
  assert.deepEqual(groups[0].messages.map(l=>l.id),[ordinary.id,current.id,old.id])
  assert.deepEqual(groups.map(g=>g.letter.id),[current.id,work.id,alias.id,other.id])
  assert.deepEqual(groups[0].request,{url:current.link,remote:{accountId:'home',validity:'10',uid:2}})
})

test('Previously synced mail can request verification by UID using only an active, readable mailbox copy',()=>{
  const old={...issue(12),unsubscribe:undefined}
  assert.deepEqual(unsubscribeRequest(old,accounts),{url:old.link,remote:{accountId:'home',validity:'10',uid:12}})
  const paused=[{...accounts[0],paused:true},accounts[1]]
  assert.equal(unsubscribeRequest(old,paused),undefined)
  assert.equal(unsubscribeRequest({...old,remote:{...old.remote!,limited:true}},accounts),undefined)
  const copy={accountId:'work',validity:'21',uid:8}
  assert.deepEqual(unsubscribeRequest({...old,copies:[copy]},paused),{url:old.link,remote:copy})
  assert.equal(unsubscribeRequest({...old,remote:undefined},accounts),undefined)
  assert.equal(subscriptionGroups([old],accounts,false)[0].request,undefined)
})

test('Desktop imports retain exact bytes for verification and release them on submission',async()=>{
  const raw=message([list,post,signature])
  const eml=await parseFile(new File([raw],'issue.eml'),true)
  const pasted=await parseRaw(raw,undefined,undefined,true)
  for(const l of [eml,pasted]){
    assert.equal(l.unsubscribe?.recipient,'home@example.org')
    assert.equal(l.unsubscribeStatus,undefined)
    assert.equal(l.result,undefined)
    const [group]=subscriptionGroups([l],[],true)
    assert.deepEqual(group.request,{url,raw:new TextEncoder().encode(raw)})
    assert.equal(subscriptionGroups([l],[],false)[0].request,undefined)
    const next=recordUnsubscribe({letters:[l],drafts:[]},group,'submitted',50)
    assert.equal(next.letters[0].unsubscribe?.source,undefined)
    assert.equal(next.letters[0].result,'Unsubscribe requested')
  }
  const browser=await parseRaw(raw)
  assert.equal(browser.unsubscribe?.source,undefined)
  assert.equal(unsubscribeRequest(browser,[]),undefined)
})

test('Footer links, ordinary unsubscribe headers and unsigned one-click declarations stay manual',async()=>{
  for(const headers of [[],[list],[list,post],[post,signature]]){
    const l=await parseRaw(message(headers),undefined,undefined,true)
    assert.equal(l.unsubscribe?.source,undefined)
    for(const candidate of [l,{...l,accountId:'home',remote:{uid:4,validity:'10'}}]){
      const groups=subscriptionGroups([candidate],accounts,true)
      assert.equal(groups[0].url,url)
      assert.equal(groups[0].request,undefined)
      await submitUnsubscribes(groups,async()=>assert.fail('Unexpected request'),()=>assert.fail('Unexpected receipt'))
    }
  }
})

test('Batch receipts are independent, leave unchecked mail untouched and only allow retries after explicit failure',async()=>{
  const letters=[issue(1),issue(2),issue(3,'manual'),issue(4,'unknown'),issue(5,'failed'),issue(6,'other'),issue(7,'keep')]
  let inbox:Inbox={letters,drafts:[]}
  const chosen=subscriptionGroups(letters,accounts,true).filter(g=>g.letter.listId!=='keep')
  const sent:number[]=[]
  await submitUnsubscribes(chosen,async input=>{
    if(!('remote' in input))return assert.fail('Expected a mailbox reference')
    const {uid}=input.remote
    sent.push(uid)
    if(uid===3)return {data:'manual'}
    if(uid===4)throw new Error('Connection lost')
    if(uid===5)return {error:'offline'}
    return {data:'submitted'}
  },(g,status,time)=>{inbox=recordUnsubscribe(inbox,g,status,time)})
  assert.deepEqual(sent,[2,3,4,5,6])
  assert.deepEqual(inbox.letters.map(l=>l.unsubscribeStatus),['submitted','submitted','manual','unknown','failed','submitted',undefined])
  assert.equal(inbox.letters[6],letters[6])
  assert.ok(inbox.letters.every(l=>l.folder==='inbox'))
  const done=tasksFor(inbox.letters,Date.now(),'done','smart')
  assert.equal(done.length,1)
  assert.equal(resultText(done[0],false),'2 unsubscribe requests submitted')
  assert.deepEqual(inbox.letters.filter(l=>getPhase(l,Date.now())==='pending').map(l=>l.remote!.uid),[3,4,5,7])
  const reopened=inbox.letters.map(l=>({...l,result:undefined,finished:undefined}))
  assert.deepEqual(reopened.filter(l=>unsubscribeRequest(l,accounts)).map(l=>l.remote!.uid),[5,7])
})

test('Stopping a batch records the current receipt, keeps a separate offer open and skips later lists',async()=>{
  const offer:Letter={...issue(1),kind:'offer',link:'https://news.example.com/offer'}
  const next=issue(2,'monthly')
  let inbox:Inbox={letters:[offer,next],drafts:[]}
  const stop=new AbortController()
  const sent:string[]=[]
  await submitUnsubscribes(subscriptionGroups(inbox.letters,accounts,true),async input=>{
    sent.push(input.url)
    stop.abort()
    return {data:'submitted'}
  },(g,status,time)=>{inbox=recordUnsubscribe(inbox,g,status,time)},stop.signal)
  assert.deepEqual(sent,[offer.unsubscribe!.url])
  assert.equal(inbox.letters[0].unsubscribeStatus,'submitted')
  assert.equal(inbox.letters[0].result,undefined)
  assert.equal(inbox.letters[1],next)
})

test('Leaving the window stops a batch without recording false failures for unsent requests',async()=>{
  const selected=subscriptionGroups([issue(1),issue(2,'other')],accounts,true)
  let calls=0
  const stopped=await submitUnsubscribes(selected,async()=>{calls++;return {error:'unavailable'}},()=>assert.fail('No receipt'))
  assert.equal(stopped,'unavailable')
  assert.equal(calls,1)
})
