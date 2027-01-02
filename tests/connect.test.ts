import assert from 'node:assert/strict'
import test,{type TestContext} from 'node:test'
import {connectAI,disconnectAI,isConnected} from '../src/assistant.ts'
import {reread} from '../src/reread.ts'
import {ownName,profileName,useAI,useData} from '../src/store.ts'
import {useMail} from '../src/sync.ts'
import type {AccountState} from '../src/prepared.ts'
import type {Letter} from '../src/model.ts'

function setup(t:TestContext,breeze:object){
  const ai=useAI.getState(),data=useData.getState(),mail=useMail.getState()
  Object.defineProperty(globalThis,'window',{configurable:true,value:{breeze,clearTimeout,setTimeout}})
  t.after(()=>{useAI.setState(ai,true);useData.setState(data,true);useMail.setState(mail,true);Reflect.deleteProperty(globalThis,'window')})
}
/** The main process: one saved connection, and the same rules about replacing it. */
function desk(saved:AccountState){
  const asked:{provider:string,replace?:boolean}[]=[]
  let fail:AccountState['error']
  return {asked,fail:(e:AccountState['error'])=>{fail=e},ai:{
    status:async()=>saved,cancel:()=>{},clearKey:()=>{},
    connect:async(input:{provider:'chatgpt'|'openai',replace?:boolean})=>{
      asked.push({provider:input.provider,replace:input.replace})
      if(saved.provider&&!input.replace&&(input.provider!=='chatgpt'||!saved.error||saved.provider!==input.provider)||!saved.provider&&input.replace)return {error:'connection' as const}
      if(fail)return {...saved,error:fail}
      return saved={provider:input.provider,since:5}
    },
    disconnect:async()=>saved={},
  }}
}

test('A first connection also turns translation on, unless the reader said no',async t=>{
  const d=desk({})
  setup(t,d)
  useData.setState({box:'local',translation:{enabled:false,reading:'',reply:'auto',cloud:false}})
  assert.equal(await isConnected(),false)
  assert.equal(await connectAI({provider:'chatgpt',returning:false,includeExisting:false}),undefined)
  assert.deepEqual(d.asked,[{provider:'chatgpt',replace:false}])
  assert.equal(useAI.getState().account.provider,'chatgpt')
  assert.deepEqual(useData.getState().translation,{enabled:true,reading:'',reply:'auto',cloud:true})
  await disconnectAI()
  assert.equal(useData.getState().translation.cloud,false)
  useData.setState({translation:{enabled:false,reading:'raw',reply:'auto',cloud:false}})
  await connectAI({provider:'chatgpt',returning:false,includeExisting:false})
  assert.equal(useData.getState().translation.cloud,false)
})
test('A key that stopped working can be replaced by another one or by a plan',async t=>{
  const d=desk({provider:'openai',error:'login'})
  setup(t,d)
  useAI.setState({account:{provider:'openai',error:'login'}})
  assert.equal(await isConnected(),true)
  assert.equal(await connectAI({provider:'openai',id:'1',model:'gpt-6.3-astra',includeExisting:false}),undefined)
  assert.equal(await connectAI({provider:'chatgpt',returning:false,includeExisting:false}),undefined)
  assert.deepEqual(d.asked.map(a=>a.replace),[true,true])
})
test('Signing in again keeps the plan, and a failed try leaves the old connection as it was',async t=>{
  const d=desk({provider:'chatgpt',error:'expired',since:3})
  setup(t,d)
  useAI.setState({account:{provider:'chatgpt',error:'expired',since:3}})
  d.fail('denied')
  assert.equal(await connectAI({provider:'chatgpt',returning:true,includeExisting:false}),'denied')
  assert.deepEqual(useAI.getState().account,{provider:'chatgpt',error:'expired',since:3})
  assert.equal(useAI.getState().busy,undefined)
  d.fail(undefined)
  assert.equal(await connectAI({provider:'chatgpt',returning:true,includeExisting:false}),undefined)
  assert.deepEqual(d.asked.map(a=>a.replace),[false,false])
  assert.equal(useAI.getState().account.error,undefined)
})
test('Mail read once more gets its words and loses what was worked out from the broken ones',async t=>{
  const half:Letter={id:'half',accountId:'a',from:'Lin',address:'lin@studio.example',subject:'Panels',text:'',time:1,folder:'inbox',kind:'read',star:true,summary:'wrong',trouble:'garbled',remote:{uid:4,validity:'1',limited:true}}
  const asked:object[]=[]
  setup(t,{mail:{readAgain:async(input:object)=>{asked.push(input);return {data:{...half,id:'other',text:'All the words',star:undefined,summary:undefined,trouble:undefined,kind:'reply'}}}}})
  useData.setState({box:'local',local:{letters:[half],drafts:[]}})
  useMail.setState({accounts:[{id:'a',paused:false}] as never})
  assert.equal(await reread(half,{charset:'gb18030'}),undefined)
  assert.deepEqual(asked,[{accountId:'a',uid:4,validity:'1',sent:undefined,charset:'gb18030'}])
  const [l]=useData.getState().local.letters
  assert.equal(l.id,'half')
  assert.equal(l.text,'All the words')
  assert.equal(l.star,true)
  for(const key of ['summary','trouble'])assert.ok(!(key in l),key)
  assert.ok(!l.remote?.limited)
  useMail.setState({accounts:[{id:'a',paused:true}] as never})
  assert.equal(await reread(l),'unavailable')
})
test('The name of the person in the sample never goes out with real mail',()=>{
  useData.setState({box:'demo',name:'Alex',named:undefined})
  assert.equal(profileName(),'Alex')
  // A mailbox added while the sample is open asks for this one.
  assert.equal(ownName(useData.getState()),'')
  useData.setState({box:'local'})
  assert.equal(profileName(),'')
  useData.setState({name:'Alex',named:true})
  assert.equal(profileName(),'Alex')
  useData.setState({box:'demo',name:'Lin Ran ',named:undefined})
  assert.equal(ownName(useData.getState()),'Lin Ran ')
})
