import assert from 'node:assert/strict'
import test from 'node:test'
import type {Letter} from '../src/model.ts'
import {useData} from '../src/store.ts'
import {useView,view,type View} from '../src/view.ts'
import {pick,selectAll,selectable} from '../src/select.ts'

const now=Date.now(),mail=(id:string,minutes:number,changes:Partial<Letter>={}):Letter=>({
  id,time:now-minutes*60_000,messageId:'<'+id+'@studio.example>',accountId:'work',from:'Lin',address:'lin@studio.example',
  subject:id,text:id,folder:'inbox',kind:'read',...changes,
})
const issue=(name:string,minutes:number,changes:Partial<Letter>={})=>mail(name,minutes,{kind:'newsletter',from:name,address:name+'@news.example',...changes})
const show=(letters:Letter[],patch:Partial<View>)=>{
  useData.setState({box:'local',local:{letters,drafts:[]}})
  view({open:undefined,picked:[],chosen:[],only:undefined,mailbox:undefined,now,...patch})
}

test('Everything in a list can be selected, and a range from the line that was picked before',()=>{
  const letters=['a','b','c','d','e'].map((id,i)=>mail(id,i+1))
  show([...letters,mail('gone',9,{folder:'trash'}),issue('weekly',10)],{place:'inbox',mode:'list'})
  assert.deepEqual(selectable(),['a','b','c','d','e'])
  assert.equal(selectAll(),true)
  assert.deepEqual(useView.getState().picked,['a','b','c','d','e'])
  view({picked:[]})
  pick('b')
  pick('d',true)
  assert.deepEqual(useView.getState().picked,['b','c','d'])
  // Upwards as well, and without losing what was there.
  pick('a',true)
  assert.deepEqual([...useView.getState().picked].sort(),['a','b','c','d'])
  pick('c')
  assert.deepEqual([...useView.getState().picked].sort(),['a','b','d'])
})

test('Lines that stand for several emails, and an open email, leave nothing to select',()=>{
  show([mail('a',1),mail('b',2)],{place:'inbox',mode:'people'})
  assert.deepEqual(selectable(),[])
  assert.equal(selectAll(),false)
  show([mail('a',1),mail('b',2)],{place:'inbox',mode:'list',open:'a'})
  assert.deepEqual(selectable(),[])
})

test('All subscriptions are selected except those that were left already',()=>{
  show([issue('weekly',1),issue('daily',2),issue('left',3,{unsubscribeStatus:'submitted'})],{place:'papers',sub:'manage'})
  assert.equal(selectable().length,2)
  selectAll()
  const {chosen,picked}=useView.getState()
  assert.deepEqual(chosen,selectable())
  assert.deepEqual(picked,[])
  view({sub:'brief'})
  assert.deepEqual(selectable(),[])
})
