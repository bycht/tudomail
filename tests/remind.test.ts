import assert from 'node:assert/strict'
import test from 'node:test'
import {bellBefore,digestOf,ringsAt} from '../src/remind.ts'
import type {CardSpec} from '../src/cards/spec.ts'
import type {Letter} from '../src/model.ts'

const at=(day:number,hour=0,minute=0)=>+new Date(2027,0,day,hour,minute)
const mail=(id:string,spec:CardSpec|undefined,changes:Partial<Letter>={}):Letter=>({id,from:'Lin',address:'lin@studio.example',subject:id,text:id,time:at(4,9),arrived:at(4,9),folder:'inbox',kind:'action',
  ...(spec?{plan:{action:'complete',title:'Do '+id,detail:'',draft:'',blocks:[],spec}}:{}),...changes})
const all={ahead:'three',follow:true} as const

test('A deadline with a time rings ahead of it, a day alone rings in the morning',()=>{
  assert.equal(bellBefore('2027-01-08T16:00','hour'),at(8,15))
  assert.equal(bellBefore('2027-01-08T16:00','three'),at(8,13))
  assert.equal(bellBefore('2027-01-08','three'),at(8,9))
  assert.equal(bellBefore('2027-01-08','day'),at(7,9))
  assert.equal(bellBefore('2027-01-08T16:00','off'),undefined)
  assert.equal(bellBefore('Friday','hour'),undefined)
})
test('Each moment rings once, and nothing rings about what is over, done or waiting',()=>{
  const due=mail('due',{kind:'bill',amount:20,due:'2027-01-08T16:00',mode:'by'}),now=at(8,13,5)
  const ids=(letters:Letter[],when=now,options:Parameters<typeof ringsAt>[2]=all)=>ringsAt(letters,when,options).map(r=>r.id)
  assert.deepEqual(ids([due]),['due'])
  assert.match(ringsAt([due],now,all)[0].body,/^Lin, /)
  assert.deepEqual(ids([{...due,rang:at(8,13)}]),[])
  assert.deepEqual(ids([due],at(8,12,59)),[])
  assert.deepEqual(ids([due],at(8,16,1)),[])
  assert.deepEqual(ids([due],now,{ahead:'off',follow:true}),[])
  for(const change of [{result:'Done' as const},{folder:'archive' as const},{history:true}])assert.deepEqual(ids([{...due,...change}]),[])
  assert.deepEqual(ids([mail('parcel',{kind:'track',due:'2027-01-08T16:00',rows:[{label:'a'},{label:'b',state:'now'}]})]),[])
  assert.deepEqual(ids([mail('open',{kind:'note',due:'2027-01-08T10:00',mode:'from'})]),[])
  // Asked for by hand, or put off until now.
  assert.deepEqual(ids([mail('asked',undefined,{kind:'read',remindAt:at(8,13)})]),['asked'])
  assert.deepEqual(ids([mail('later',undefined,{kind:'read',later:at(8,13)})]),['later'])
  assert.deepEqual(ids([mail('later',undefined,{kind:'read',later:at(8,13)})],now,{ahead:'three',follow:false}),[])
  // The app was closed for days: that is over, not news.
  assert.deepEqual(ids([mail('asked',undefined,{kind:'read',remindAt:at(5,13)})]),[])
})
test('The morning line counts what is due today and names the first three',()=>{
  const now=at(8,8,30),due=(id:string,day='08')=>mail(id,{kind:'note',due:'2027-01-'+day})
  assert.equal(digestOf([due('a','12')],now),undefined)
  assert.deepEqual(digestOf([due('a')],now),{title:'1 thing to do today',body:'Do a'})
  const many=digestOf(['a','b','c','d'].map(id=>due(id)),now)!
  assert.equal(many.title,'4 things to do today')
  assert.match(many.body,/ and more$/)
})
