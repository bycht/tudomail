import assert from 'node:assert/strict'
import test from 'node:test'
import {folderItems,type Letter} from '../src/model.ts'
import {inboxMode,makeInbox,inboxResults,type InboxFilter} from '../src/inboxView.ts'
import {demoInbox,refreshDemoProfile} from '../src/seed.ts'

test('An existing mailbox with no saved view starts in the classic list',()=>{
  for(const value of [undefined,null,'chats','list','',false,{}])assert.equal(inboxMode(value),'list')
  for(const value of ['topics','people'])assert.equal(inboxMode(value),value)
})

test('List keeps individual originals, Topics adds replies, and People spans subjects',()=>{
  const demo=demoInbox()
  const list=folderItems(demo.letters,'all')
  const box=makeInbox(demo.letters)
  const support=list.filter(l=>l.address==='support@claude.example')
  assert.deepEqual(support.map(l=>l.id),['support-4','support-1'])
  const thread=box.rows.find(r=>r.members.includes(support[0]))!
  assert.deepEqual(thread.members,support)
  assert.deepEqual(thread.discussion?.letters.map(l=>l.id),['support-1','support-2','support-3','support-4'])
  assert.equal(box.index.contacts.get(support[0].id)?.[0].letters.length,6)
  assert.deepEqual(folderItems(demo.letters,'all'),list)
  // An old demo, or a user who archived that thread, keeps its folder choices.
  const old={...demo,letters:demo.letters.map(l=>support.includes(l)?{...l,folder:'archive' as const}:l)}
  const saved=refreshDemoProfile('Alex',old).demo
  assert.deepEqual(folderItems(saved.letters,'all'),list.filter(l=>!support.includes(l)))
})

const lin='lin@studio.example'
const mail=(id:string,time:number,changes:Partial<Letter>={}):Letter=>({
  id,time,messageId:'<'+id+'@studio.example>',accountId:'work',from:'Lin',address:lin,
  subject:'Spring cover',text:id,folder:'inbox',kind:'read',...changes,
})
const reply=(id:string,time:number,parent:Letter,changes:Partial<Letter>={})=>mail(id,time,{
  subject:'Re: '+parent.subject,threadRefs:[...(parent.threadRefs||[]),parent.messageId!],...changes,
})
const sent={folder:'sent' as const,to:lin,address:'me@home.example',from:'Me',read:true}
const results=(letters:Letter[],f:InboxFilter='all',q='')=>inboxResults(makeInbox(letters),q,f,100000)

test('One inbox row per discussion, with a separate scope for inbox operations',()=>{
  const a=mail('initial',1,{folder:'archive'})
  const b=reply('feedback',3,a)
  const c=reply('change',6,b,{read:true})
  const d=reply('approved',9,c,sent)
  const e=mail('single',8,{subject:'Other'})
  const trash=reply('deleted',10,c,{folder:'trash'})
  const input=[a,c,d,trash,e,b]
  const box=makeInbox(input)
  assert.deepEqual(box.incoming.map(l=>l.id),['single','change','feedback'])
  assert.deepEqual(box.rows.map(r=>r.members.map(l=>l.id)),[['single'],['change','feedback']])
  assert.equal(box.rows[1].unread,1)
  assert.deepEqual(box.rows[1].discussion?.letters.map(l=>l.id),['initial','feedback','change','approved'])
  const archiveIds=new Set(box.rows[1].members.map(m=>m.id))
  const moved=input.map(m=>archiveIds.has(m.id)?{...m,folder:'archive' as const}:m)
  const next=makeInbox(moved)
  assert.deepEqual(next.incoming,[e])
  assert.equal(next.index.byLetter.get(d.id)?.letters.length,4)
  assert.equal(next.byId.get(d.id)?.folder,'sent')
  assert.equal(next.byId.get(trash.id)?.folder,'trash')
})

test('Sent-only and archived topics remain available by person without resurfacing in search',()=>{
  const a=mail('hidden',1,{folder:'archive',text:'old invoice'})
  const b=reply('answered',2,a,sent)
  const c=mail('new',3,{subject:'New year'})
  const box=makeInbox([a,b,c])
  assert.equal(box.index.people.length,1)
  assert.deepEqual(box.index.people[0].letters,[a,b,c])
  assert.deepEqual(inboxResults(box,'old invoice','all',100),[])
  assert.deepEqual(results([a,b,c],'discussion'),[])
  assert.equal(results([a,b,c],'all')[0].row.discussion,undefined)
  assert.deepEqual(results([a,b]),[])
})

test('A search may find an older reply, while filters apply to current inbox members',()=>{
  const a=mail('past',1,{folder:'archive',text:'old shade',files:['cover.pdf']})
  const b=reply('need',2,a,{kind:'reply',text:'approve cyan'})
  const c=reply('latest',3,b,{read:true,text:'finished proof'})
  const d=reply('sent',4,c,sent)
  const all=[c,d,b,a]
  assert.equal(results(all,'all','old shade')[0].hit?.id,'past')
  assert.equal(results(all,'discussion','cover.pdf')[0].hit?.id,'past')
  assert.equal(results(all,'all')[0].letter.id,'latest')
  assert.equal(results(all,'action')[0].hit?.id,'need')
  assert.equal(results(all,'unread')[0].hit?.id,'need')
  assert.deepEqual(results(all,'unread','finished proof'),[])
  assert.deepEqual(results(all,'action','old shade'),[])
  assert.deepEqual(results(all,'attachment'),[])
  assert.equal(results([...all,mail('receipt',5,{subject:'Receipt',files:['icon.png','bill.pdf'],inlineFiles:[0]})],'attachment').length,1)
  assert.deepEqual(results([mail('sig',6,{files:['icon.png'],inlineFiles:[0]})],'attachment'),[])
})

test('Mailbox selection scopes both participants and the related messages',()=>{
  const a=mail('work',1)
  const b=reply('home',2,a,{accountId:'home',subject:'Re: Spring cover',text:'home text'})
  const shared=mail('shared',3,{subject:'Both',copies:[{accountId:'home',uid:4,validity:'1'}]})
  const work=makeInbox([a,b,shared],undefined,'work')
  const home=makeInbox([a,b,shared],undefined,'home')
  assert.deepEqual(work.incoming,[shared,a])
  assert.deepEqual(home.incoming,[shared,b])
  assert.equal(work.byId.has(b.id),false)
  assert.equal(home.byId.has(a.id),false)
  assert.deepEqual(inboxResults(work,'home text','all',100),[])
  assert.equal(work.rows.every(r=>!r.discussion),true)
  assert.equal(home.rows.every(r=>!r.discussion),true)
})

test('A missing address and repeat notifications do not hide single messages',()=>{
  const a=mail('empty',1,{from:'Unknown',address:''})
  const b=mail('notification1',2,{subject:'Delivery update'})
  const c=mail('notification2',3,{subject:'Delivery update'})
  const box=makeInbox([a,b,c])
  assert.deepEqual(box.rows.map(r=>r.members[0]),[c,b,a])
  assert.deepEqual(inboxResults(box,'','discussion',100),[])
})
