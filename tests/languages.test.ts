import test from 'node:test'
import assert from 'node:assert/strict'
import {languages,known,qty,setLanguage,tr,translate,validLanguage,type Message} from '../src/i18n.ts'
import {workspace} from '../src/locale/workspace.ts'
import {mail} from '../src/locale/mail.ts'
import {actions} from '../src/locale/actions.ts'
import {assistant} from '../src/locale/assistant.ts'
import {client} from '../src/locale/client.ts'
import {imports} from '../src/locale/imports.ts'
import {mailTools} from '../src/locale/mailTools.ts'
import {translation} from '../src/locale/translation.ts'
import {readTranslation} from '../src/locale/readTranslation.ts'
import {replyTranslation} from '../src/locale/replyTranslation.ts'
import {analyze} from '../src/parse.ts'
import {checkCard,excerpt} from '../src/prepared.ts'
import {demoInbox} from '../src/seed.ts'
import {localizedInbox} from '../src/samples.ts'
import {greeting,headingDate,matchMail,minute,resultText,tasksFor,timeLabel} from '../src/model.ts'
import {generate} from '../desktop/ai/generate.ts'

const now=+new Date(2026,11,23,19,45)
test.afterEach(()=>setLanguage('en'))

test('Every translation retains the source placeholders, including reordered slots',()=>{
  const seen=new Set<string>()
  const slots=(s:string)=>s.match(/\{\d+\}/g)?.sort()||[]
  for(const group of [workspace,mail,actions,assistant,imports,client,mailTools,translation,readTranslation,replyTranslation]){
    for(const [key,pair] of Object.entries(group)){
      assert(!seen.has(key),key)
      seen.add(key)
      assert.equal(pair.length,2)
      for(const value of pair){
        assert.ok(value.trim(),key)
        assert.deepEqual(slots(value),slots(key),key)
      }
      for(const {id} of languages){
        const result=translate(id,key as Message,'Alex','Mia')
        assert.doesNotMatch(result,/\{\d\}|undefined/,key)
      }
    }
  }
})

test('Older workspaces default to English. Substitution never reinterprets names.',()=>{
  for(const bad of [null,undefined,'abc','zh','ja-JP',{},12])assert.equal(validLanguage(bad),'en')
  assert.equal(qty(1,'message'),'1 message')
  assert.equal(qty(2,'message'),'2 messages')
  setLanguage('zh-CN')
  assert.equal(tr('Reply to {0}','Alex {1}'),'回复 Alex {1}')
  assert.equal(known('Alex {1}'),'Alex {1}')
  assert.equal(qty(1,'message'),'1 封邮件')
  assert.equal(tr('Undo'),'撤销')
  setLanguage('ja')
  assert.equal(tr('{0} of {1} selected',2,5),'5 件中 2 件を選択')
  assert.equal(known('Each message must be 8 MB or smaller.'),'メールは 1 件につき 8 MB 以下にしてください。')
  assert.equal(tr('Undo'),'元に戻す')
})

test('Date, relative time, greeting and year order change immediately',()=>{
  assert.equal(headingDate(now),'Wednesday, Dec 23')
  assert.equal(greeting(now),'Good evening')
  setLanguage('zh-CN')
  assert.equal(headingDate(now),'12月23日 星期三')
  assert.equal(greeting(now),'晚上好')
  assert.equal(timeLabel(now-3*minute,now),'3 分钟前')
  assert.match(timeLabel(+new Date(2025,11,1,9,5),now,true),/^2025年12月1日 .*9:05/)
  setLanguage('ja')
  assert.equal(headingDate(now),'12月23日（水曜日）')
  assert.equal(greeting(now),'こんばんは')
  assert.equal(timeLabel(now-3*minute,now),'3 分前')
  assert.match(timeLabel(+new Date(2026,11,24,8,0),now,true),/^明日 .*8:00/)
  setLanguage('en')
  assert.equal(timeLabel(now-3*minute,now),'3m ago')
})

test('Demo translations preserve original mail, codes, drafted replies and action status',()=>{
  const demo=demoInbox(now)
  const code=demo.letters.find(l=>l.kind==='otp')!
  code.code='000814'
  code.text=code.text.replace('086429',code.code)
  demo.drafts.push({id:'1',parent:'jia',subject:'Hello',text:'明日変更する。',to:'alex@example.com',time:now})
  demo.letters.push({...demo.letters.at(-1)!,id:'my-reply',text:'今天 / Tomorrow',subject:'A user reply'})
  const before=structuredClone(demo)
  for(const {id} of languages){
    setLanguage(id)
    const view=localizedInbox(demo,true,id)
    assert.deepEqual(view.drafts,demo.drafts)
    assert.equal(view.letters.at(-1)?.text,'今天 / Tomorrow')
    assert.match(view.letters.find(l=>l.id===code.id)!.text,/000814/)
    assert.deepEqual(view.letters.map(l=>[l.id,l.finished,l.result,l.star,l.read,l.later]),demo.letters.map(l=>[l.id,l.finished,l.result,l.star,l.read,l.later]))
    assert.equal(tasksFor(view.letters,now,'pending','smart').length,4)
    const done=tasksFor(view.letters,now,'done','smart')
    assert.equal(resultText(done[0],true),tr('No reply needed'))
    assert.ok(matchMail(done[0].item,tr('No reply needed')))
    const mia=view.letters.find(l=>l.id==='jia')!
    assert.match(mia.action!,id==='ja'?/金曜日/:id==='zh-CN'?/周五/:/Friday/)
    assert.match(mia.extra!,id==='en'?/Dec 25/:/12月25日/)
    assert.match(mia.suggestions![0],id==='en'?/Friday/:id==='ja'?/金曜日/:/周五/)
    assert.deepEqual(demo,before)
    assert.deepEqual(localizedInbox(demo,false,id),demo)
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
