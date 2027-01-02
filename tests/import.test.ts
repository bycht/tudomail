import test from 'node:test'
import assert from 'node:assert/strict'
import {analyze, fromHtml, getCode, parseFile, parseRaw} from '../src/parse.ts'
import { minute, sourceKey } from '../src/model.ts'
const now=Date.parse('2026-12-24T00:00:00+08:00')
const get=(text:string)=>analyze({text},now)
test('Numeric tokens preserve leading zeroes and ignore URL IDs or phone-length strings',()=>{
  assert.equal(getCode('本次验证码为 000158，5 分钟内有效'),'000158')
  assert.equal(getCode('036-429 is your verification code'),'036429')
  assert.equal(getCode('Your one-time code is 305 771'),'305771')
  assert.equal(getCode('您的动态码：5401。'),'5401')
  assert.equal(getCode('验证码见 https://example.com/k?id=123456'),undefined)
  assert.equal(getCode('验证码如有问题请联系 13812345678'),undefined)
  assert.equal(getCode('14:00 返回，订单号 123456。'), undefined)
  assert.equal(get('登录验证码是 037889，5 分钟内有效').expires,now+5*minute)
})
test('Traditional Chinese payment codes win over questions, footer links, amounts and card suffixes',async()=>{
  const subject='一次性付款驗證碼'
  const text='您的卡片尾號為 0473，交易金額 TWD 1688。付款驗證碼為 ０１２ ４０６，請於 5 分鐘內使用。如有疑問？'
  const m=analyze({subject,text,unsub:'https://example.org/out'},now)
  assert.equal(m.kind,'otp')
  assert.equal(m.code,'012406')
  assert.equal(m.expires,now+5*minute)
  assert.equal(m.plan,undefined)
  const html='<p>尾號為 0473 的卡片</p><p>您的驗證碼為 <b>012406</b></p><p>10 分鐘內有效</p>'
  const mime=await parseRaw(['Subject: =?UTF-8?B?'+Buffer.from(subject).toString('base64')+'?=',
    'Content-Type: text/html; charset=utf-8','Content-Transfer-Encoding: base64','',Buffer.from(html).toString('base64')].join('\r\n'),now)
  assert.equal(mime.kind,'otp')
  assert.equal(mime.code,'012406')
  assert.equal(mime.expires,now+10*minute)
})
test('Codes in several languages keep leading zeroes and avoid unrelated numeric references',()=>{
  for(const text of ['０３２９８４ 是您的驗證碼','登入驗證代碼是 032984','您的動態密碼：032984','認證碼 032984','安 全 碼 032984',
    '一次性密碼為 032984','校驗碼 032984','動態碼 032984','ログインコードは032984です。','驗\u200b證碼 032984',
    '032984 is your sign-in code','Login PIN: 032984','Verification code 032984. Enter code 032984.'])
    assert.equal(getCode(text),'032984',text)
  for(const text of ['一次性付款驗證碼\n您尾號為 0753 的卡片','驗證碼已寄出，訂單編號 041229。','Your OTP was sent to the phone ending in 4533',
    '驗證碼 011222，驗證碼 067777。','驗證碼 1234567890123456','驗證碼已失效，交易金額 $1258.00。'])
    assert.equal(getCode(text),undefined,text)
})
test('Service and sign-in codes are local without confusing a product name with a credential',()=>{
  for(const text of ['Your ChatGPT code is 032984','032984 is your OpenAI code','Enter code 032984 to sign in.',
    'Use the code 032984 to verify your email.','一次性代碼 032984','驗 證 碼 0 3 2 9 8 4','驗證碼 ０３２ ９８４']){
    const letter=get(text)
    assert.equal(letter.code,'032984',text)
    assert.equal(letter.kind,'otp')
  }
  for(const text of ['Please review Claude Code 2.1 changes.','Your promo code is 032984','Update to Claude Code is ready.',
    'Your order code is 032984','验证码 032984 或 032985','OTP 032984 / 032985','Your code is 032984 or 032985.',
    '驗證碼 032984 已過期','OTP 032984 has expired.','验证码 0 3 2 9 8 4 5','OTP: 032984 or 123456']){
    assert.equal(getCode(text),undefined,text)
  }
})
test('Questions, offers, newsletters and FYI mail are separated in Chinese and English',()=>{
  assert.equal(get('明天下午的产品评审能参加吗？').kind,'reply')
  assert.equal(get('Please confirm your attendance.').kind,'reply')
  assert.equal(get('申请 20 美元的 API 试用额度。').kind,'offer')
  assert.equal(get('Apply for early access.').kind,'offer')
  assert.equal(get('邮件订阅 · 你的设计周报来了，有什么新灵感？').kind,'newsletter')
  assert.equal(get('You can unsubscribe from the digest.').kind,'newsletter')
  assert.equal(get('今日服务器已更新，无需操作。').kind,'read')
})
test('No script, iframe, tracking pixel or hidden head text appears in HTML-to-text',()=>{
  const html=fromHtml('<head><style>hidden</style></head><p>Hello &amp; 你好</p><img src="//tracker.example"><script>alert(1)</script><iframe>no</iframe><a href="javascript:foo()">资料</a><p><a href="https://service.example/unsubscribe">取消订阅</a></p>')
  assert.match(html.text,/Hello & 你好/)
  assert.doesNotMatch(html.text,/hidden|script|tracker|alert|iframe|\bno\b/)
  assert.equal(html.unsub,'https://service.example/unsubscribe')
})
test('A real HTML-only MIME part is converted and a separate reply-to is preserved',async()=>{
  const raw=[
    'Subject: =?UTF-8?B?'+Buffer.from('请确认评审时间').toString('base64')+'?=',
    'From: Team <team@product.example>', 'Reply-To: team-reply@product.example',
    'Date: Tue, 22 Dec 2026 14:00:00 +0800','Message-ID: <demo-1@product.example>',
    'MIME-Version: 1.0','Content-Type: text/html; charset=UTF-8','Content-transfer-encoding: base64','',
    Buffer.from('<p>请确认能否参加明天的评审？</p><img src="https://tracker.example/img">').toString('base64')
  ].join('\r\n')
  const letter=await parseRaw(raw)
  assert.equal(letter.from,'Team')
  assert.equal(letter.address,'team@product.example')
  assert.equal(letter.replyTo,'team-reply@product.example')
  assert.equal(letter.subject,'请确认评审时间')
  assert.equal(letter.text,'请确认能否参加明天的评审？')
  assert.equal(letter.kind,'reply')
  assert.equal(letter.id,(await parseRaw(raw)).id)
  assert.equal(letter.time,Date.parse('2026-12-22T06:00:00Z'))
})
test('Packages for different list IDs sharing one sender stay separate',async()=>{
  const source=async(id:string,n:number)=>parseRaw([
    'From: Team <news@product.example>','Subject: Letter number '+n,'List-ID: '+id+' <'+id+'.example>',
    'List-Unsubscribe: <mailto:optout@product.example>, <https://product.example/u/'+id+'>',
    'Content-Type: text/plain; charset=utf-8','','本月上线了十大更新。'].join('\r\n'))
  const a=await source('design',1), b=await source('design',2),c=await source('engineering',1)
  assert.equal(a.kind,'newsletter')
  assert.equal(a.link,'https://product.example/u/design')
  assert.equal(new Set([a,b,c].map(sourceKey)).size,2)
  assert.notEqual(a.id,c.id)
})
test('Quoted request or earlier login code does not create a new task',()=>{
  assert.equal(get('已收到，谢谢。\nOn Tuesday John wrote:\n您的验证码是 000000。').kind,'read')
  assert.equal(get('已收到，谢谢。\n> 你明天可以参加吗？').kind,'read')
})
test('Import errors are explicit and safely bounded',async()=>{
  await assert.rejects(parseFile(new File(['x'],'fake.html')),/Choose an/)
  await assert.rejects(parseFile(new File([],'empty.eml')),/file is empty/)
  await assert.rejects(parseFile(new File([new Uint8Array(8*1024*1024+1)],'big.eml')),/8 MB/)
  assert.throws(()=>get('   '),/message body/)
  const txt=await parseFile(new File(['验证码是 089120'],'login.txt'))
  assert.equal(txt.code,'089120')
})

test('Action titles retain the requested dollar amount, deadline and meeting context without inventing terms',()=>{
  const l=analyze({subject:'测试额度开放',text:'现在可以申请 100 美元的开发额度。12 月 31 日前提交。入口 https://cloud.example/apply'},now)
  assert.equal(l.kind,'offer')
  assert.equal(l.action,'现在可以申请 100 美元的开发额度。')
  assert.equal(l.extra,'12 月 31 日前提交。')
  assert.equal(l.link,'https://cloud.example/apply')
  const invitation=get('本周五下午三点，在二楼会议室讨论设计。你好，你能来吗？')
  assert.equal(invitation.action,'你能来吗？')
  assert.equal(invitation.extra,'本周五下午三点，在二楼会议室讨论设计。')
  assert.equal(get('明天能一起开会吗？').extra,undefined)
})
test('Receipts and explicit FYI messages do not create misleading pending actions',()=>{
  for(const text of ['你的试用额度申请已提交。','额度申请已获批。','额度申请正在审核中。','请查看项目进度，无需回复。','请勿直接回复此邮件。','Please review this update. No response is needed.']){
    assert.equal(get(text).kind,'read',text)
  }
  assert.equal(analyze({subject:'Re: 申请 50 美元试用额度',text:'你的申请已提交。'}).kind,'read')
})
test('Expiry uses stated validity in seconds, minutes and hours only',()=>{
  assert.equal(get('验证码 001256，60 秒后失效。').expires,now+minute)
  assert.equal(get('Your login code 0214 is valid for 2 hours.').expires,now+120*minute)
  assert.equal(get('验证码 012345，课程时长 45 分钟。').expires,undefined)
  assert.equal(getCode('验证码已发送，工单号 123456。'),undefined)
  assert.equal(getCode('验证码发送时间 2026-12-24'),undefined)
  assert.equal(analyze({text:'地址变更。',time:1e100},now).time,now)
})


test('A date in the subject does not mask the exact meeting time and place in the body',()=>{
  const letter=analyze({subject:'周五产品评审',text:'周五下午 14:00 在海鸥会议室过一遍新方案。你有时间参会吗？'})
  assert.equal(letter.action,'你有时间参会吗？')
  assert.equal(letter.extra,'周五下午 14:00 在海鸥会议室过一遍新方案。')
})

test('English questions keep the exact meeting context and skip the greeting',()=>{
  const m=analyze({subject:'Design review',text:'Hi Alex, could you join our review? We’ll meet on Friday at 2 PM in the Harbor Room. Thanks!'},now)
  assert.equal(m.kind,'reply')
  assert.equal(m.action,'could you join our review?')
  assert.equal(m.extra,'We’ll meet on Friday at 2 PM in the Harbor Room.')
})
test('An English offer preserves decimal amounts, the deadline and its HTTPS link',()=>{
  const m=get('Apply for $50.25 in API credits. Submit by January 16. https://service.example/apply')
  assert.equal(m.kind,'offer')
  assert.equal(m.action,'Apply for $50.25 in API credits.')
  assert.equal(m.extra,'Submit by January 16.')
  assert.equal(m.link,'https://service.example/apply')
})
