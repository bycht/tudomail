import assert from 'node:assert/strict'
import test from 'node:test'
import {settleElsewhere} from '../src/elsewhere.ts'
import type {Inbox,Letter} from '../src/model.ts'

const asked:Letter={id:'ask',messageId:'<ask@studio.example>',accountId:'work',from:'Lin',address:'lin@studio.example',subject:'Panel size',text:'Is 60 × 90 fine?',time:10,folder:'inbox',kind:'reply',pinned:5}
const answer:Letter={id:'out',messageId:'<out@home.example>',accountId:'work',threadRefs:['<root@studio.example>','<ask@studio.example>'],from:'Me',address:'me@home.example',to:'lin@studio.example',
  subject:'Re: Panel size',text:'Hi Lin,\n60 × 90 is fine\n\nSent from my phone',time:20,folder:'sent',kind:'read',handheld:true}
const box=(...letters:Letter[]):Inbox=>({letters,drafts:[]})

test('An answer from a phone finishes the letter here too, with what was said',()=>{
  const [l]=settleElsewhere(box(asked),[answer]).letters
  assert.equal(l.folder,'archive')
  assert.equal(l.result,'Replied')
  assert.equal(l.finished,20)
  assert.equal(l.how,'answered on your phone: 60 × 90 is fine')
  assert.equal(l.pinned,undefined)
  assert.equal(settleElsewhere(box(asked),[{...answer,handheld:undefined}]).letters[0].how,'answered elsewhere: 60 × 90 is fine')
})
test('Only the last letter of the thread, in the same mailbox, that was new here is touched',()=>{
  for(const change of [{messageId:'<root@studio.example>'},{accountId:'home'},{history:true},{result:'Done' as const},{folder:'trash' as const},{time:30},{messageId:undefined}]){
    const inbox=box({...asked,...change})
    assert.equal(settleElsewhere(inbox,[answer]),inbox,JSON.stringify(change))
  }
  const shared=box({...asked,accountId:'home',copies:[{accountId:'work',uid:3,validity:'1'}]})
  assert.equal(settleElsewhere(shared,[answer]).letters[0].result,'Replied')
  assert.equal(settleElsewhere(box(asked),[]).letters[0],asked)
  // Two answers: the first one counts.
  assert.equal(settleElsewhere(box(asked),[{...answer,id:'second',time:40,text:'One more thing'},answer]).letters[0].finished,20)
})
