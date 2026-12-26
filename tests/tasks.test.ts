import test from 'node:test'
import assert from 'node:assert/strict'
import { tasksFor, uniqueSources, hour, resultText, minute, complete, moveLetter, getPhase, matchMail, makeDraft, folderItems, draftUri, safeUrl, isAddress, timeLabel, addLocalMail, archiveRule } from '../src/model.ts'
import { demoInbox, demoName, refreshDemoProfile } from '../src/seed.ts'

const now=Date.parse('2026-12-23T16:00:00+08:00')
const {letters}=demoInbox(now)
const tasks=tasksFor(letters,now,'pending','smart')

test('One action per decision, even when four actions span eleven emails',()=>{
  assert.equal(tasks.length,4)
  assert.deepEqual(tasks.map(t=>t.item.kind),['otp','reply','offer','newsletter'])
  const stack=tasks.at(-1)!
  assert.equal(stack.sources.length,8)
  assert.equal(uniqueSources(stack.sources).length,7)
  assert.equal(stack.sources.filter(l=>l.stamp==='figma').length,2)
  const received=folderItems(letters,'all')
  assert.equal(received.length,18)
  assert.equal(received.filter(l=>l.id.startsWith('support-')&&l.kind==='read'&&l.read).length,2)
})
test('Snoozed decisions become active at the exact reminder time',()=>{
  const later=tasksFor(letters,now,'later','smart')[0]
  assert.equal(later.item.id,'lin')
  assert.equal(getPhase(later.item,now+2*hour-1),'later')
  assert.equal(getPhase(later.item,now+2*hour),'pending')
  const active=tasksFor(letters,now+2*hour,'pending','smart')
  assert.ok(active.some(t=>t.item.id===later.item.id))
  assert.ok(!active.some(t=>t.item.id==='github'))
  assert.equal(active.length,4)
})
test('A dismissed reply is searchable and remains in the inbox',()=>{
  const msg={...tasks[1].item,...complete('No reply needed',now)}
  assert.equal(getPhase(msg,now),'done')
  assert.equal(tasksFor([msg],now,'pending','smart').length,0)
  assert.ok(folderItems([msg],'all').length)
  assert.ok(matchMail(msg,'Mia Harbor'))
  assert.equal(makeDraft(msg).to,msg.address)
  assert.equal(folderItems([msg],'sent').length,0)
})
test('Expired codes leave Today at the issuer deadline without losing the original',()=>{
  const until=letters.find(l=>l.id==='github')!.expires!
  assert.equal(tasksFor(letters,until-1,'pending','smart')[0].item.id,'github')
  for(const sort of ['smart','recent','oldest'] as const){
    assert.ok(!tasksFor(letters,until,'pending',sort).some(t=>t.item.kind==='otp'))
  }
  assert.equal(folderItems(letters,'all').find(l=>l.id==='github')?.code,'086429')
})
test('A grouped action tracks pending manual steps and retained sources',()=>{
  const subs=tasks.at(-1)!.sources.map(l=>({...l,...complete(l.stamp==='substack'?'Confirmation needed':l.stamp==='notion'?'Kept':'Unsubscribed',now)}))
  assert.equal(tasksFor(subs,now,'pending','smart')[0].sources.length,1)
  const done=tasksFor(subs,now,'done','smart')
  assert.equal(done.length,1)
  assert.equal(resultText(done[0],true),'Unsubscribed from 5 · Kept 1')
  assert.equal(subs.filter(s=>s.result==='Unsubscribed').length,6)
})
test('Archive, delete and restore do not lose prior folder, subject or star',()=>{
  const original=letters.find(l=>l.star)!
  const archived=moveLetter(original,'archive')
  assert.equal(tasksFor([archived],now,'pending','smart').length,0)
  const trash=moveLetter(archived,'trash')
  assert.deepEqual(folderItems([trash],'starred'),[])
  const restored=moveLetter(trash,'restore')
  assert.equal(restored.folder,'archive')
  assert.equal(restored.subject,original.subject)
  assert.equal(folderItems([restored],'starred').length,1)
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
test('Timestamps do not display a negative delay for the future',()=>{
  assert.equal(timeLabel(now,now),'Just now')
  assert.equal(timeLabel(now-2*minute,now),'2m ago')
  assert.ok(!timeLabel(now+minute,now,true).includes('-1'))
})

test('Auto-archive targets the right mailing list only and preserves codes, requests and other lists from the same sender',()=>{
  const first={...tasks.at(-1)!.item,listId:'design.primary.example'}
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


test('The fictional display name is consistent across sample inboxes and saved messages',()=>{
  const demo=demoInbox(now)
  const withName=demo.letters.filter(l=>l.text.includes(demoName))
  assert.deepEqual(withName.map(l=>l.id),['jia','claude','lin'])
  const oldName='Former name'
  const old={...demo,letters:demo.letters.map(l=>({...l,text:l.text.replace(demoName,oldName)}))}
  const updated=refreshDemoProfile(oldName,old)
  assert.equal(updated.name,demoName)
  assert.deepEqual(updated.demo,demo)
  assert.deepEqual(refreshDemoProfile(updated.name,updated.demo),updated)
  assert.equal(refreshDemoProfile('Sam',old).name,'Sam')
})
test('Migrating greetings keeps drafts, sent mail and previous actions, even after a demo message was removed',()=>{
  const demo=demoInbox(now)
  const oldName='Robin'
  const jia=demo.letters.find(l=>l.id==='jia')!
  const sent=demo.letters.find(l=>l.folder==='sent')!
  const draft={...makeDraft(jia),text:oldName+', hello!'}
  demo.drafts.push(draft)
  demo.letters=[{...jia,...complete('No reply needed',now),text:jia.text.replace(demoName,oldName)}, {...sent,text:draft.text}]
  const updated=refreshDemoProfile(oldName,demo)
  assert.equal(updated.name,demoName)
  assert.equal(updated.demo.letters[0].result,'No reply needed')
  assert.equal(updated.demo.letters[1].text,draft.text)
  assert.deepEqual(updated.demo.drafts,[draft])
})
