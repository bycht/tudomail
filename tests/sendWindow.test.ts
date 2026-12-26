import assert from 'node:assert/strict'
import test from 'node:test'
import {createSendWindow,undoDelay} from '../src/sendWindow.ts'
import {createMailbox} from '../desktop/mail/service.ts'
import {MailFailure} from '../desktop/mail/settings.ts'
import type {Delivery,MailSetup} from '../src/mailAccounts.ts'
import {recordDelivery} from '../src/mailAccounts.ts'
import type {Draft,Inbox} from '../src/model.ts'
import {queueDelivery} from '../src/delivery.ts'
import {dismiss,saveDraft,show,useData,useView} from '../src/store.ts'
import {useMail} from '../src/sync.ts'

const account:MailSetup={email:'me@studio.example',name:'Me',imapHost:'imap.studio.example',imapPort:993,
  smtpHost:'smtp.studio.example',smtpPort:465,login:'',smtpLogin:'',password:'fixture-only'}
async function lab(fail=false){
  const commits:string[]=[],calls:Delivery[]=[]
  const grace=createSendWindow(id=>commits.push(id))
  const client=await createMailbox({read:async()=>[],write:async()=>{}},{
    verify:async()=>{},download:async()=>true,read:async()=>({letters:[],cursor:{high:0,validity:'1'}}),
    deliver:async(_,request)=>{
      calls.push(request)
      if(fail)throw new MailFailure('offline')
      return {messageId:'<receipt@studio.example>',time:50_000}
    }
  },grace)
  const sender=(await client.api.save(account)).data![0]
  const draft:Draft={id:'test-draft',time:1,subject:'交付',to:'client@example.org',cc:'cc@example.org',bcc:'me@studio.example',
    text:'已附上简历。',followDays:1,files:[{name:'简历.pdf',bytes:new Uint8Array([1,2,3])}]}
  const outgoing={...draft,accountId:sender.id}
  return {...client,grace,calls,commits,outgoing,sender}
}

test('Undo while writing the next email restores the first draft and then returns to the edits on the second',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const data=useData.getState(),view=useView.getState(),status=useMail.getState()
  t.after(()=>{useData.setState(data,true);useView.setState(view,true);useMail.setState(status,true)})
  useData.setState({box:'demo',demo:{letters:[],drafts:[]}})
  const first:Draft={id:'first',time:12,to:'one@example.org',subject:'第一封',text:'简历见附件。',
    files:[{name:'cv.pdf',bytes:new Uint8Array([1,2,3])}]}
  const second:Draft={id:'second',time:22,to:'two@example.org',subject:'',text:''}
  show({type:'compose',draft:first})
  const sending=queueDelivery(first,undefined,dismiss)
  await Promise.resolve()
  assert.equal(useView.getState().overlay,undefined)
  show({type:'compose',draft:second})
  saveDraft({...second,subject:'第二封',text:'写了一半'})
  useMail.getState().undoSend!()
  await sending
  const active=useView.getState().overlay
  assert.ok(active?.type==='compose')
  assert.equal(active.draft.id,first.id)
  assert.deepEqual(active.draft.files,first.files)
  dismiss()
  const back=useView.getState().overlay
  assert.ok(back?.type==='compose')
  assert.equal(back.draft.text,'写了一半')
  t.mock.timers.tick(10_000)
  assert.equal(useData.getState().demo.letters.length,0)
  assert.equal(useData.getState().demo.drafts.length,2)
  assert.equal(useMail.getState().sending,undefined)
})
test('Cancel at 4,999 ms returns the entire saved draft and never invokes the transport',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {api,isSending,grace,commits,calls,outgoing}=await lab()
  const before=structuredClone(outgoing)
  const submitted=api.send(outgoing)
  assert.equal(isSending(),false)
  assert.equal(grace.waiting(),true)
  assert.equal(grace.cancel('other-draft'),false)
  t.mock.timers.tick(4999)
  assert.equal(calls.length,0)
  assert.equal(grace.cancel(outgoing.id),true)
  assert.equal(grace.cancel(outgoing.id),false)
  assert.deepEqual(await submitted,{error:'cancelled'})
  t.mock.timers.tick(10_000)
  assert.deepEqual(outgoing,before)
  assert.deepEqual(calls,[])
  assert.deepEqual(commits,[])
})
test('The five-second boundary commits once, blocks double clicks and schedules follow-up only after acceptance',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {api,grace,commits,calls,outgoing,sender,isSending}=await lab()
  const inbox:Inbox={letters:[],drafts:[outgoing]}
  const pending=api.send(outgoing)
  assert.equal((await api.send(outgoing)).error,'busy')
  assert.equal((await api.change(sender.id,'remove')).error,'busy')
  assert.equal(undoDelay,5000)
  t.mock.timers.tick(undoDelay-1)
  assert.equal(calls.length,0)
  assert.deepEqual(inbox.letters,[])
  t.mock.timers.tick(1)
  assert.equal(grace.cancel(outgoing.id),false)
  assert.equal(isSending(),true)
  const receipt=await pending
  assert.ok(receipt.data)
  const sent=recordDelivery(inbox,outgoing,sender,receipt.data)
  assert.equal(sent.drafts.length,0)
  assert.equal(sent.letters.length,1)
  assert.deepEqual(sent.letters[0].files,['简历.pdf'])
  assert.equal(sent.letters[0].time,receipt.data.time)
  assert.ok(sent.letters[0].followUp!.due>receipt.data.time)
  assert.deepEqual(await api.send(outgoing),receipt)
  assert.equal(calls.length,1)
  assert.deepEqual(commits,[outgoing.id])
  assert.equal(isSending(),false)
})
test('Closing while staged never sends, including after a later timer tick',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {api,close,calls,outgoing}=await lab()
  const queued=api.send(outgoing)
  close()
  t.mock.timers.tick(50_000)
  assert.equal((await queued).error,'cancelled')
  assert.equal(calls.length,0)
})
test('A failed handoff ends the waiting period and leaves delivery cancelled',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const timer=createSendWindow(()=>{throw Error('window closed')})
  const waiting=timer.wait('test')
  t.mock.timers.tick(5000)
  assert.equal(await waiting,false)
  assert.equal(timer.waiting(),false)
})
test('A failed SMTP attempt is never automatically resubmitted',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {api,calls,outgoing,grace}=await lab(true)
  const delivery=api.send(outgoing)
  t.mock.timers.tick(5_000)
  assert.equal((await delivery).error,'offline')
  assert.equal(grace.cancel(outgoing.id),false)
  t.mock.timers.tick(600_000)
  assert.equal(calls.length,1)
})
