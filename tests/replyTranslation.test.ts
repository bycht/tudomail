import {test} from 'node:test'
import assert from 'node:assert/strict'
import {makeDraft,type Draft,type Letter} from '../src/model.ts'
import {demoReply,directReply,replyDestination,replyIssue,replyOutput,replySource} from '../src/replyTranslation.ts'
import {demoInbox} from '../src/seed.ts'
import {localizedInbox} from '../src/samples.ts'
import {recordDelivery,type Delivery} from '../src/mailAccounts.ts'
import {queueDelivery} from '../src/delivery.ts'
import {dismiss,show,useData,useView} from '../src/store.ts'
import {useMail} from '../src/sync.ts'

const sender={id:'work',email:'alex@studio.example',name:'Alex'}
const incoming:Letter={id:'sample',address:'aoi@kito.example',from:'Aoi',messageId:'<original@kito.example>',
  text:'どちらの日に発送いたしましょうか。',subject:'見本誌の発送日',folder:'inbox',time:1,kind:'reply',accountId:'work'}
const draft:Draft={...makeDraft(incoming),text:'木曜日の発送でお願いします。',replyLanguage:'ja'}
const authored={text:'周四寄出就好。',language:'zh-CN'}
const receipt={time:10,messageId:'<sent@studio.example>'}
const empty={letters:[incoming],drafts:[draft]}

test('Follow the exact incoming message, and ask again for an ambiguous language or changed audience',()=>{
  const fresh=makeDraft(incoming)
  assert.equal(replyDestination(fresh,incoming,'ja','auto').target,'ja')
  assert.equal(replyDestination(fresh,incoming,undefined,'auto').target,undefined)
  assert.equal(replyDestination(fresh,incoming,'und','auto').target,undefined)
  assert.equal(replyDestination(fresh,incoming,'ja','raw').target,'raw')
  assert.equal(replyDestination(fresh,incoming,'ja','fr').target,'fr')
  for(const update of [{cc:'copy@example.org'},{bcc:'copy@example.org'},{to:'other@example.org'},{to:fresh.to+', b@example.org'}]){
    const changed={...fresh,...update}
    assert.equal(replyDestination(changed,incoming,'ja','auto').target,undefined)
    assert.equal(replyDestination({...changed,replyLanguage:'ko'},incoming,'ja','auto').target,'ko')
  }
  const redirected={...incoming,replyTo:'support@kito.example'}
  assert.equal(replyDestination(makeDraft(redirected),redirected,'ja','auto').target,undefined)
})

test('Following up on my sent mail resolves its earlier correspondent, avoiding another mailbox or a later thread',()=>{
  const sent=recordDelivery(empty,draft,sender,receipt,sender.id,authored).letters[0]
  const distractors=[{...incoming,id:'other',time:5,messageId:'<other@kito.example>'},
    {...incoming,id:'newer',time:11},{...incoming,id:'other-account',accountId:'home',time:8}]
  assert.equal(replySource(incoming,distractors),incoming)
  assert.equal(replySource(sent,[...distractors,incoming]),incoming)
  assert.equal(replySource({...sent,reference:undefined},[...distractors,incoming]),incoming)
  assert.equal(replySource({...sent,reference:undefined,threadRefs:[]},distractors),distractors[0])
  assert.equal(replySource({...sent,cc:'someone@org.example'},[incoming]),undefined)
})

test('Only a direct reply to the original sender may use incoming text as model context',()=>{
  assert.equal(directReply(draft,incoming),true)
  for(const changes of [{cc:'other@x.example'},{bcc:'other@x.example'},{to:'changed@x.example'},{to:draft.to+', other@x.example'}]){
    assert.equal(directReply({...draft,...changes},incoming),false)
  }
  assert.equal(directReply(draft,{...incoming,replyTo:'billing@kito.example'}),false)
  assert.equal(directReply(draft,undefined),false)
})

test('Sample replies switch between the three built-in languages only for exact matches',()=>{
  const demo=demoInbox()
  const original=demo.letters.find(l=>l.id==='jia')!
  const chinese=localizedInbox(demo,true,'zh-CN').letters.find(l=>l.id==='jia')!.suggestions![0]
  const japanese=localizedInbox(demo,true,'ja').letters.find(l=>l.id==='jia')!.suggestions![0]
  assert.deepEqual(demoReply(original,chinese,'ja'),{source:'zh-CN',text:japanese})
  assert.deepEqual(demoReply(original,japanese,'en'),{source:'ja',text:original.suggestions![0]})
  assert.equal(demoReply(original,chinese+'我会迟到。','ja'),undefined)
  assert.equal(demoReply(original,chinese,'fr'),undefined)
  assert.equal(demoReply({...incoming,suggestions:[chinese]},chinese,'ja'),undefined)
})

test('Stale, empty, oversized and failed translations cannot become sendable',()=>{
  const request={text:authored.text,target:'ja'}
  const value={text:draft.text,source:authored.language}
  assert.equal(replyOutput(request,undefined),'pending')
  assert.equal(replyOutput({...request},{request,value}),'pending')
  assert.equal(replyOutput({...request,text:'周五寄出'},{request,value}),'pending')
  assert.equal(replyOutput({...request,target:'en'},{request,value}),'pending')
  assert.equal(replyOutput(request,{request}),'error')
  for(const text of ['   ','一'.repeat(65001),authored.text]){
    assert.equal(replyOutput(request,{request,value:{...value,text}}),'error')
  }
  assert.equal(replyOutput(request,{request,value}),value)
})

test('Only AI can identify an unchanged real draft, and it cannot reword a same-language reply',()=>{
  const request={text:'  Thanks!\n\nAlex  ',target:'en'}
  assert.equal(replyOutput(request,undefined),'pending')
  assert.deepEqual(replyOutput(request,{request,value:{source:'en',text:'Thank you.'}}),{source:'en',text:request.text})
  assert.equal(replyOutput(request,{request,value:{source:'und',text:request.text.trim()}}),'error')
  const mixed={text:'Merci, see you on Friday.',target:'ja'}
  const translated={source:'und',text:'ありがとうございます。金曜日にお会いしましょう。'}
  assert.deepEqual(replyOutput(mixed,{request:mixed,value:translated}),translated)
})

test('Connection, unsupported text and demo limitations offer different guidance',()=>{
  assert.match(replyIssue('disabled',false),/connection/)
  assert.match(replyIssue('invalid',false),/text reliably/)
  assert.match(replyIssue('sensitive',false),/Sensitive/)
  assert.match(replyIssue('disabled',true),/demo/)
})

test('Partial delivery keeps the exact sent body and retries only the rejected addresses with the writer’s draft',()=>{
  const mixed={...draft,cc:'cc@example.org',bcc:'blind@example.org'}
  const result=recordDelivery(empty,mixed,sender,{...receipt,rejected:['cc@example.org','blind@example.org']},sender.id,authored)
  const [sent]=result.letters,[retry]=result.drafts
  assert.equal(sent.text,draft.text)
  assert.equal(sent.subject,'Re: '+incoming.subject)
  assert.deepEqual(sent.authored,authored)
  assert.equal(sent.cc,undefined)
  assert.equal(sent.bcc,undefined)
  assert.equal(retry.text,authored.text)
  assert.equal(retry.to,'')
  assert.equal(retry.cc,mixed.cc)
  assert.equal(retry.bcc,mixed.bcc)
  assert.equal(retry.replyLanguage,'ja')
})

test('Undo restores the text that the writer entered, not the translated delivery snapshot',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const data=useData.getState(),view=useView.getState(),mail=useMail.getState()
  t.after(()=>{useData.setState(data,true);useView.setState(view,true);useMail.setState(mail,true)})
  useData.setState({box:'demo',demo:empty})
  show({type:'compose',draft})
  const pending=queueDelivery(draft,incoming,dismiss,undefined,undefined,authored)
  await Promise.resolve()
  assert.equal(useData.getState().demo.drafts[0].text,authored.text)
  useMail.getState().undoSend!()
  await pending
  const active=useView.getState().overlay
  assert.ok(active?.type==='compose')
  assert.equal(active.draft.text,authored.text)
  assert.equal(active.draft.replyLanguage,'ja')
  assert.deepEqual(useData.getState().demo.letters,[incoming])
})

test('Only the outgoing body and original subject reach the transport. Failure leaves the original in drafts.',async t=>{
  const data=useData.getState(),view=useView.getState(),mail=useMail.getState()
  t.after(()=>{useData.setState(data,true);useView.setState(view,true);useMail.setState(mail,true)})
  useData.setState({box:'local',local:empty})
  const requests:Delivery[]=[]
  const client={undoSend:async()=>false,send:async (request:Delivery)=>{
    requests.push(request)
    return requests.length===1?{error:'offline'}:{data:receipt}
  }}
  Object.defineProperty(globalThis,'window',{configurable:true,value:{breeze:{mail:client}}})
  t.after(()=>{Reflect.deleteProperty(globalThis,'window')})
  await queueDelivery(draft,incoming,()=>{},sender,sender.id,authored)
  assert.equal(useData.getState().local.drafts[0].text,authored.text)
  assert.equal(useData.getState().local.letters.length,1)
  await queueDelivery(draft,incoming,()=>{},sender,sender.id,authored)
  assert.equal(requests.length,2)
  for(const request of requests){
    assert.equal(request.text,draft.text)
    assert.equal(request.subject,draft.subject)
    assert.equal(request.inReplyTo,incoming.messageId)
    assert.equal(JSON.stringify(request).includes(authored.text),false)
    assert.equal('replyLanguage' in request,false)
  }
  assert.equal(useData.getState().local.drafts.length,0)
  assert.deepEqual(useData.getState().local.letters[0].authored,authored)
})
