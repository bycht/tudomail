import test from 'node:test'
import assert from 'node:assert/strict'
import {languages,known,setLanguage,tr,translate,validLanguage,type Message} from '../src/i18n.ts'
import {messages} from '../src/locale/messages.ts'
import {analyze} from '../src/parse.ts'
import {checkCard,excerpt} from '../src/prepared.ts'
import {demoInbox} from '../src/seed.ts'
import {localizedInbox} from '../src/samples.ts'
import {makeDraft,matchMail,minute} from '../src/model.ts'
import {tasksOn} from '../src/board.ts'
import {dateOf,dayAndWeek,dayHead,dueWords,moment,rowTime} from '../src/when.ts'
import {generate} from '../desktop/ai/generate.ts'

const now=+new Date(2026,11,23,19,45)
test.afterEach(()=>setLanguage('en'))

test('Every translation retains the source placeholders, including reordered slots',()=>{
  const slots=(s:string)=>s.match(/\{\d+\}/g)?.sort()||[]
  for(const [key,pair] of Object.entries(messages)){
    assert.equal(pair.length,2)
    for(const value of pair){
      assert.ok(value.trim(),key)
      assert.deepEqual([...new Set(slots(value))],[...new Set(slots(key))],key)
    }
    for(const {id} of languages)assert.doesNotMatch(translate(id,key as Message,'Alex','Mia','3','4'),/\{\d\}|undefined/,key)
  }
})

test('Older workspaces default to English. Substitution never reinterprets names.',()=>{
  for(const bad of [null,undefined,'abc','zh','ja-JP',{},12])assert.equal(validLanguage(bad),'en')
  setLanguage('zh-CN')
  assert.equal(tr('{0} replied','Alex {1}'),'Alex {1} 回信了')
  assert.equal(known('Alex {1}'),'Alex {1}')
  assert.equal(tr('Undo'),'撤回')
  setLanguage('ja')
  assert.equal(known('Each message must be 8 MB or smaller.'),'メールは 1 件につき 8 MB 以下にしてください。')
  assert.equal(tr('Undo'),'取り消す')
})

test('Days, deadlines and times are said the way each language says them, from one second to the next',()=>{
  // A Wednesday evening.
  const at=(day:number,hour=0,minutes=0)=>+new Date(2026,11,day,hour,minutes)
  const say=()=>[dueWords('2026-12-24','by',now),dueWords('2026-12-25T16:00','by',now),dueWords('2026-12-24T00:00','by',now),dueWords('2026-12-29','at',now),dueWords('2026-12-22T09:30','at',now),
    dueWords('2026-12-25','by',now,'17:00 by the door'),rowTime(at(23,9,5),now),rowTime(at(22,23),now),rowTime(at(2),now),moment(at(24,8),now),dayAndWeek(at(25)),dayHead(at(20),now),dateOf(+new Date(2025,5,1),now)]
  assert.deepEqual(say(),['by tomorrow','before Fri 4:00 PM','before 11:59 PM today','next Tue','Yesterday 9:30 AM','Fri, 17:00 by the door','9:05 AM','Yesterday','Dec 2','Tomorrow 8:00 AM','Dec 25, Fri','Sun','Jun 1, 2025'])
  setLanguage('zh-CN')
  assert.deepEqual(say(),['明天前','周五 16:00 前','今天 24:00 前','下周二','昨天 9:30','周五17:00 by the door','09:05','昨天','12月2日','明天 8:00','12月25日 周五','周日','2025年6月1日'])
  setLanguage('ja')
  assert.deepEqual(say(),['明日まで','金曜 16:00 まで','今日 24:00 まで','来週火曜','昨日 9:30','金曜17:00 by the door','09:05','昨日','12月2日','明日 8:00','12月25日 金曜','日曜','2025年6月1日'])
  setLanguage('en')
  // Just past midnight the same deadline is over.
  assert.equal(dueWords('2026-12-24T00:00','by',+new Date(2026,11,24,0,1)),'Yesterday 11:59 PM')
})

test('The sample reads the same in every language, and what the reader wrote stays as it is',()=>{
  const demo=demoInbox(),when=+new Date(2027,0,4,14,20)
  const code=demo.letters.find(l=>l.kind==='otp')!,own={...code,code:'000814',text:'Your code is 000814'}
  demo.letters=demo.letters.map(l=>l===code?own:l)
  demo.drafts.push({...makeDraft(demo.letters.find(l=>l.id==='mia')),id:'1',text:'明日変更する。',time:when})
  demo.letters.push({...demo.letters.at(-1)!,id:'my-reply',text:'今天 / Tomorrow',subject:'A user reply'})
  const before=structuredClone(demo),ids=tasksOn(demo.letters,when).map(t=>t.id)
  assert.ok(ids.length>12)
  for(const {id} of languages){
    setLanguage(id)
    const view=localizedInbox(demo,true,id)
    assert.equal(view.drafts.find(d=>d.id==='1')?.text,'明日変更する。')
    assert.equal(view.letters.at(-1)?.text,'今天 / Tomorrow')
    assert.match(view.letters.find(l=>l.id===code.id)!.text,/000814/)
    assert.deepEqual(view.letters.map(l=>[l.id,l.finished,l.result,l.star,l.read,l.later]),demo.letters.map(l=>[l.id,l.finished,l.result,l.star,l.read,l.later]))
    assert.deepEqual(tasksOn(view.letters,when).map(t=>t.id),ids)
    const mia=view.letters.find(l=>l.id==='mia')!
    assert.match(mia.plan!.title,id==='ja'?/[ぁ-んァ-ン]/:id==='zh-CN'?/[一-龥]/:/^[\x20-\x7e]+$/)
    assert.ok(matchMail(mia,mia.plan!.title))
    assert.deepEqual(demo,before)
    assert.equal(localizedInbox(demo,false,id).letters[0].text,demo.letters[0].text)
  }
})

test('Japanese codes stay local and choices retain the quoted Japanese text',()=>{
  const m=analyze({from:'Example',text:'認証コードは０８６４２９です。10分間有効です。'},now)
  assert.equal(m.kind,'otp')
  assert.equal(m.code,'086429')
  assert.equal(m.expires,now+10*minute)
  assert.equal(excerpt(m),undefined)
  assert.equal(excerpt({subject:'ワンタイムパスワード',text:'確認してください'}),undefined)
  assert.equal(analyze({text:'ニュースレターです。配信停止はこちら。'}).kind,'newsletter')
  assert.equal(analyze({text:'ご確認をお願いします。返信不要です。'}).kind,'read')
  const source={subject:'会議',text:'火曜日と水曜日のどちらがよいですか？ご返信ください。'}
  assert.equal(analyze(source).kind,'reply')
  const card=checkCard({action:'reply',title:'会議の日を選ぶ',choices:['火曜日','水曜日'],draft:'{choice}でお願いします。'},source)
  assert('card' in card)
  assert.equal(card.card?.blocks[0].items[1].reply,'水曜日でお願いします。')
})

test('New card headings follow display preferences and replies use the source language',async()=>{
  for(const {id} of languages){
    const subject='Lunch',text='Pick red or blue and reply.'
    const result=await generate(async(_url,init)=>{
      const {instructions,input:[mail],model}=JSON.parse(String(init.body))
      assert.equal(model,'gpt-6.3-astra')
      const expected={en:'English','zh-CN':'Simplified Chinese',ja:'Japanese'}[id]
      assert.ok(instructions.includes('Write the title in '+expected+'.'))
      assert.match(instructions,/draft replies in the language of the original email/)
      assert.ok(mail.content.includes(text))
      const reply=JSON.stringify({action:'reply',title:'Choose',choices:['red','blue'],draft:'I prefer {choice}.'})
      const event={type:'response.completed',response:{status:'completed',model,output:[
        {type:'message',content:[{type:'output_text',text:reply}]}]}}
      return new Response('data: '+JSON.stringify(event)+'\n\n')
    },new AbortController().signal,'synthetic',{subject,text,lang:id})
    assert('card' in result)
    assert.equal(result.card?.blocks[0].items[0].reply,'I prefer red.')
  }
})
