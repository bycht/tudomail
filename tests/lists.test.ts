import assert from 'node:assert/strict'
import test from 'node:test'
import {archiveRule,type Inbox,type Letter} from '../src/model.ts'
import {inboxMode} from '../src/inboxMode.ts'
import {contactOf} from '../src/topics.ts'
import {counts,doneToday,flowOf,groupsOf,isSelf,issues,lastOf,mattersOf,subscriptions,talkById,talksOf,unreadOf,within,type Scope} from '../src/lists.ts'

const now=new Date(2027,0,8,16,0).getTime(),hour=3600_000,day=24*hour
const lin='lin@studio.example',me='me@home.example'
const mail=(id:string,time:number,changes:Partial<Letter>={}):Letter=>({
  id,time,messageId:'<'+id+'@studio.example>',accountId:'work',from:'Lin',address:lin,
  subject:id,text:id,folder:'inbox',kind:'read',...changes,
})
const reply=(id:string,time:number,parent:Letter,changes:Partial<Letter>={})=>mail(id,time,{
  subject:'Re: '+parent.subject,threadRefs:[...(parent.threadRefs||[]),parent.messageId!],...changes,
})
const sent={folder:'sent' as const,to:lin,address:me,from:'Me',read:true}
const scope=(letters:Letter[],view:Partial<Scope['view']>={},box:Partial<Inbox>={}):Scope=>({now,box:{letters,drafts:[],...box},
  view:{place:'inbox',mode:'list',from:'inbox',open:undefined,back:undefined,only:undefined,mailbox:undefined,tab:undefined,...view} as Scope['view']})
const lines=(s:Scope)=>groupsOf(s).map(g=>[g.name,g.ids])

test('An existing mailbox with no saved view starts in the classic list',()=>{
  for(const value of [undefined,null,'chats','list','',false,{}])assert.equal(inboxMode(value),'list')
  for(const value of ['topics','people'])assert.equal(inboxMode(value),value)
})

test('The inbox is a list of single emails by day, with pinned ones first and sleeping ones away',()=>{
  const letters=[mail('now',now-hour),mail('night',now-day),mail('week',now-5*day),mail('old',now-70*day),
    mail('asleep',now-2*hour,{later:now+hour}),mail('awake',now-3*hour,{later:now-hour}),
    mail('filed',now-hour,{folder:'archive',finished:now}),mail('gone',now-hour,{folder:'trash'}),mail('mine',now-hour,sent)]
  assert.deepEqual(lines(scope(letters)),[['Today',['now','awake']],['Yesterday',['night']],['Earlier',['week']],['October 2026',['old']]])
  const pinned=letters.map(l=>l.id==='old'?{...l,pinned:now}:l)
  assert.deepEqual(lines(scope(pinned)),[['Pinned',['old']],['Today',['now','awake']],['Yesterday',['night']],['Earlier',['week']]])
  assert.deepEqual(groupsOf(scope(letters),'later').map(g=>g.ids),[['asleep']])
  assert.deepEqual(groupsOf(scope(letters),'trash')[0].ids,['gone'])
  assert.deepEqual(groupsOf(scope(letters),'sent')[0].ids,['mine'])
  assert.deepEqual(groupsOf(scope(letters),'done').map(g=>g.ids),[['filed']])
  assert.deepEqual(doneToday({letters,drafts:[]},now).map(l=>l.id),['filed'])
  const c=counts({letters,drafts:[]},now)
  assert.equal(c.inbox,5)
  assert.equal(c.later,1)
  // The open letter stays beside itself after it was finished, and never comes back from the trash.
  assert.ok(flowOf(scope(letters,{open:'filed'})).includes('filed'))
  assert.ok(!flowOf(scope(letters,{open:'gone'})).includes('gone'))
})

test('Unread, something to do and attachments narrow the same list, an inline signature is no attachment',()=>{
  const ask={title:'Approve the cover',action:'reply' as const,detail:'',blocks:[],draft:''}
  const letters=[mail('need',now-hour,{read:true,kind:'reply',action:ask.title,plan:ask}),mail('new',now-2*hour),
    mail('receipt',now-3*hour,{read:true,files:['icon.png','bill.pdf'],inlineFiles:[0]}),mail('sig',now-4*hour,{read:true,files:['icon.png'],inlineFiles:[0]})]
  const only=(name:'unread'|'task'|'file')=>groupsOf(scope(letters,{only:name})).flatMap(g=>g.ids)
  assert.deepEqual(only('unread'),['new'])
  assert.deepEqual(only('task'),['need'])
  assert.deepEqual(only('file'),['receipt'])
})

test('A mailbox shows what was delivered to it, including a shared copy',()=>{
  const letters=[mail('work',now-hour),mail('home',now-2*hour,{accountId:'home'}),mail('both',now-3*hour,{copies:[{accountId:'home',uid:4,validity:'1'}]})]
  assert.deepEqual(groupsOf(scope(letters,{mailbox:'work'})).flatMap(g=>g.ids),['work','both'])
  assert.deepEqual(groupsOf(scope(letters,{mailbox:'home'})).flatMap(g=>g.ids),['home','both'])
})

test('A topic gathers its own emails and threads, and two threads with one subject stay apart',()=>{
  const a=mail('a',now-9*hour,{subject:'Invoice'}),b=reply('b',now-8*hour,a)
  const c=mail('c',now-7*hour,{subject:'Invoice',address:'ning@studio.example',from:'Ning',accountId:'home'}),d=reply('d',now-6*hour,c,{address:'ning@studio.example',from:'Ning',accountId:'home'})
  const e=mail('e',now-5*hour,{subject:'Paper sample',topic:'The photo book',topicLine:'Lin sends the proof on Friday'}),f=mail('f',now-4*hour,{topic:'The photo book'})
  const box={letters:[a,b,c,d,e,f],drafts:[]}
  assert.deepEqual(mattersOf(box).map(m=>[m.name,m.letters.map(l=>l.id)]),[['Invoice',['b','a']],['Invoice',['d','c']],['The photo book',['f','e']]])
  assert.equal(mattersOf(box)[2].line,'Lin sends the proof on Friday')
  const ids=groupsOf(scope(box.letters,{mode:'topics'}))[0].ids
  assert.equal(new Set(ids).size,3)
  // A newer answer with a topic takes the rest of its thread along.
  const g=reply('g',now-hour,b,{topic:'The photo book'})
  assert.deepEqual(mattersOf({letters:[a,b,e,f,g],drafts:[]}).map(m=>m.letters.length),[5])
  // A whole topic that was finished is not listed any more.
  const done=box.letters.map(l=>l.topic?{...l,folder:'archive' as const,finished:now}:l)
  assert.equal(groupsOf(scope(done,{mode:'topics'}))[0].ids.length,2)
})

test('People lists those I talk with. Machines stay out, one email opens as an email',()=>{
  const a=mail('a',now-9*hour),b=reply('b',now-8*hour,a,sent),c=mail('c',now-7*hour)
  const once=mail('once',now-hour,{address:'ning@studio.example',from:'Ning'}),bot=mail('bot',now-hour,{address:'no-reply@shop.example',from:'Shop'})
  const box={letters:[a,b,c,once,bot],drafts:[]},talk=talksOf(box).find(t=>t.name==='Lin')!
  assert.deepEqual(talksOf(box).map(t=>t.name).sort(),['Lin','Ning'])
  assert.deepEqual(talk.letters.map(l=>l.id),['a','b','c'])
  assert.deepEqual(groupsOf(scope(box.letters,{mode:'people'}))[0].ids,['once','@'+talk.key])
  assert.deepEqual(within(box,'@'+talk.key,now).map(l=>l.id),['a','c'])
})

test('Notes to myself are one line, whether the sent copy, the received copy or both are here',()=>{
  const out=mail('out',now-hour,{...sent,to:me,subject:'Bring the samples'})
  const arrived=mail('in',now-hour,{address:me,from:'Me',subject:'Bring the samples',messageId:out.messageId,text:out.text,remote:{uid:3,validity:'1',recipients:[me]}})
  for(const letters of [[out],[arrived],[out,arrived]]){
    const box={letters,drafts:[]},[talk]=talksOf(box)
    assert.ok(isSelf(talk))
    assert.equal(talk.letters.length,1)
    assert.deepEqual(groupsOf(scope(letters,{mode:'people'}))[0].ids,['@'+talk.key])
  }
  const shared=mail('shared',now,{address:me,from:'Me',remote:{uid:3,validity:'1',recipients:[me,lin]}})
  assert.ok(!isSelf(talksOf({letters:[shared],drafts:[]})[0]))
})

test('A subscription shows its newest issue until it is finished, and goes where its rule says',()=>{
  const issue=(id:string,time:number,changes:Partial<Letter>={})=>mail(id,time,{kind:'newsletter',listId:'<weekly.example>',address:'weekly@news.example',from:'Weekly',...changes})
  const letters=[issue('one',now-8*day),issue('two',now-day)],shown=(list:Letter[],box:Partial<Inbox>={})=>issues({letters:list,drafts:[],...box}).map(l=>l.id)
  assert.deepEqual(shown(letters),['two'])
  assert.deepEqual(groupsOf(scope(letters)),[])
  for(const folder of ['archive','trash'] as const)
    assert.deepEqual(shown([letters[0],{...letters[1],folder,finished:now}]),[],'an older issue never takes the place of the last one')
  assert.deepEqual(shown([{...letters[0],back:now},{...letters[1],folder:'archive',finished:now}]),['one'])
  const rule=archiveRule(letters[0])!
  assert.deepEqual(shown(letters,{inboxRules:[rule]}),[])
  assert.deepEqual(groupsOf(scope(letters,{},{inboxRules:[rule]})).flatMap(g=>g.ids),['two','one'])
  assert.deepEqual(shown(letters,{rules:[rule]}),[])
  assert.deepEqual(subscriptions({letters,drafts:[]}).map(s=>[s.route,s.letters.length]),[['brief',2]])
  assert.deepEqual(subscriptions({letters,drafts:[],rules:[rule]}).map(s=>s.route),['done'])
})

test('A renamed contact keeps its name on mail in the trash',()=>{
  const letters=[mail('kept',now-hour),mail('dropped',now-2*hour,{folder:'trash'})]
  const key=talksOf({letters,drafts:[]})[0].key
  const contacts={links:{},names:{},groups:{[key]:{manual:false,profile:{name:'林师傅'}}}}
  const box={letters,drafts:[],contacts}
  assert.equal(talkById(box,'@'+key)?.letters.length,1)
  for(const l of letters)assert.equal(contactOf(l,box)?.name,'林师傅')
})

test('The number on a conversation counts unread mail that waits in the inbox, and adds up to the total',()=>{
  const ning={address:'ning@studio.example',from:'Ning'}
  const letters=[mail('a',now-9*hour),mail('b',now-8*hour),mail('seen',now-7*hour,{read:true}),mail('asleep',now-6*hour,{later:now+hour}),
    mail('filed',now-5*hour,{folder:'archive',finished:now}),mail('gone',now-4*hour,{folder:'trash'}),mail('mine',now-3*hour,sent),
    mail('issue',now-2*hour,{kind:'newsletter'}),mail('c',now-hour,ning)]
  const box={letters,drafts:[]},numbers=talksOf(box).map(t=>[t.name,unreadOf(t.letters,box,now)])
  assert.deepEqual(numbers,[['Ning',1],['Lin',2]])
  assert.equal(numbers.reduce((n,[,m])=>n+Number(m),0),counts(box,now).inbox)
})

test('Conversations are in the order of the time they show, which is not that of mail put off',()=>{
  const ning={address:'ning@studio.example',from:'Ning'}
  const letters=[mail('old',now-5*hour),mail('asleep',now-hour,{later:now+hour}),mail('ning',now-3*hour,ning)]
  const order=(list:Letter[])=>groupsOf(scope(list,{mode:'people'})).flatMap(g=>g.ids)
  assert.deepEqual(order(letters),['ning','@mail:'+lin])
  assert.equal(lastOf(talksOf({letters,drafts:[]}).find(t=>t.name==='Lin')!,now).id,'old')
  // What I answered counts as well, because that is the time on the line.
  assert.deepEqual(order([...letters,mail('mine',now-2*hour,sent)]),['@mail:'+lin,'ning'])
})
