import test from 'node:test'
import assert from 'node:assert/strict'
import { generateKeyPairSync } from 'node:crypto'
import { dkimSign } from 'mailauth/lib/dkim/sign.js'
import { verifiedUnsubscribe } from '../desktop/mail/unsubscribe.ts'

const {privateKey,publicKey}=generateKeyPairSync('rsa',{
  modulusLength:2048,
  privateKeyEncoding:{type:'pkcs8',format:'pem'},
  publicKeyEncoding:{type:'spki',format:'der'},
})
const domain='news.example.com'
const url='https://news.example.com/leave?id=742&token=a%2Bb'
const list='List-Unsubscribe: <mailto:leave@news.example.com>,\r\n <'+url+'>'
const post='List-Unsubscribe-Post: List-Unsubscribe=One-Click'
const targetOnly=['List-Unsubscribe']
const postOnly=['List-Unsubscribe-Post']
const both=[...targetOnly,...postOnly]
const lookup=async(name:string)=>name==='test._domainkey.'+domain
  ?[['v=DKIM1; k=rsa; p=',...publicKey.toString('base64').match(/.{1,200}/g)!]]:[]

function message(headers=[list,post]){
  return ['From: Team <team@news.example.com>','Subject: Weekly digest',...headers,'','First issue',''].join('\r\n')
}
async function signed(raw=message(),coverage=[both]){
  const {signatures,errors}=await dkimSign(raw,{
    signatureData:coverage.map(fields=>({
      signingDomain:domain,selector:'test',privateKey,headerList:['From','Subject',...fields],
    })),
  })
  assert.deepEqual(errors,[])
  assert.ok(signatures)
  return signatures+raw
}
function verify(raw:string,expected=url){
  return verifiedUnsubscribe(Buffer.from(raw),expected,new AbortController().signal,lookup)
}

test('One-click accepts a signed folded HTTPS target and binds it to the exact reviewed URL',async()=>{
  const raw=await signed()
  assert.equal(await verify(raw),true)
  assert.equal(await verify(raw,url.replace('742','743')),false)
  assert.equal(await verifiedUnsubscribe(Buffer.from(raw),url,new AbortController().signal,async()=>[]),false)
})

test('A forged authentication result, a changed signed target or a changed body cannot authorize a request',async()=>{
  assert.equal(await verify(message()),false)
  assert.equal(await verify('Authentication-Results: mx.example.com; dkim=pass header.d='+domain+'\r\n'+message()),false)
  const raw=await signed()
  const changed=url.replace('742','743')
  assert.equal(await verify(raw.replace(url,changed),changed),false)
  assert.equal(await verify(raw.replace('First issue','Second issue')),false)
})

test('One passing signature must cover both unsubscribe headers together',async()=>{
  assert.equal(await verify(await signed(message(),[targetOnly,both])),true)
  for(const coverage of [[[]],[targetOnly],[postOnly],[targetOnly,postOnly]]){
    assert.equal(await verify(await signed(message(),coverage)),false,JSON.stringify(coverage))
  }
})

test('Duplicate unsubscribe headers are ambiguous even when both copies are signed',async()=>{
  for(const duplicate of [list,post]){
    assert.equal(await verify(await signed(message([list,post,duplicate]))),false)
  }
})

test('One-click requires an explicit matching POST declaration in the signed headers',async()=>{
  for(const headers of [[list],[post],[list,'List-Unsubscribe-Post: List-Unsubscribe=Other']]){
    assert.equal(await verify(await signed(message(headers))),false)
  }
})

test('Temporary DNS failure is retryable before any submission',async()=>{
  const raw=Buffer.from(await signed())
  const lookupTimeout=async()=>{throw Object.assign(new Error('timeout'),{code:'ETIMEOUT'})}
  await assert.rejects(verifiedUnsubscribe(raw,url,new AbortController().signal,lookupTimeout),/offline/)
})
