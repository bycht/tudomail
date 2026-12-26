import {test} from 'node:test'
import assert from 'node:assert/strict'
import {matchMail,makeDraft,type Letter} from '../src/model.ts'
import {normalizeLanguage,pieces,readingPlan,sensitiveLetter,translateParts,translationPreferences} from '../src/translationCore.ts'
import {createTranslationQueue} from '../src/translationQueue.ts'

const letter:Letter={id:'sample',from:'Aoi',address:'aoi@kito.example',time:1,folder:'inbox',kind:'reply',
  subject:'見本誌の発送日について',text:'木曜日に発送してもよろしいですか？'}

test('Language preferences require explicit enablement, independently of UI language',()=>{
  assert.deepEqual(translationPreferences(),{enabled:false,cloud:false,reply:'auto',reading:''})
  assert.deepEqual(translationPreferences({reading:'bogus',cloud:true,reply:'bad'}),translationPreferences())
  const valid={enabled:true,cloud:true,reading:'fr',reply:'raw'}
  assert.deepEqual(translationPreferences(valid),valid)
  assert.equal(normalizeLanguage('zh-Hant'),'zh-TW')
  assert.equal(normalizeLanguage('en-US'),'en')
  assert.equal(normalizeLanguage('und'),undefined)
})
test('Only the model determines language, including signatures, mixed text and short replies',()=>{
  for(const text of ['明天可以吗？\n\nOn Mon, Alex wrote:\n> Are you available?','Merci pour votre message.\nBest regards, Marie',
    '木村さん，周四寄出就好，谢谢！','封面已经更新。Could you confirm the credits by Friday?','OK','好！']){
    const original={...letter,text}
    const plan=readingPlan(original,'zh-CN')
    assert.equal(plan.source,undefined)
    assert.equal(plan.missing[0],text)
    assert.equal(plan.missing[1],letter.subject)
    for(const source of ['fr','ja','zh-CN','und']){
      const cached={...original,translation:{source,target:'zh-CN',pairs:plan.missing.map((s):[string,string]=>[s,s])}}
      assert.equal(readingPlan(cached,'zh-CN').source,source==='und'?undefined:source)
      assert.deepEqual(readingPlan(cached,'zh-CN').missing,[])
    }
  }
})
test('Reading and searching projected text leave the original, link, copy values, and reply subject untouched',()=>{
  const original:Letter={...letter,link:'https://kito.example/ship',plan:{action:'reply',title:letter.subject,detail:'',draft:'木曜日でお願いします。',
    blocks:[{type:'copy',label:'追跡番号',items:[{value:'ABC123',reply:''}]},{type:'checklist',label:'必要なもの',items:[{value:'見本誌の発送',reply:''}]}]}}
  const before=structuredClone(original)
  const {missing}=readingPlan(original,'zh-CN')
  assert.equal(missing.filter(t=>t===letter.subject).length,1)
  assert(!missing.includes('ABC123')&&!missing.includes(original.link!))
  const stored:Letter={...original,translation:{target:'zh-CN',pairs:missing.map(s=>[s,'样书译文'])}}
  const {letter:shown,translated,missing:remaining}=readingPlan(stored,'zh-CN')
  assert(translated)
  assert.deepEqual(remaining,[])
  assert.equal(shown.text,'样书译文')
  assert.equal(shown.plan?.blocks[1].items[0].value,'样书译文')
  assert.equal(shown.plan?.blocks[0].items[0].value,'ABC123')
  assert.deepEqual(original,before)
  assert.equal(makeDraft(stored).subject,'Re: '+letter.subject)
  assert(matchMail(stored,'样书译文')&&matchMail(stored,'木曜日'))
  assert(!readingPlan(stored,'fr').translated)
  assert(readingPlan({...stored,text:'更新された内容です。'},'zh-CN').missing.includes('更新された内容です。'))
})
test('Sent wording is only used for the matching body, never the subject or the wire copy',()=>{
  const sent:Letter={...letter,folder:'sent',subject:letter.text,authored:{language:'zh-CN',text:'我自己写的中文'}}
  const {letter:view,translated}=readingPlan(sent,'zh-CN')
  assert(translated)
  assert.equal(view.text,'我自己写的中文')
  assert.equal(view.subject,letter.text)
  assert.equal(sent.text,letter.text)
  assert(matchMail(sent,'自己写的中文'))
  assert.equal(readingPlan(sent,'ja').letter.text,letter.text)
})
test('Sensitive material blocks translation before any split, even in a footer',()=>{
  for(const phrase of ['Your sign-in code is 001122','取件码 1234','API key: secret','パスワード: abcdef']){
    assert(sensitiveLetter({...letter,text:'Long message. '.repeat(3000)+'\n'+phrase}))
  }
  assert(!sensitiveLetter(letter))
})
test('Long bodies split losslessly, respecting redaction boundaries and avoiding isolated surrogates',async()=>{
  const link='https://example.org/token/SECRET_TOKEN_ABCDEF'
  const s='a'.repeat(10980)+' '+link+'\r\n'+'周四寄出。'.repeat(3000)+'\n  '
  const chunks=pieces(s)
  assert(chunks.some(p=>p.includes(link)))
  assert(chunks.every(p=>p.length<=11000))
  assert.equal(chunks.join(''),s)
  assert.throws(()=>pieces('https://example.org/'+'x'.repeat(13000)),/oversize/)
  assert.deepEqual(pieces('abc😀def',4),['abc','😀de','f'])
  const long=[s,'','  '+letter.text+'  ',...Array.from({length:105},(_,i)=>'line '+i)]
  const result=await translateParts(long,async batch=>{
    assert(batch.length<=80&&batch.join('').length<=12000)
    return {source:'ja',texts:batch}
  })
  assert.deepEqual(result.texts,long)
  await assert.rejects(translateParts(['a','b'],async()=>({texts:['a'],source:'en'})),/invalid/)
})
test('An incoming language check jumps the queue. Shared reader/list jobs run once. A row leaving the screen before dispatch consumes no call.',async()=>{
  const queue=createTranslationQueue(),calls:string[]=[]
  const controller=new AbortController(),other=new AbortController()
  const run=(name:string)=>async()=>{calls.push(name)}
  const list=queue('shared','list',controller.signal,run('shared'))
  const reader=queue('shared','reader',other.signal,run('duplicate'))
  const discarded=queue('gone','task',controller.signal,run('discarded'))
  const draft=queue(undefined,'replySource',other.signal,run('reply'))
  const row=queue('list','list',other.signal,run('list'))
  controller.abort()
  await Promise.all([list,reader,draft,row,assert.rejects(discarded,/cancelled/)])
  assert.deepEqual(calls,['reply','shared','list'])
})
