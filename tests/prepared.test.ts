import test from 'node:test'
import assert from 'node:assert/strict'
import { setImmediate } from 'node:timers/promises'
import { analyze } from '../src/parse.ts'
import { eligible, excerpt, checkCard } from '../src/prepared.ts'
import type { PreparedCard, Preparation } from '../src/prepared.ts'
import { createPreparationQueue } from '../src/prepareQueue.ts'
import { tasksFor, matchMail, makeDraft } from '../src/model.ts'
import type { Inbox, Letter } from '../src/model.ts'

const letter=analyze({from:'Studio',address:'studio@example.com',subject:'An appointment',
  text:'Choose 10 AM or 2 PM for Friday. Bring your photo ID and ticket at Gate B instead of Gate A. Reference RX-4821.'})
const wire={action:'reply',title:'Which time works on Friday?',facts:[],choices:['10 AM','2 PM'],checklist:['photo ID','ticket'],
  change:['Gate A','Gate B'],reference:'RX-4821',draft:'{choice} works for me.'}
const plan:PreparedCard={
  action:'reply',title:'Which time works on Friday?',detail:'',draft:'',
  blocks:[
    {type:'change',label:'',items:[{value:'Gate A',reply:''},{value:'Gate B',reply:''}]},
    {type:'copy',label:'Reference',items:[{value:'RX-4821',reply:''}]},
    {type:'choices',label:'Reply with a choice',items:[{value:'10 AM',reply:'10 AM works for me.'},{value:'2 PM',reply:'2 PM works for me.'}]},
    {type:'checklist',label:'Checklist',items:[{value:'photo ID',reply:''},{value:'ticket',reply:''}]},
  ],
}
const mailbox=(letters:Letter[]=[letter]):Inbox=>({letters,drafts:[]})
const tick=async()=>{await setImmediate();await setImmediate()}

test('Cards compose controls and a none decision always suppresses the task',()=>{
  assert.equal(letter.kind,'read')
  assert.deepEqual(checkCard(wire,letter),{card:plan})
  assert.deepEqual(checkCard({title:'',action:'none',facts:[],reference:'',choices:[],checklist:[],change:[],draft:''},letter),{card:null})
  assert.deepEqual(checkCard({...wire,action:'none'},letter),{card:null})
})

test('Bad envelopes fail. Unsupported fields and malformed controls leave their siblings intact',()=>{
  for(const input of [{...wire,action:'send'},null,0,[],{},'']){
    assert.deepEqual(checkCard(input,letter),{error:'invalid'})
  }
  const good=checkCard({...wire,url:'https://fake.example/',ui:'<img src=x>',choices:[{}],checklist:null,
    change:['one','two','three'],draft:{},facts:['Gate A\nor B',null]},letter)
  assert.ok('card' in good&&good.card)
  assert.deepEqual(good.card.blocks.map(b=>b.type),['copy'])
  assert.equal(good.card.detail,'Gate A or B')
  assert.equal(good.live,undefined)
  assert.equal(good.tools,undefined)
})
test('Translated times, summarized tasks and facts survive a partial response without lexical matching',()=>{
  const result=checkCard({...wire,choices:['周五上午 10 点','周五下午 2 点'],facts:['周五',null],reference:'RX-4821',
    checklist:['带齐证件和票',false],change:['入口 A','入口 B'],draft:'Select {choice}.'},letter)
  assert.ok('card' in result&&result.card)
  assert.deepEqual(result.card.blocks.map(b=>b.type),['change','copy','choices','checklist'])
  assert.equal(result.card.blocks[2].items[0].reply,'Select 周五上午 10 点.')
  assert.equal(result.card.blocks[3].items[0].value,'带齐证件和票')
  assert.equal(result.card.detail,'周五')
})
test('An update can include a reference and a change without turning old and new values into reply options',()=>{
  const result=checkCard({...wire,title:'New gate',action:'complete',choices:wire.change,facts:[...wire.change,'Friday'],
    checklist:['Gate B','RX-4821'],draft:'Meet me at {choice}.'},letter)
  assert.ok('card' in result&&result.card)
  assert.deepEqual(result.card.blocks.map(b=>b.type),['change','copy'])
  assert.equal(result.card.detail,'Friday')
  assert.equal(result.card.draft,'')
})
test('Each Chinese choice gets a ready draft. A malformed reply template falls back to the exact choice',()=>{
  const text='请从周一上午和周二下午中选择。'
  const raw={action:'reply',title:'Choose a time',draft:'我选择{choice}，谢谢。',choices:['周一上午','周二下午']}
  const result=checkCard(raw,{subject:'约定时间',text})
  assert.ok('card' in result&&result.card)
  assert.equal(result.card.blocks[0].items[1].reply,'我选择周二下午，谢谢。')
  const other=checkCard({...raw,draft:'{choice} and {choice}'},{subject:'约定时间',text})
  assert.ok('card' in other&&other.card)
  assert.equal(other.card.blocks[0].items[0].reply,'周一上午')
})

test('A sender asking for both documents gets a checklist, never a forced choice',()=>{
  const values=['final slides','budget spreadsheet']
  const raw={action:'reply',title:'Send materials',facts:['Thursday'],choices:[],checklist:values,change:[],reference:'',draft:'I will send {choice}.'}
  const result=checkCard(raw,{subject:'Materials',text:'Could you send the final slides and the budget spreadsheet by Thursday?'})
  assert.ok('card' in result&&result.card)
  assert.deepEqual(result.card.blocks.map(b=>b.type),['checklist'])
  assert.deepEqual(result.card.blocks[0].items.map(i=>i.value),values)
  assert.equal(result.card.draft,'')
})
test('Astra chooses the complete option. The client does not infer or replace adjacent days',()=>{
  const raw={action:'reply',title:'Pick a slot',facts:[],choices:['Tuesday at 9:30 AM','Thursday at 1:15 PM'],checklist:[],change:[],reference:'',draft:'{choice} works.'}
  const result=checkCard(raw,{subject:'Review',text:'Tuesday at 9:30 AM or Thursday at 1:15 PM?'})
  assert.ok('card' in result&&result.card)
  assert.equal(result.card.blocks[0].items[0].value,'Tuesday at 9:30 AM')
  assert.equal(result.card.blocks[0].items[1].reply,'Thursday at 1:15 PM works.')
})

test('Payload is rebuilt from text, removing headers, contacts, URL tokens and quoted history',()=>{
  const raw={...letter,files:['secret.txt'],text:'Call ava@example.com at https://example.com/private\nOn Monday, Ava wrote:\nprivate',html:'unauthorized'}
  assert.deepEqual(excerpt(raw),{subject:letter.subject,text:'Call [address] at [link]'})
  assert.equal(excerpt({...raw,text:'a'.repeat(8000)})?.text.length,6000)
  for(const text of ['Your verification code is 234567','登录验证码 1234',
    '4716 0000 0000 0111','OTP 178521','-----BEGIN PRIVATE KEY-----']){
    assert.equal(excerpt({...raw,text}),undefined)
  }
})
test('Unhandled subscriptions, offers, general and reply mail are eligible until a decision is persisted',()=>{
  assert.equal(eligible(letter,mailbox()),true)
  // The initial opt-in snapshot uses this predicate before clearing the history flag.
  assert.equal(eligible({...letter,history:true},mailbox()),true)
  for(const kind of ['newsletter','offer','reply'] as const)assert.equal(eligible({...letter,kind},mailbox()),true)
  for(const patch of [{kind:'otp'},{folder:'sent'},{folder:'archive'},{folder:'trash'},
    {result:'Done'},{reviewed:'manual'},{reviewed:'none'},{reviewed:'fallback'},{plan},{later:Date.now()+10000}] as Partial<Letter>[])
    assert.equal(eligible({...letter,...patch},mailbox()),false)
  assert.equal(eligible(letter,{...mailbox(),drafts:[makeDraft(letter)]}),false)
})

function runner(initial:Inbox){
  let inbox=initial
  const calls:ReturnType<typeof Promise.withResolvers<Preparation>>[]=[]
  const pauses:string[]=[]
  let ids:ReadonlySet<string>=new Set()
  let aborted=0
  const queue=createPreparationQueue({
    read:()=>inbox,write:next=>{inbox=next;queue.sync()},
    prepare:()=>{const deferred=Promise.withResolvers<Preparation>();calls.push(deferred);return deferred.promise},
    cancel:()=>{aborted++},progress:set=>{ids=set},pause:err=>pauses.push(err),
  })
  return {queue,read:()=>inbox,calls,pauses,aborted:()=>aborted,ids:()=>Array.from(ids),update:(next:Inbox)=>{inbox=next;queue.sync()}}
}

test('Existing and new mail prepare without opening Today. Cached decisions survive restart, snooze, mark done and search',async()=>{
  const {queue,read,calls,ids,update}=runner(mailbox())
  queue.sync()
  await tick()
  assert.equal(calls.length,0)
  queue.start()
  await tick()
  assert.equal(calls.length,1)
  update(mailbox([{...letter,star:true},{...letter,id:'other'}]))
  queue.sync()
  await tick()
  assert.equal(calls.length,1)
  assert.deepEqual(ids(),[letter.id,'other'])
  calls[0].resolve({card:plan})
  await tick()
  assert.equal(calls.length,2)
  calls[1].resolve({card:null})
  await tick()
  assert.equal(read().letters[1].reviewed,'none')
  const prepared=read().letters[0]
  assert.ok(prepared.star)
  assert.deepEqual(prepared.plan,plan)
  const now=Date.now()
  assert.equal(tasksFor(read().letters,now,'pending','smart').length,1)
  assert.equal(tasksFor([{...prepared,later:now+10000}],now,'later','smart').length,1)
  assert.equal(tasksFor([{...prepared,result:'Done'}],now,'done','smart').length,1)
  assert.ok(matchMail(prepared,'which time'))
  assert.deepEqual(ids(),[])
  const restart=runner(read())
  restart.queue.start()
  await tick()
  assert.equal(restart.calls.length,0)
})
test('Scope includes new arrivals by import time, independent of the date in the email',async()=>{
  const {queue,update,read,calls}=runner(mailbox())
  queue.start(30)
  await tick()
  assert.equal(calls.length,0)
  update(mailbox([...read().letters,{...letter,id:'arrived',time:1,arrived:35}]))
  await tick()
  assert.equal(calls.length,1)
  calls[0].resolve({card:plan})
  await tick()
  assert.deepEqual(read().letters[1].plan,plan)
  assert.equal(read().letters[0].plan,undefined)
})
test('Cancel discards delayed results after a manual change, draft, snooze, archive, deletion or disconnect',async()=>{
  for(const after of [mailbox([]),mailbox([{...letter,reviewed:'manual'}]),mailbox([{...letter,folder:'archive'}]),
    mailbox([{...letter,result:'Done'}]),mailbox([{...letter,later:100}]),{...mailbox(),drafts:[makeDraft(letter)]},null]){
    const {queue,update,read,calls,aborted}=runner(mailbox())
    queue.start()
    await tick()
    if(after)update(after)
    else queue.stop()
    calls[0].resolve({card:plan})
    await tick()
    assert.equal(aborted(),1)
    assert.deepEqual(read(),after||mailbox())
  }
})
test('Invalid cards keep the existing action. A provider limit stops all further work until resumed',async()=>{
  const inbox=mailbox([{...letter,kind:'reply'}, {...letter,id:'two'},{...letter,id:'three'}])
  const {queue,calls,read,pauses,ids}=runner(inbox)
  queue.start()
  await tick()
  calls[0].resolve({error:'invalid'})
  await tick()
  assert.equal(read().letters[0].kind,'reply')
  assert.equal(read().letters[0].reviewed,'fallback')
  calls[1].resolve({error:'limit'})
  await tick()
  queue.sync()
  await tick()
  assert.equal(calls.length,2)
  assert.deepEqual(ids(),[])
  assert.deepEqual(pauses,['limit'])
})

test('References are copied as provided. Ambiguous suffixes are never expanded by guessing',()=>{
  const mail={subject:'Access',text:'Two distinct references EX-6082 and AB-6082.'}
  for(const reference of ['6082','EX-6082','AB-6082']){
    const result=checkCard({action:'complete',title:'Pick up your badge',reference},mail)
    assert.ok('card' in result&&result.card)
    assert.equal(result.card.blocks[0].items[0].value,reference)
  }
})

test('A model producing unusable output repeatedly cannot consume the rest of an import',async()=>{
  const batch=Array.from({length:12},(_,i)=>({...letter,id:String(i)}))
  const {queue,calls,pauses,read}=runner(mailbox(batch))
  queue.start()
  await tick()
  for(let i=0;i<3;i++){calls[i].resolve({error:'invalid'});await tick()}
  assert.equal(calls.length,3)
  assert.deepEqual(pauses,['unavailable'])
  assert.equal(read().letters.filter(l=>l.reviewed==='fallback').length,3)
})
