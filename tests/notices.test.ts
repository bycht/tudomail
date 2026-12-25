import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {createNotices} from '../desktop/notices.ts'
import {mergePage,type MailPage} from '../src/mailAccounts.ts'
import {minute,type Inbox,type Letter} from '../src/model.ts'
import {codeAvailable,codeDeadline,newCodes,markCodeCopied,type NoticeEvent} from '../src/notices.ts'

const now=Date.UTC(2026,11,25,10)
const cursor={validity:'3',high:9}
const item=(uid=10,code='001277'):Letter=>({
  id:'letter-'+uid,accountId:'a',remote:{validity:'3',uid},messageId:'<m'+uid+'@issuer.example>',
  address:'verify@issuer.example',from:'Private sender',time:now,kind:'otp',code,folder:'inbox',
  subject:'Your code '+code,text:'Private content',contentDigest:'digest-'+uid,
})
const page=(...letters:Letter[]):MailPage=>({letters,cursor:{...cursor,high:Math.max(...letters.map(l=>l.remote!.uid))}})
const before:Inbox={letters:[],drafts:[],cursors:{a:cursor,b:cursor}}
function setup(t:TestContext){
  t.mock.timers.enable({apis:['Date','setTimeout'],now})
  const shown:{content:object,activate:()=>void,failed:()=>void,closed:boolean}[]=[]
  const events:NoticeEvent[]=[]
  const copied:string[]=[]
  const status={unlocked:true,focused:0}
  const notices=createNotices({
    display(content,activate,failed){
      const n={content,activate,failed,closed:false}
      shown.push(n)
      return ()=>{n.closed=true}
    },
    event:e=>events.push(e),copy:code=>copied.push(code),
    foreground:()=>status.focused++,unlocked:()=>status.unlocked,
  })
  t.after(()=>notices.clear())
  const show=(l:Letter)=>notices.show({kind:'code',id:l.id,label:'Work'})
  return {notices,shown,events,copied,status,show}
}

test('first sync, old pages, duplicate copies, read mail and expired codes stay silent',()=>{
  const l=item()
  for(const change of [{read:true},{history:true},{result:'Copied' as const},{later:now+10},{time:now+3*minute},
    {time:now-10*minute},{expires:now},{remote:undefined},{remote:{...l.remote!,limited:true}},{accountId:undefined},
    {code:'1234\n'},{code:'123'},{code:'123456789'},{code:'x277'}]){
    assert.equal(codeAvailable({...l,...change},now),false,JSON.stringify(change))
  }
  assert.equal(codeDeadline(l),now+10*minute)
  assert.equal(codeDeadline({...l,expires:now+minute}),now+minute)
  assert.deepEqual(newCodes(before,mergePage({...before,cursors:{}},'a',page(l),now),now),[])
  assert.deepEqual(newCodes(before,mergePage(before,'a',page(l),now,true),now),[])
  const after=mergePage(before,'a',page(l),now)
  const duplicate=mergePage(after,'b',page({...l,id:'other',accountId:'b'}),now)
  assert.equal(duplicate.letters.length,1)
  assert.deepEqual(newCodes(after,duplicate,now),[])
  assert.deepEqual(newCodes(before,after,now).map(m=>m.code),['001277'])
  assert.equal(markCodeCopied(after,l.id,now).letters[0].result,'Copied')
  assert.equal(markCodeCopied(after,'missing',now),after)
})

test('only a verified fresh server result can be copied, by one click, without disclosing its digits',t=>{
  const {notices,shown,status,copied,events,show}=setup(t)
  const l=item()
  for(const [at,older] of [[undefined,false],[cursor,true],[{...cursor,validity:'4'},false],[{...cursor,high:11},false]] as const){
    notices.capture(page(l),at,older)
    show(l)
  }
  assert.equal(shown.length,0)
  notices.capture(page(l),cursor)
  show({...l,id:'fabricated'})
  show(l);show(l)
  assert.equal(shown.length,1)
  const content=JSON.stringify(shown[0].content)
  assert.match(content,/issuer\.example/)
  assert.match(content,/Work/)
  assert.doesNotMatch(content,/001277|Private|verify@/)
  assert.deepEqual(copied,[])
  shown[0].activate();shown[0].activate()
  assert.deepEqual(copied,['001277'])
  assert.equal(status.focused,0)
  assert.equal(shown[0].closed,true)
  assert.deepEqual(events.filter(e=>e.type==='copied'),[{type:'copied',id:l.id}])
  assert.doesNotMatch(JSON.stringify(events),/001277/)
})

test('newer codes supersede older ones even if already read, independent senders stay actionable',t=>{
  const {notices,shown,copied,show}=setup(t)
  const l=item(), newer=item(11,'4444'), independent={...item(12,'8888'),address:'auth@other.example'}
  const batch=page(newer,independent,l)
  assert.deepEqual(newCodes(before,mergePage(before,'a',batch,now),now).map(m=>m.code).sort(),['4444','8888'])
  notices.capture(batch,cursor)
  show(l);show(newer);show(independent)
  assert.equal(shown.length,2)
  const read={...item(13,'7777'),read:true}
  notices.capture(page(read),batch.cursor)
  assert.equal(shown[0].closed,true)
  shown[0].activate();shown[1].activate()
  assert.deepEqual(copied,['8888'])
  assert.deepEqual(newCodes(before,mergePage(before,'a',page(l,read),now),now),[])
})

test('expiry, timeout, lock, account removal and failed delivery invalidate existing actions',t=>{
  const {notices,shown,copied,events,show,status}=setup(t)
  const fresh=(uid:number)=>({...item(uid),time:Date.now(),expires:Date.now()+minute})
  const first=fresh(10)
  notices.capture(page(first),cursor)
  t.mock.timers.tick(31_000)
  show(first)
  assert.equal(shown.length,0)
  const post=(uid:number)=>{const l=fresh(uid);notices.capture(page(l),cursor);show(l);return shown.at(-1)!}
  const expiring=post(11)
  t.mock.timers.tick(minute)
  assert.equal(expiring.closed,true)
  expiring.activate()
  const removed=post(12)
  notices.dismiss(item(12).id)
  removed.activate()
  const locked=post(13)
  status.unlocked=false
  locked.activate()
  post(14)
  assert.equal(shown.length,3)
  status.unlocked=true
  const failed=post(15)
  failed.failed();failed.activate()
  assert.equal(events.filter(e=>e.type==='failed').length,1)
  const cleared=post(16)
  notices.clear()
  cleared.activate()
  assert.deepEqual(copied,[])
})

test('a follow-up opens the app without showing content or touching the clipboard',t=>{
  const {notices,shown,events,copied,status}=setup(t)
  notices.show({kind:'follow',id:'sent-123',label:'工作'})
  assert.match(JSON.stringify(shown[0].content),/工作/)
  shown[0].activate()
  assert.equal(status.focused,1)
  assert.deepEqual(copied,[])
  assert.deepEqual(events[0],{type:'review',id:'sent-123'})
})
