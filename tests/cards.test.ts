import assert from 'node:assert/strict'
import test from 'node:test'
import {cardSchema,checkCard,topicName,type MailExcerpt} from '../src/prepared.ts'
import {applyPreparation,doubted} from '../src/prepareQueue.ts'
import {doKinds,modelKinds,replyKinds} from '../src/cards/spec.ts'
import {kindName} from '../src/cards/kinds.ts'
import {tasksOn} from '../src/board.ts'
import {analyze} from '../src/parse.ts'
import {automaticInput} from '../desktop/ai/generate.ts'

// What a model sends back, with every field the strict schema asks for.
const row=(label:string,more:object={})=>({label,value:'',note:'',at:'',amount:0,state:'',options:[] as string[],...more})
const card=(kind:string,more:object={})=>({kind,due:'',mode:'',part:'',start:'',end:'',place:'',before:'',amount:0,was:0,unit:'',every:'',note:'',ref:'',rows:[] as object[],answers:[] as object[],template:'',wire:'',link:0,...more})
const reply=(spec:object,more:object={})=>({summary:'Lin asks about Friday.',title:'Come on Friday?',card:spec,doubt:{why:'none',say:'',quotes:[]},marks:[],topic:'',topicLine:'',replaces:0,highlight:'',points:[],...more})
const mail:MailExcerpt={subject:'Friday',text:'Can you come on Friday at 10 in room 302? Details [link] and [link]. Please answer by Thursday.',lang:'en'}
const made=(spec:object,more:object={},excerpt=mail)=>{const r=checkCard(reply(spec,more),excerpt);assert.ok('card' in r,JSON.stringify(r));return r}

test('The sample answer fits the schema exactly, so nothing is asked for that is never read',()=>{
  const fits=(schema:Record<string,unknown>,value:unknown):void=>{
    if(schema.type==='object'){
      const properties=schema.properties as Record<string,Record<string,unknown>>
      assert.deepEqual(Object.keys(value as object).sort(),Object.keys(properties).sort())
      assert.deepEqual(schema.required,Object.keys(properties))
      assert.equal(schema.additionalProperties,false)
      for(const [key,inner] of Object.entries(properties))fits(inner,(value as Record<string,unknown>)[key])
    }else if(schema.type==='array')for(const item of value as unknown[])fits(schema.items as Record<string,unknown>,item)
    else{
      assert.equal(typeof value,schema.type==='integer'?'number':schema.type)
      if(schema.enum)assert.ok((schema.enum as string[]).includes(value as string),String(value))
    }
  }
  fits(cardSchema,reply(card('slots',{rows:[row('Tue',{options:['a','b']})],answers:[{label:'Yes',text:'Yes',original:''}]})))
  assert.ok(!modelKinds.includes('code')&&!modelKinds.includes('parcel'),'codes and pickups never come from a model')
  for(const kind of modelKinds)assert.ok(kindName(kind))
})
test('Facts become a picture, empty fields leave no trace and links must exist',()=>{
  const r=made(card('rsvp',{start:'2027-01-08T10:00',end:'2027-01-08T09:00',due:'2027-01-07',mode:'by',place:'Room 302',link:2,answers:[{label:'Going',text:'I will be there.',original:''},{label:'',text:'x',original:''}],template:'I can do {choice}.'}))
  assert.equal(r.card?.action,'reply')
  // An end before the start is dropped, the rest stays.
  assert.deepEqual(r.card?.spec,{kind:'rsvp',due:'2027-01-07',start:'2027-01-08T10:00',mode:'by',place:'Room 302',answers:[{label:'Going',text:'I will be there.'}],template:'I can do {choice}.',link:2})
  assert.equal(r.card?.doubt,undefined)
  assert.equal(made(card('offer',{amount:20,link:3})).card?.spec?.link,undefined)
  assert.equal(made(card('bill',{amount:20})).card?.action,'complete')
  assert.equal(made(card('refund',{amount:-20})).card?.action,'review')
})
test('Without the facts its picture needs, the email is quoted instead',()=>{
  for(const spec of [card('rsvp'),card('slots',{rows:[row('only one')]}),card('bill'),card('moved',{rows:[row('a',{at:'2027-01-08'})]}),card('track',{rows:[row('a'),row('b')]}),card('bill',{amount:Number.NaN})]){
    const r=made(spec)
    assert.equal(r.card?.spec,undefined)
    assert.deepEqual(r.card?.doubt,{why:'unsure'})
    assert.ok(r.card?.title)
  }
  assert.deepEqual(made(card('bill'),{},{...mail,text:'x'.repeat(6000)}).card?.doubt,{why:'long'})
  const unsure=made(card('rsvp',{start:'2027-01-08T10:00'}),{doubt:{why:'mismatch',say:'Friday is the 8th',quotes:['Friday at 10','not in the email']}})
  assert.deepEqual(unsure.card?.doubt,{why:'mismatch',say:'Friday is the 8th',quotes:['Friday at 10']})
  assert.deepEqual(checkCard(reply(card('teleport')),mail),{error:'invalid'})
})
test('Nothing to do is a result of its own, with what is worth knowing',()=>{
  const r=made(card('none'),{marks:['room 302','not there','a'],topic:'Open day',topicLine:'Friday at 10 stands'})
  assert.equal(r.card,null)
  assert.deepEqual(r,{card:null,summary:'Lin asks about Friday.',marks:['room 302'],topic:'Open day',topicLine:'Friday at 10 stands'})
  const news=made(card('none'),{highlight:'Forty posters',points:['Forty posters','The third one','','Forty posters'],topic:'Posters'},{...mail,subscription:true})
  assert.deepEqual(news,{card:null,summary:'Lin asks about Friday.',highlight:'Forty posters',points:['Forty posters','The third one']})
})
test('A matter is never named by a number, an address or a whole sentence',()=>{
  for(const bad of ['12345678','a@b.example','https://x.example','a very long sentence that says everything','<b>x</b>',7])assert.equal(topicName(bad),'')
  assert.equal(topicName(' 《沿海公路》\n封面 '),'《沿海公路》 封面')
})
test('The model hears known topics, the kind the reader chose and the tone, and nothing about them otherwise',()=>{
  const plain=automaticInput({...mail,arrived:1,sentAt:1})
  assert.doesNotMatch(plain,/topic|tone|undefined/i)
  const told=automaticInput({...mail,arrived:1,sentAt:1,topics:['Open day','Chairs'],as:'bill'})
  assert.match(told,/Open day/)
  assert.match(told,/Chairs/)
  assert.match(told,/bill/)
})
test('A card keeps its place on Today when the assistant gives up, and says why',()=>{
  const l={...analyze({subject:'Invoice',text:'Can you pay this by Friday?',from:'Lin',address:'lin@studio.example',time:5}),arrived:5}
  for(const why of ['slow','paused','secret'] as const){
    const [task]=tasksOn([{...l,plan:doubted(l,why)}],10)
    assert.equal(task.doubt?.why,why)
    assert.equal(task.title,'Invoice')
  }
  const done=applyPreparation(l,made(card('bill',{amount:20,unit:'$',due:'2027-01-08'}),{title:'Pay Lin',topic:'Chairs'}))
  const [task]=tasksOn([done],+new Date(2027,0,4))
  assert.equal(task.kind,'bill')
  assert.equal(task.title,'Pay Lin')
  assert.equal(done.topic,'Chairs')
  assert.equal(done.reviewed,undefined)
  assert.ok(doKinds.includes('bill')&&!(replyKinds as readonly string[]).includes('bill'))
})
