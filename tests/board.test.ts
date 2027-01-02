import test from 'node:test'
import assert from 'node:assert/strict'
import {addLocalMail,archiveRule,complete,draftUri,isAddress,makeDraft,matchMail,minute,moveLetter,safeUrl,type Letter} from '../src/model.ts'
import {columnsOf} from '../src/lists.ts'
import {deskOf,inColumn,isWait,tasksOn} from '../src/board.ts'
import {demoInbox} from '../src/seed.ts'
import type {CardSpec} from '../src/cards/spec.ts'
import {onToday} from './helpers.ts'

const hour=60*minute,now=new Date(2027,0,4,14,20).getTime()
const {letters}=demoInbox()
const mail=(id:string,spec:CardSpec,changes:Partial<Letter>={}):Letter=>({id,from:'Lin',address:'lin@studio.example',subject:id,text:id,time:now-hour,folder:'inbox',kind:'action',
  plan:{action:'complete',title:id,detail:'',draft:'',blocks:[],spec},...changes})

test('One card per letter, sorted into columns by when it is due',()=>{
  const tasks=tasksOn(letters,now)
  assert.equal(new Set(tasks.map(t=>t.id)).size,tasks.length)
  for(const column of columnsOf(tasks,false))for(const t of column.tasks)assert.ok(!isWait(t))
  const board=[mail('today',{kind:'note',due:'2027-01-04'}),mail('late',{kind:'note',due:'2027-01-02'}),mail('friday',{kind:'note',due:'2027-01-08T16:00'}),
    mail('later',{kind:'note',due:'2027-02-01'}),mail('open',{kind:'note'}),mail('old',{kind:'note'},{time:now-72*hour}),mail('parcel',{kind:'track',rows:[{label:'a',state:'done'},{label:'b',state:'now'}]}),
    mail('money',{kind:'refund',amount:-20})]
  const all=tasksOn(board,now)
  const column=(name:Parameters<typeof inColumn>[1])=>inColumn(all,name).map(t=>t.id)
  assert.deepEqual(column('today'),['late','open','today'])
  assert.deepEqual(column('week'),['friday','old'])
  assert.deepEqual(column('later'),['later'])
  assert.deepEqual(column('parcel'),['parcel'])
  assert.deepEqual(column('money'),['money'])
  assert.ok(all.find(t=>t.id==='late')?.since?.startsWith('Overdue'))
})
test('A card that was put off comes back at that minute, in front, and says why',()=>{
  const asleep=mail('asleep',{kind:'note',due:'2027-02-01'},{later:now+2*hour,putOff:now}),other=mail('other',{kind:'note',due:'2027-01-04'})
  assert.deepEqual(onToday([asleep,other],now+2*hour-1000),['other'])
  const [first]=tasksOn([other,asleep],now+2*hour)
  assert.equal(first.id,'asleep')
  assert.equal(first.column,'today')
  assert.match(first.since!,/Time is up/)
  // Opened from Later, it still shows what it is about.
  assert.equal(deskOf([asleep],'asleep',now)?.kind,'note')
})
test('Finished mail leaves Today, stays searchable, and can still be answered',()=>{
  const open=mail('ask',{kind:'slots',rows:[{label:'Tue'},{label:'Wed'}]},{from:'Mia Harbor'})
  const done={...open,...complete('No reply needed',now,'ticked off by you')}
  assert.deepEqual(onToday([done],now),[])
  assert.equal(deskOf([done],'ask',now),undefined)
  for(const words of ['Mia Harbor','harbor ask','ticked off'])assert.ok(matchMail(done,words),words)
  assert.equal(makeDraft(done).to,open.address)
  for(const folder of ['archive','trash'] as const)assert.deepEqual(onToday([moveLetter(open,folder)],now),[])
})
test('A code is first while it works, lingers for half an hour and keeps its digits',()=>{
  const code:Letter={...mail('code',{kind:'note'}),kind:'otp',code:'086429',plan:undefined,time:now,expires:now+10*minute},bill=mail('bill',{kind:'bill',amount:20,due:'2027-01-04'})
  const at=(time:number)=>tasksOn([bill,code],time)
  assert.deepEqual(at(now).map(t=>t.id),['code','bill'])
  assert.equal(at(now+11*minute)[0].when,'expired')
  assert.deepEqual(at(now+41*minute).map(t=>t.id),['bill'])
  assert.equal(code.code,'086429')
})
test('Mail I wait for an answer to is on hold. The answer itself brings it to Today',()=>{
  const sent:Letter={id:'sent',from:'Me',address:'me@home.example',to:'lin@studio.example',subject:'The quote',text:'Any news?',time:now-72*hour,folder:'sent',kind:'read',read:true,
    messageId:'<q@home.example>',followUp:{due:now+72*hour}}
  const [waiting]=tasksOn([sent],now)
  assert.equal(waiting.column,'person')
  assert.ok(isWait(waiting))
  const answer:Letter={id:'answer',from:'Lin Chen',address:'lin@studio.example',subject:'Re: The quote',text:'Here it is',time:now-minute,folder:'inbox',kind:'read'}
  const [came]=tasksOn([answer,{...sent,followUp:{...sent.followUp!,replyId:'answer'}}],now)
  assert.equal(came.id,'answer')
  assert.equal(came.column,'today')
  assert.match(came.title,/^Lin replied/)
})
test('Facts that do not fit together are doubted instead of shown as true',()=>{
  const why=(l:Letter)=>tasksOn([l],now)[0].doubt?.why
  const items=[{label:'Trains',amount:120},{label:'Hotel',amount:300}]
  assert.equal(why(mail('sum',{kind:'approve',amount:450,rows:items})),'sum')
  assert.equal(why(mail('right',{kind:'approve',amount:420,rows:items})),undefined)
  assert.equal(why(mail('weekday',{kind:'rsvp',start:'2027-01-08T10:00'},{text:'1月8日（周四）上午十点开会'})),'mismatch')
  assert.equal(why(mail('weekday',{kind:'rsvp',start:'2027-01-08T10:00'},{text:'1月8日（周五）上午十点开会'})),undefined)
  assert.equal(why(mail('late',{kind:'rsvp',start:'2027-01-03T10:00',due:'2027-01-02'})),'late')
  assert.equal(why(mail('late',{kind:'rsvp',start:'2027-01-03T10:00',due:'2027-01-02'},{sure:true})),undefined)
})
test('Archive, delete and restore do not lose the folder before, the subject or the star',()=>{
  const original={...letters[0],star:true}
  const restored=moveLetter(moveLetter(moveLetter(original,'archive'),'trash'),'restore')
  assert.equal(restored.folder,'archive')
  assert.equal(restored.subject,original.subject)
  assert.equal(restored.star,true)
})
test('A draft handoff preserves mail content, strips header newlines and rejects extra recipients',()=>{
  assert.equal(draftUri({...makeDraft(),to:'one@x.example?cc=two@x.example'}),'')
  assert.equal(isAddress('one@x.example\ntwo@x.example'),false)
  const uri=draftUri({...makeDraft(),to:'one+tag@x.example',subject:'Hello\r\nbcc:xyz',text:'First&second\n123'})
  const [dest,query]=uri.split('?')
  assert.equal(dest,'mailto:one+tag@x.example')
  const params=new URLSearchParams(query)
  assert.equal(params.size,2)
  assert.equal(params.get('body'),'First&second\n123')
  assert.ok(!params.get('subject')!.includes('\n'))
})
test('Only explicit HTTPS provider links can be opened',()=>{
  for(const raw of ['http://x.example/','javascript:alert(1)','file:///local','data:text/html,hello','https://someone@else.example','//example.com','mailto:x@example.com']) assert.equal(safeUrl(raw),undefined)
  assert.equal(safeUrl('https://safe.example/a?b=c'),'https://safe.example/a?b=c')
})
test('Auto-archive targets the right mailing list only and preserves codes, requests and other lists from the same sender',()=>{
  const first:Letter={id:'first',from:'Primary',address:'news@primary.example',subject:'Weekly',text:'News',time:now,folder:'inbox',kind:'newsletter',listId:'design.primary.example'}
  const rule=archiveRule(first)!
  const another={...first,id:'other',listId:'research.primary.example'}
  const otp={...first,id:'test-code',kind:'otp' as const, code:'012345'}
  const reply={...first,id:'invitation',kind:'reply' as const}
  const messages=[first,another,otp,reply,first]
  const {added,updated}=addLocalMail({letters:[],drafts:[],rules:[rule]},messages)
  assert.deepEqual(added.map(l=>l.folder),['archive','inbox','inbox','inbox'])
  assert.equal(updated.rules?.[0].key,rule.key)
  assert.equal(addLocalMail(updated,messages).added.length,0)
  assert.equal(archiveRule({...first,listId:undefined,address:''}),undefined)
  assert.equal(addLocalMail({...updated,rules:[]},[{...first,id:'fresh'}]).added[0].folder,'inbox')
})
