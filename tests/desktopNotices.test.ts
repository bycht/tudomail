import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {startNotices} from '../src/desktopNotices.ts'
import {useData} from '../src/store.ts'
import {useView} from '../src/view.ts'
import {useMail} from '../src/sync.ts'
import {mergePage,recordDelivery,type MailAccount,type MailPage} from '../src/mailAccounts.ts'
import {makeDraft,type Inbox,type Letter} from '../src/model.ts'
import type {NoticeEvent,NoticeRequest} from '../src/notices.ts'
import {setupFor,userA,userB} from './mailFixture.ts'

const account:MailAccount={...setupFor(userA),id:'a',paused:false}
const cursor={validity:'A',high:5}
const empty:Inbox={letters:[],drafts:[],cursors:{a:cursor}}
const now=Date.now()
const receipt={messageId:'<out@studio.example>',time:now-2*86400000}
const delivered=recordDelivery(empty,{...makeDraft(),to:userB,followDays:1},account,receipt)
const sent=delivered.letters[0]
const incoming:Letter={id:'in',address:userB,accountId:'a',time:now,from:'Design',text:'Answer',subject:'A new subject',
  kind:'read',folder:'inbox',remote:{validity:'A',uid:6},replyTargets:[receipt.messageId]}
const page=(letter:Letter):MailPage=>({cursor:{...cursor,high:6},letters:[letter]})
function harness(t:TestContext,local:Inbox){
  const data=useData.getState(),mail=useMail.getState(),view=useView.getState()
  const vars=Object.getOwnPropertyDescriptors(globalThis)
  Object.defineProperty(globalThis,'navigator',{configurable:true,value:{onLine:true}})
  const shown:NoticeRequest[]=[],closed:string[]=[]
  let emit:(event:NoticeEvent)=>void=()=>{}
  useData.setState({local,labels:{a:{tone:1,label:'Work'}},box:'local'})
  useMail.setState({accounts:[account],status:{}})
  const end=startNotices({
    show:input=>shown.push(input),dismiss:id=>closed.push(id),
    onEvent:fn=>{emit=fn;return ()=>{}},
  })
  t.after(()=>{
    end()
    useData.setState(data,true);useMail.setState(mail,true);useView.setState(view,true)
    for(const key of ['navigator','window']){
      if(vars[key])Object.defineProperty(globalThis,key,vars[key])
      else Reflect.deleteProperty(globalThis,key)
    }
  })
  return {shown,closed,emit}
}

test('An updated appointment dismisses an active alert and a stale reminder never fires again',t=>{
  const held:Letter={...incoming,kind:'action',later:now-1,watch:{mode:'remind',due:now-1,started:now-90000}}
  const {shown,closed}=harness(t,{...empty,letters:[held]})
  useView.setState({now:now+301})
  assert.deepEqual(shown.map(l=>l.id),[held.id])
  const update:Letter={...incoming,id:'change',time:now+1,replaces:held.id,subject:'Meeting cancelled'}
  useData.setState({local:{...empty,letters:[update,held]}})
  assert.deepEqual(closed,[held.id])
  useView.setState({now:now+302})
  assert.equal(shown.length,1)
})

test('inbox reminders notify once, survive a restart and withdraw when cancelled',t=>{
  const held:Letter={...incoming,kind:'action',later:now-1,watch:{mode:'remind',due:now-1,started:now-90000}}
  const {shown,closed}=harness(t,{...empty,letters:[held]})
  useView.setState({now:now+5})
  useView.setState({now:now+6})
  assert.deepEqual(shown.map(n=>[n.id,n.kind,n.title,n.label]),[[held.id,'reminder',held.subject,undefined]])
  assert.match(shown[0].body!,/^Design/)
  const local=useData.getState().local
  assert.equal(local.letters[0].watch?.notified,true)
  useData.setState({local:JSON.parse(JSON.stringify(local))})
  useView.setState({now:now+7})
  assert.equal(shown.length,1)
  useData.setState({local:{...local,letters:[incoming]}})
  assert.deepEqual(closed,[incoming.id])
})

test('due notifications wait for a current successful sync, persist once, and withdraw on an actual reply',t=>{
  const {shown,closed}=harness(t,delivered)
  const fresh={at:now,checkedAt:now}
  useMail.setState({status:{a:{...fresh,busy:true}}})
  useMail.setState({status:{a:{...fresh,error:'offline'}}})
  useMail.setState({accounts:[{...account,paused:true}],status:{a:fresh}})
  assert.equal(shown.length,0)
  useMail.setState({accounts:[account],status:{a:fresh}})
  useView.setState({now:now+1})
  assert.deepEqual(shown.map(n=>[n.id,n.kind]),[[sent.id,'follow']])
  assert.match(shown[0].title!,/has not answered yet$/)
  const local=useData.getState().local
  assert.equal(local.letters[0].followUp?.notified,true)
  useData.setState({local:mergePage(local,'a',page(incoming),now)})
  assert.deepEqual(closed,[sent.id])
  assert.equal(useData.getState().local.letters.find(l=>l.id===sent.id)?.followUp?.replyId,'in')
})

test('sync after wake resolves pending replies before issuing a Windows reminder',async t=>{
  const {shown}=harness(t,delivered)
  let syncs=0
  Object.defineProperty(globalThis,'window',{configurable:true,value:{breeze:{mail:{
    sync:async()=>{syncs++;return {data:page(incoming)}},
  }}}})
  useMail.setState({status:{a:{at:now,checkedAt:receipt.time}}})
  useView.setState({now:now+10})
  await new Promise(r=>setImmediate(r))
  assert.equal(syncs,1)
  assert.equal(shown.length,0)
  assert.equal(useData.getState().local.letters.find(l=>l.id===sent.id)?.followUp?.replyId,'in')
})

test('notification preferences dismiss active alerts and do not hide a local follow-up',t=>{
  const {shown,closed}=harness(t,delivered)
  useData.setState({notifyFollowUps:false})
  useMail.setState({status:{a:{at:now,checkedAt:now}}})
  assert.equal(shown.length,0)
  assert.equal(useData.getState().local.letters[0].followUp?.notified,undefined)
  useData.setState({notifyFollowUps:true})
  useView.setState({now:now+123})
  useData.setState({notifyFollowUps:false})
  assert.deepEqual(closed,[sent.id])
  assert.equal(useData.getState().local.letters[0].followUp?.due,sent.followUp?.due)
})

test('a real notification in a demo view updates only the matching connected message',t=>{
  const {shown,emit}=harness(t,empty)
  const demo=useData.getState().demo
  const local=mergePage(empty,'a',page({...incoming,kind:'otp',code:'004821'}),now)
  useData.setState({box:'demo',local})
  assert.deepEqual(shown.map(n=>[n.id,n.kind]),[['in','code']])
  assert.ok(!JSON.stringify(shown).includes('004821'),'the digits are never in the notification')
  emit({type:'copied',id:'unrelated'})
  assert.equal(useData.getState().local,local)
  emit({type:'copied',id:'in'})
  assert.equal(useData.getState().local.letters[0].result,'Copied')
  assert.equal(useData.getState().demo,demo)
  assert.equal(useData.getState().box,'demo')
})

test('mail that was put off and cards with a deadline ring once, a muted mailbox stays silent',t=>{
  const card=(due:string)=>({action:'complete' as const,title:'Send the proof',detail:'',draft:'',blocks:[],spec:{kind:'note' as const,due,mode:'by' as const}})
  const held:Letter={...incoming,kind:'action',plan:card('2099-01-01'),later:now-1,putOff:now-90000}
  const {shown}=harness(t,{...empty,letters:[held]})
  useView.setState({now:now+5})
  useView.setState({now:now+6})
  assert.deepEqual(shown.map(n=>[n.id,n.kind]),[[held.id,'task']])
  assert.ok(useData.getState().local.letters[0].rang)
  useMail.setState({accounts:[{...account,paused:true}]})
  useData.setState({local:{...empty,letters:[{...held,id:'other'}]}})
  useView.setState({now:now+7})
  assert.equal(shown.length,1)
})
test('the mailbox is named only when there is more than one',t=>{
  const {shown}=harness(t,empty)
  useMail.setState({accounts:[account,{...setupFor(userB),id:'b',paused:false}]})
  useData.setState({local:mergePage(empty,'a',page({...incoming,kind:'otp',code:'004821'}),now)})
  assert.equal(shown[0].label,'Work')
})
