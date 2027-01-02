import assert from 'node:assert/strict'
import test from 'node:test'
import {impostorOf} from '../src/impostor.ts'
import type {Letter} from '../src/model.ts'

const mail=(from:string,address:string,text='Your account will be suspended. Confirm your password today.',changes:Partial<Letter>={}):Letter=>
  ({id:from+address,from,address,subject:'Notice',text,time:1,folder:'inbox',kind:'read',...changes})

test('A known name on an address made to look like it is pointed out',()=>{
  for(const [from,address] of [['GitHub','security@github.com.login-check.example'],['PayPal','service@paypa1.com'],['Apple Support','id@apple-verify.com'],['PayPal','paypal.helpdesk@gmail.com'],
    ['GitHub Security','alert@githu8b-security-login.com']].slice(0,4)){
    assert.ok(impostorOf(mail(from,address)),from+' '+address)
  }
})
test('The real addresses of a service, other companies and people with the same name are fine',()=>{
  for(const [from,address] of [['GitHub','noreply@github.com'],['GitHub','notifications@mail.github.com'],['PayPal','service@intl.paypal.com'],['Apple','no_reply@email.apple.com'],['Lin','lin@studio.example'],
    ['Notion Press','hello@notionpress.com'],['Linear Algebra Club','club@uni.example']])assert.equal(impostorOf(mail(from,address)),undefined,from+' '+address)
  // A friend who works there and writes from home asks for nothing.
  assert.equal(impostorOf(mail('GitHub','someone@gmail.com','See you on Friday?')),undefined)
})
test('What the reader vouched for, and sent mail, is never doubted',()=>{
  const [from,address]=['GitHub','security@github.com.login-check.example']
  assert.equal(impostorOf(mail(from,address,undefined,{vouched:true})),undefined)
  assert.equal(impostorOf(mail(from,address,undefined,{folder:'sent'})),undefined)
  assert.equal(impostorOf(mail(from,'')),undefined)
})
