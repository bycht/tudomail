import assert from 'node:assert/strict'
import test from 'node:test'
import {betterCharset,garbled,readable} from '../src/charset.ts'
import {parseRaw} from '../src/parse.ts'

// The same kinds of message as they arrive: bytes in one charset, the header naming another or none.
const gbk='uPfOu7rDo6wNCg0K1tzO5c/CzufI/bXj1Nq2/sKlu+HS6crSv6q74aOsx+u0+MnPyc+0zrXEsai827Wlo6zQu9C7oaMNCg0KwdbKpri1'
const big5='sXqmbqFBDQoNCrF6rXGquq7RpHe4Z7FIpVihQbl3rXCr4aTRqOyhQb3Qr2S3TqaspfOhQw0KDQrBwsHCsXqquqTkq/k='
const sjis='gqiQophigsmCyILBgsSCqILogtyCt4FCDQoNCoyplnuCqpPNgquC3IK1gr2CzILFgUGL4Jdqk/qC3ILFgsmCsoptlEaC8IKoiuiCooKigr2CtYLcgreBQg0KDQqX6ZbY'
const utf8='5ZCE5L2N5aW977yMDQoNCuWRqOS6lOS4i+WNiOS4ieeCueWcqOS6jOalvOS8muiuruWupOW8gOS8mu+8jOivt+W4puS4iuS4iuasoeeahOaKpeS7t+WNle+8jOiwouiwouOAgg=='
const subject='1tzO5bXEu+G4xLW9yP214w=='
const bytes=(text:string)=>Uint8Array.from(text,c=>c.charCodeAt(0)).buffer
function message(body:string,charset?:string,head='Subject: Meeting'){
  const raw=['From: Lin <lin@studio.example>',head,'Date: Fri, 08 Jan 2027 10:00:00 +0800',...(charset===''?[]:['Content-Type: text/plain'+(charset?'; charset='+charset:'')]),'Content-Transfer-Encoding: 8bit','',atob(body)].join('\r\n')
  return bytes(raw)
}

test('Mail that names the wrong charset, or none, is put right by itself',async()=>{
  for(const [body,names,expected] of [
    [gbk,['iso-8859-1','utf-8','us-ascii',undefined,''],/周五下午三点在二楼会议室开会/],
    [big5,['iso-8859-1','utf-8'],/您訂的書已經寄出/],
    [sjis,['iso-8859-1','utf-8'],/金曜日までにご確認をお願いいたします/],
    [utf8,['gb18030','iso-8859-1','windows-1252'],/周五下午三点在二楼会议室开会/],
  ] as const)for(const name of names){
    const l=await parseRaw(message(body,name))
    assert.match(l.text,expected,name)
    assert.equal(l.trouble,undefined,name)
  }
})
test('Subjects written as plain bytes come along',async()=>{
  const l=await parseRaw(message(gbk,'iso-8859-1','Subject: '+atob(subject)))
  assert.equal(l.subject,'周五的会改到三点')
  const encoded=await parseRaw(message(gbk,'us-ascii','Subject: =?unknown-8bit?B?'+subject+'?='))
  assert.equal(encoded.subject,'周五的会改到三点')
})
test('The reader can name a charset when nothing proves which one it is',async()=>{
  const noise=btoa(String.fromCharCode(...Array.from({length:160},(_,i)=>0xa1+i*37%90)))
  const lost=await parseRaw(message(noise,'utf-8'))
  assert.equal(lost.trouble,'garbled')
  const read=await parseRaw(message(gbk,'x-made-up'),undefined,undefined,false,false,{charset:'gb18030'})
  assert.match(read.text,/请带上上次的报价单/)
  assert.equal(read.address,'lin@studio.example')
})
test('Ordinary mail is left alone, with accents, emoji and every script',()=>{
  for(const text of ['Café crème, déjà vu – naïve façade in Zürich','Привет, встреча в пятницу в три часа','안녕하세요, 금요일 오후 세 시에 회의가 있습니다','مرحبا، الاجتماع يوم الجمعة','周五下午三点开会，请带上报价单 🎉🎉🎉🎉','いつもお世話になっております。金曜日に伺います','Ünïcödé','“Quotes” — and dashes… ©®™']){
    assert.equal(garbled(text),false,text)
  }
  assert.equal(garbled('锛屾垜浠懆浜斾笅鍗堝紑浼氾紝璇峰甫涓婃姤浠峰崟'),true)
  assert.ok(readable('请带上上次的报价单，谢谢。')>.3)
  assert.equal(betterCharset(()=>undefined),undefined)
})
test('Encrypted mail says so and keeps its parts to be saved',async()=>{
  const sealed=await parseRaw(['From: a@b.example','Subject: Plans','MIME-Version: 1.0','Content-Type: multipart/encrypted; protocol="application/pgp-encrypted"; boundary=x','','--x','Content-Type: application/pgp-encrypted','','Version: 1','--x','Content-Type: application/octet-stream; name=encrypted.asc','','-----BEGIN PGP MESSAGE-----','abc','-----END PGP MESSAGE-----','--x--',''].join('\r\n'))
  assert.equal(sealed.trouble,'locked')
  const inline=await parseRaw(['From: a@b.example','Subject: Plans','','-----BEGIN PGP MESSAGE-----','abc','-----END PGP MESSAGE-----'].join('\r\n'))
  assert.equal(inline.trouble,'locked')
  const signed=await parseRaw(['From: a@b.example','Subject: Plans','Content-Type: application/pkcs7-mime; smime-type=signed-data; name=smime.p7m','Content-Transfer-Encoding: base64','','YWJj'].join('\r\n'))
  assert.equal(signed.trouble,undefined)
})
test('A file without a name is called after its type',async()=>{
  const part=(type:string,body='YWJj')=>['--x','Content-Type: '+type,'Content-Disposition: attachment','Content-Transfer-Encoding: base64','',body]
  const l=await parseRaw(['From: a@b.example','Subject: Files','MIME-Version: 1.0','Content-Type: multipart/mixed; boundary=x','','--x','Content-Type: text/plain','','See below.',
    ...part('text/calendar; method=REQUEST'),...part('application/pdf'),...part('application/x-made-up'),...part('image/png; name="map.png"'),'--x--',''].join('\r\n'))
  assert.deepEqual(l.files,['invite.ics','document.pdf','Unnamed attachment','map.png'])
})
