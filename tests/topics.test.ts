import assert from 'node:assert/strict'
import test from 'node:test'
import {chatIndex,subjectOf} from '../src/topics.ts'
import {chatTarget,conversations,importDirection} from '../src/contacts.ts'
import {makeInbox} from '../src/inboxView.ts'
import {receivedFromSelf,selfSender} from '../src/selfMail.ts'
import type {MailAccount} from '../src/mailAccounts.ts'
import {parseRaw} from '../src/parse.ts'
import {maxReferences,referencesFor,threadReferences} from '../src/threadHeaders.ts'
import {makeDraft,type Letter} from '../src/model.ts'
import {mergeSentPage,recordDelivery} from '../src/mailAccounts.ts'
import {addThreadInfo,missingThreads} from '../src/threadHistory.ts'
import {validateDelivery} from '../desktop/mail/settings.ts'
import {fetchPage} from '../desktop/mail/receive.ts'

const me='me@home.example',lin='lin@studio.example',song='song@photo.example'
const day=86400_000
const item=(id:string,time:number,changes:Partial<Letter>={}):Letter=>({
  id,time,messageId:'<'+id+'@studio.example>',address:lin,from:'Lin',accountId:'work',
  subject:'Spring cover',text:id,folder:'inbox',kind:'read',...changes,
})
const sent=(id:string,time:number,changes:Partial<Letter>={})=>item(id,time,{
  folder:'sent',from:'Me',address:me,to:lin,read:true,...changes,
})
const source=(threadId:string)=>({threadId,uid:2,validity:'1'})
const ids=(g:{letters:Letter[]})=>g.letters.map(l=>l.id)

test('A self-addressed report synced through both folders has one readable turn and no discussion',async()=>{
  const bytes=Buffer.from(['From: Me <'+me+'>','To: '+me,'Subject: Daily report','Message-ID: <report@home.example>',
    'Date: Fri, 25 Dec 2026 00:00:00 +0800','','Today’s report'].join('\r\n'))
  const client={fetchAll:async(_range:string,query:{source?:boolean})=>query.source?[{uid:1,source:bytes}]:
    [{uid:1,seq:1,threadId:'845',size:bytes.length}]}
  const load=async(sent:boolean)=>(await fetchPage(client as unknown as Parameters<typeof fetchPage>[0],'work',
    {exists:1,uidNext:2,uidValidity:1n},undefined,false,new AbortController().signal,undefined,sent)).letters[0]
  const incoming=await load(false),outgoing=await load(true)
  for(const letters of [[incoming,outgoing],[outgoing,incoming]]){
    const box=makeInbox(letters)
    const {people,topics,contacts}=box.index
    assert.equal(people.length,1)
    assert.deepEqual(ids(people[0]),[incoming.id])
    assert.equal(people[0].letters[0],incoming)
    assert.equal(people[0].unread,1)
    assert.equal(contacts.get(outgoing.id)?.[0],people[0])
    assert.deepEqual(topics,[])
    assert.equal(box.rows[0].discussion,undefined)
    assert.equal(box.byId.get(outgoing.id),outgoing)
    assert.equal(box.byId.get(incoming.id),incoming)
    assert.equal(incoming.read,false)
  }
})

test('Self mail keeps the real parent, including a local receipt, alias, archive and late reply',()=>{
  const report=sent('report',1,{to:me,accountId:'alias',mailboxId:'work',text:'Notes\r\nHere',files:['notes.pdf']})
  const inbox=item('in',2,{address:me.toUpperCase(),messageId:report.messageId,text:'Notes\nHere',folder:'archive',
    read:true,files:['notes.pdf'],remote:{...source('daily'),recipients:[me]}})
  const reply=sent('reply',3,{to:me,reference:report.id,subject:'More information'})
  const index=chatIndex([reply,inbox,report])
  assert.deepEqual(ids(index.people[0]),['in','reply'])
  assert.deepEqual(ids(index.byLetter.get('report')!),['in','reply'])
  assert.equal(index.byLetter.get('in'),index.byLetter.get('report'))
  assert.equal(index.turnId('report'),'in')
  assert.equal(index.sentByTurn.get('in'),report)
  assert.equal(index.people[0].unread,0)
  assert.deepEqual(ids(conversations([report,inbox])[0]),['in'])
  const next={...reply,reference:undefined,threadRefs:[report.messageId!]}
  assert.deepEqual(chatIndex([report,inbox,next]).topics.map(ids),[['in','reply']])
})

test('Self mail never hides other recipients, unrelated mailboxes, ambiguous copies or different content',()=>{
  const report=sent('report',1,{to:me,text:'Report',contentDigest:'full'})
  const inbox=item('in',1,{address:me,messageId:report.messageId,text:'Report',contentDigest:'full',
    remote:{...source('one'),recipients:[me]}})
  for(const patch of [{to:lin,cc:me},{to:me+', '+lin},{cc:lin},{bcc:lin},{accountId:'other'},{address:lin},
    {subject:'Other'},{messageId:'<next@studio.example>'},{contentDigest:'changed'},{text:'Correction'},
    {files:['new.pdf']},{remote:{...source('one'),sent:true,limited:true}}]){
    const changed={...report,...patch}
    const group=chatIndex([inbox,changed]).people.find(p=>p.addresses.includes(me))!
    assert.equal(group.letters.length,2,JSON.stringify(patch))
  }
  assert.equal(chatIndex([inbox,{...inbox,id:'another'},report]).people[0].letters.length,3)
  assert.equal(chatIndex([inbox,{...report,id:'another'},report]).people[0].letters.length,3)
  const shared={...inbox,copies:[{...source('two'),accountId:'two'}]}
  const other={...report,id:'another',accountId:'two'}
  assert.equal(chatIndex([shared,report,other]).people[0].letters.length,3)
  assert.deepEqual(ids(makeInbox([shared,report,other],undefined,'two').index.people[0]),['in'])
  assert.equal(chatIndex([inbox,{...report,folder:'trash',previous:'sent'}]).people[0].letters[0],inbox)
  assert.equal(chatIndex([report,{...inbox,folder:'trash'}]).people[0].letters[0],report)
})

test('Without a Message-ID, only a matching provider thread, recipient, timestamp and content suffice',()=>{
  const report=sent('report',1,{to:me,messageId:undefined,remote:{...source('one'),sent:true}})
  const inbox=item('in',1,{address:me,messageId:undefined,text:report.text,remote:{...source('one'),recipients:[me]}})
  assert.deepEqual(ids(chatIndex([report,inbox]).people[0]),['in'])
  for(const change of [{remote:{...source('two'),recipients:[me]}},{remote:source('one')},{time:2},{text:'New report'}])
    assert.equal(chatIndex([report,{...inbox,...change}]).people[0].letters.length,2)
})

test('Partially synced self mail never makes recurring subjects into replies',()=>{
  const a=sent('first',1,{to:me,remote:{...source('one'),sent:true}})
  const b=sent('second',day,{to:me,remote:{...source('two'),sent:true}})
  const incoming=item('in',day,{address:me,text:b.text,messageId:b.messageId})
  assert.equal(chatIndex([a,b,incoming]).topics.length,0)
  const replyTitle='Re: '+a.subject
  assert.equal(chatIndex([a,{...b,subject:replyTitle},{...incoming,subject:replyTitle}]).topics.length,0)
  assert.deepEqual(chatIndex([a,{...b,reference:a.id},incoming]).topics.map(ids),[['first','in']])
})

test('An inbox-only self card requires a matching connected identity and a single recipient',()=>{
  const accounts=[{id:'work',email:lin,aliases:[{id:'alias',email:me}]}] as MailAccount[]
  const inbox=item('in',1,{address:me.toUpperCase(),remote:{...source('self'),recipients:[me]}})
  assert.equal(selfSender(inbox,accounts)?.id,'alias')
  assert.equal(receivedFromSelf(inbox,accounts),true)
  assert.equal(receivedFromSelf(inbox,[]),false)
  assert.equal(receivedFromSelf({...inbox,accountId:'other'},accounts),false)
  assert.equal(receivedFromSelf({...inbox,remote:{...source('self'),recipients:[me,song]}},accounts),false)
})

test('One contact has interleaved subjects. One discussion can include several contacts and each turn appears once',()=>{
  const a=item('a',1,{folder:'archive',history:true,read:true})
  const b=sent('b',2,{accountId:'alias',mailboxId:'work',reference:a.id,cc:song,bcc:'hidden@private.example'})
  const c=item('c',3,{subject:'Photo shoot'})
  const d=sent('d',4,{subject:'Re: Photo shoot',reference:c.id})
  const e=item('e',5,{from:'Song',address:song,threadRefs:[b.messageId!],subject:'回复：Cover photo'})
  const f=item('f',6,{replyTargets:[e.messageId!],subject:'Re: Cover photo'})
  const letters=[f,c,e,b,d,a,item('trash',8,{folder:'trash',threadRefs:[a.messageId!]})]
  const {people,topics,byLetter}=chatIndex(letters)
  assert.equal(people.length,2)
  assert.deepEqual(people.map(ids),[['a','b','c','d','f'],['b','e']])
  assert.deepEqual(topics.map(ids),[['a','b','e','f'],['c','d']])
  const discussion=byLetter.get('e')!
  assert.equal(discussion.name,'Spring cover')
  assert.equal(discussion.unread,2)
  assert.deepEqual(discussion.addresses,[lin,song])
  assert.deepEqual(discussion.people.map(g=>g.name),['Lin','Song'])
  assert.equal(byLetter.size,6)
  assert.equal(chatTarget(e,discussion),song)
  assert.equal(chatTarget(b,discussion),undefined)
  assert.equal(chatTarget({...f,replyTo:song},discussion),undefined)
  assert.equal(chatTarget(f,discussion,{...makeDraft(f),to:song}),undefined)
  assert.equal(chatIndex(letters).topics,topics)
  const renamed=chatIndex(letters,{links:{},names:{[people[0].key]:'Studio'}})
  assert.equal(renamed.byLetter.get('f')?.people[0].name,'Studio')
  assert.deepEqual(letters.map(l=>l.id),['f','c','e','b','d','a','trash'])
})

test('Missing roots, sibling replies, late history and a change of subject all retain membership',()=>{
  const a=item('a',1,{history:true})
  const b=item('b',2,{address:song,from:'Song',threadRefs:[a.messageId!],subject:'My branch'})
  const c=item('c',3,{threadRefs:[a.messageId!],subject:'Another branch'})
  const d=sent('d',4,{reference:b.id,subject:'Re: My branch',to:song})
  const first=chatIndex([c,b,d])
  assert.deepEqual(ids(first.byLetter.get('d')!),['b','c','d'])
  assert.deepEqual(ids(chatIndex([c,b,d,a]).byLetter.get('d')!),['a','b','c','d'])
  assert.deepEqual(ids(chatIndex([c,b,d,{...a,folder:'trash'}]).byLetter.get('c')!),['b','c','d'])
})

test('Provider thread IDs and References are mailbox scoped, including aliases and a shared delivered copy',()=>{
  const a=item('a',1,{remote:source('44'),copies:[{...source('66'),accountId:'two'}]})
  const b=sent('b',2,{subject:'Revised',accountId:'alias',mailboxId:'work',remote:{...source('44'),sent:true}})
  const c=item('c',3,{accountId:'elsewhere',remote:source('44'),threadRefs:[a.messageId!]})
  const d=item('d',4,{accountId:'two',remote:source('66'),address:song,subject:'Updated'})
  const e=item('e',5,{accountId:'two',threadRefs:[a.messageId!],subject:'Complete'})
  const index=chatIndex([a,b,c,d,e])
  assert.deepEqual(index.topics.map(ids),[['a','b','d','e']])
  assert.ok(!index.byLetter.has('c'))
  const duplicate=item('duplicate',2,{address:song,messageId:a.messageId})
  assert.equal(chatIndex([a,duplicate,item('orphan',3,{threadRefs:[a.messageId!]})]).topics.length,0)
})

test('Conservative subject recovery respects actual replies, account boundaries, dates and independent roots',()=>{
  assert.equal(subjectOf(' 回复： RE[2]:  返信:   下周的拍摄  '),'下周的拍摄')
  const a=item('a',1)
  const b=item('b',2,{subject:'回复： Spring   COVER'})
  const c=sent('c',3,{subject:'Re: Spring cover',reference:b.id})
  const d=item('d',40*day,{subject:'回复：Spring Cover'})
  const e=item('e',41*day,{subject:'Re: Spring cover',accountId:'home'})
  assert.deepEqual(chatIndex([e,d,c,b,a]).topics.map(ids),[['a','b','c']])
  const f=sent('f',2,{subject:'Spring cover'})
  assert.deepEqual(chatIndex([a,f]).topics.map(ids),[['a','f']])
  for(const change of [{from:'Song',address:song},{accountId:'home'},{subject:'Spring cover'},
    {subject:'Fwd: Spring cover'},{threadRefs:['<unrelated@work.example>']},{kind:'newsletter' as const},
    {kind:'otp' as const},{code:'470923'},{listId:'announce'}]){
    assert.equal(chatIndex([a,{...b,...change}]).topics.length,0,JSON.stringify(change))
  }
  for(const subject of ['','(No subject)','（无主题）','Fwd: Spring cover']){
    assert.equal(chatIndex([{...a,subject},{...b,subject:'回复：'+subject}]).topics.length,0)
  }
  assert.equal(chatIndex([{...a,remote:source('first')},{...b,remote:source('other')}]).topics.length,0)
  assert.equal(chatIndex([a,{...b,subject:'First'},sent('multi',3,{cc:song}),item('x',2,{address:song})]).topics.length,0)
})

test('Organization histories can contain several discussions, and calendar or task updates stay in context',()=>{
  const a=item('a',1,{address:'support@claude.ai',from:'Claude Support',kind:'action'})
  const b=item('b',2,{address:'billing@anthropic.com',from:'Billing',subject:'Re: Spring cover'})
  const c=item('c',3,{address:a.address,subject:'Meeting moved',replaces:a.id,kind:'action'})
  const event={uid:'event',instance:'one',sequence:1,cancelled:false}
  const d=item('d',4,{subject:'Friday',invitation:event})
  const e=item('e',5,{subject:'Cancelled',invitation:{...event,sequence:2,cancelled:true}})
  const f=item('f',6,{subject:'Another week',invitation:{...event,instance:'two'}})
  const index=chatIndex([a,b,c,d,e,f])
  assert.equal(index.people.length,2)
  assert.deepEqual(index.topics.map(ids),[['d','e'],['a','b','c']])
})

test('A missing header cannot bridge provider discussions. Repeated codes and standalone bulletins stay in People',()=>{
  const a=item('a',1,{remote:source('first')})
  const b=sent('b',2,{subject:'Re: Spring cover'})
  const c=item('c',3,{remote:source('second'),subject:'Re: Spring cover'})
  assert.deepEqual(chatIndex([a,b,c]).topics.map(ids),[['a','b']])
  for(const kind of ['newsletter','otp'] as const){
    const index=chatIndex([{...a,kind},{...c,remote:a.remote,kind}])
    assert.equal(index.people[0].letters.length,2)
    assert.equal(index.topics.length,0)
  }
  const list=[{...a,kind:'newsletter' as const},{...c,kind:'newsletter' as const,threadRefs:[a.messageId!]}]
  assert.deepEqual(chatIndex(list).topics.map(ids),[['a','c']])
})

test('EML imports and server Sent keep conversation headers. List replies never become a follow-up receipt',async()=>{
  const source=['From: Me <'+me+'>','To: Lin <'+lin+'>','Subject: Changed','Message-ID: <out@home.example>',
    'In-Reply-To: <last@studio.example>','References: <first@studio.example>',' <last@studio.example>',
    'List-Id: Studio <announcements.studio.example>','','See you.'].join('\r\n')
  const parsed=await parseRaw(source)
  const imported=importDirection(parsed,me)
  const sent=await parseRaw(source,0,[],false,true)
  for(const l of [parsed,imported,sent]){
    assert.deepEqual(l.threadRefs,['<first@studio.example>','<last@studio.example>'])
    assert.equal(l.replyTargets,undefined)
  }
  assert.equal(imported.folder,'sent')
  assert.deepEqual(referencesFor(imported),[...sent.threadRefs!,sent.messageId])
  assert.equal(threadReferences([{key:'subject',value:'<fake@example.com>'}]),undefined)
})

test('IMAP fetch requests provider thread IDs and retains references on both full and envelope-only sent copies',async()=>{
  const bytes=Buffer.from(['From: Me <'+me+'>','To: '+lin,'Subject: Re: Design','Message-ID: <test@home.example>',
    'In-Reply-To: <last@studio.example>','References: <root@studio.example>','','Thanks'].join('\r\n'))
  const client={fetchAll:async(_range:string,query:{source?:boolean,threadId?:boolean})=>{
    if(query.source)return [{uid:1,source:bytes}]
    assert.equal(query.threadId,true)
    return [{uid:1,seq:1,threadId:'845',size:bytes.length},{uid:2,seq:2,threadId:'846',
      envelope:{subject:'Long',from:[{address:me}],to:[{address:lin}],inReplyTo:'<older@studio.example>'}}]
  }}
  const page=await fetchPage(client as unknown as Parameters<typeof fetchPage>[0],'work',
    {exists:2,uidNext:3,uidValidity:1n},undefined,false,new AbortController().signal,undefined,true)
  assert.deepEqual(page.letters.map(l=>l.remote?.threadId),['846','845'])
  assert.deepEqual(page.letters.map(l=>l.threadRefs),[['<older@studio.example>'],['<root@studio.example>','<last@studio.example>']])
  assert.ok(page.letters.every(l=>l.folder==='sent'&&!l.replyTargets))
})

test('Replies retain a bounded root-to-parent header and the delivered copy can be indexed without a server round trip',()=>{
  const ids=Array.from({length:90},(_,i)=>'<msg'+i+'@studio.example>')
  const chain=threadReferences([{key:'references',value:ids.join(' ')}])!
  assert.equal(chain.length,maxReferences)
  assert.equal(chain[0],ids[0])
  assert.equal(chain.at(-1),ids.at(-1))
  const parent=item('parent',1,{threadRefs:chain})
  const references=referencesFor(parent)!
  assert.equal(references.length,maxReferences)
  assert.equal(references[0],ids[0])
  assert.equal(references.at(-1),parent.messageId)
  const draft={...makeDraft(parent),text:'See you then'}
  const request={id:draft.id,accountId:'work',subject:draft.subject,to:draft.to,text:draft.text,inReplyTo:parent.messageId,references}
  assert.deepEqual(validateDelivery(request).references,references)
  for(const invalid of [[],[ids[0]],[...ids,parent.messageId!],['<bad>\n',parent.messageId!]]){
    assert.throws(()=>validateDelivery({...request,references:invalid}))
  }
  const box=recordDelivery({letters:[parent],drafts:[draft]},draft,{email:me,id:'alias',name:'Me'},
    {time:2,messageId:'<accepted@home.example>'},'work')
  assert.deepEqual(box.letters[0].threadRefs,references)
  assert.equal(chatIndex(box.letters).byLetter.get(parent.id)?.letters.length,2)
})

test('Only unindexed legacy sources in the current mailbox are upgraded, leaving reading state, bodies and tasks alone',()=>{
  const a=item('a',1,{remote:{uid:1,validity:'9'},copies:[{uid:3,validity:'4',accountId:'home'}]})
  const b=sent('b',2,{remote:{uid:1,validity:'7',sent:true},subject:'Changed title'})
  const current=item('c',3,{remote:{uid:2,validity:'9',threadId:null},subject:'Recent'})
  const stale=item('d',4,{remote:{uid:3,validity:'8'}})
  const box={letters:[a,b,current,stale],drafts:[],cursors:{work:{high:4,validity:'9'},home:{high:3,validity:'4'}},
    sentCursors:{work:{high:1,validity:'7'}}}
  const queries=missingThreads(box,'work')
  assert.deepEqual(queries.map(q=>[q.sent,q.validity,q.uids]),[[true,'7',[1]],[false,'9',[1]]])
  const next=addThreadInfo(box,queries[0],[{uid:1,threadId:'srv',refs:[a.messageId!]}])
  assert.equal(next.letters[0],a)
  assert.deepEqual(next.letters[1],{...b,remote:{...b.remote,threadId:'srv'},threadRefs:[a.messageId]})
  assert.deepEqual(chatIndex(next.letters).topics.map(ids),[['a','b']])
  assert.equal(addThreadInfo(next,queries[0],[]),next)
  assert.equal(addThreadInfo(next,{...queries[1],validity:'8'},[]),next)
  const finished=addThreadInfo(next,queries[1],[])
  assert.deepEqual(missingThreads(finished,'work'),[])
  const copy=addThreadInfo(finished,missingThreads(finished,'home')[0],[{uid:3,threadId:'home-topic'}])
  assert.equal(copy.letters[0].copies?.[0].threadId,'home-topic')
  assert.equal(copy.letters[0].remote?.threadId,null)
  assert.equal(copy.letters[0].read,undefined)
  assert.equal(copy.letters[0].replyTargets,undefined)
  assert.deepEqual(missingThreads(copy,'home'),[])
  const many=Array.from({length:203},(_,i)=>item(String(i),i,{remote:{validity:'9',uid:i+1}}))
  assert.deepEqual(missingThreads({...box,letters:many},'work').map(q=>q.uids.length),[100,100,3])
})

test('The SMTP receipt and the server copy share one turn and retain the provider topic in both arrival orders',()=>{
  const a=item('a',1,{remote:source('provider')})
  const draft={...makeDraft(),to:lin,subject:'Different title',text:'Delivered'}
  const receipt={time:2,messageId:'<sent@home.example>'}
  const account={id:'work',email:me,name:'Me'}
  const box={letters:[a],drafts:[draft]}
  const saved=recordDelivery(box,draft,account,receipt)
  const copy={...saved.letters[0],id:'remote',remote:{sent:true,...source('provider')}}
  const page={letters:[copy],cursor:{high:2,validity:'1'}}
  const late=mergeSentPage(saved,'work',page)
  const early=recordDelivery(mergeSentPage(box,'work',page),draft,account,receipt)
  for(const next of [early,late]){
    assert.equal(next.letters.length,2)
    assert.equal(next.letters[0].remote,undefined)
    assert.equal(next.letters[0].sentThreadId,'provider')
    assert.equal(chatIndex(next.letters).byLetter.get('a')?.letters.length,2)
  }
})
