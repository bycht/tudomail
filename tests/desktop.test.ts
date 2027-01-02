import test from 'node:test'
import assert from 'node:assert/strict'
import {assetPath,externalUrl,mailto,policy,restoreWindow} from '../desktop/policy.ts'
import {demoInbox,migrateResults} from '../src/seed.ts'
import {localizedInbox} from '../src/samples.ts'

test('The desktop origin serves only packaged, explicitly named assets',()=>{
  assert.equal(assetPath('breeze://app/'),'index.html')
  assert.equal(assetPath('breeze://app/assets/avatar-123.webp'),'assets/avatar-123.webp')
  assert.equal(assetPath('breeze://app/manifest.webmanifest'),'manifest.webmanifest')
  assert.equal(assetPath('breeze://app/assets/HarmonyOS_Sans_SC_Medium-C0JYcCxp.ttf'),'assets/HarmonyOS_Sans_SC_Medium-C0JYcCxp.ttf')
  for(const s of ['https://app/','file:///tmp/mail','breeze://elsewhere/','breeze://app/main.cjs',
    'breeze://app/preload.cjs','breeze://app/assets/%2fprivate.js','breeze://app/package.json','breeze://app/index.html?q=x']){
    assert.equal(assetPath(s),undefined,s)
  }
  assert.match(policy,/script-src 'self'/)
  assert.match(policy,/default-src 'none'/)
  assert.match(policy,/frame-ancestors 'none'/)
})
test('Native handoff permits only one valid recipient or a checked HTTPS link',()=>{
  assert.equal(externalUrl('https://example.com/help'),'https://example.com/help')
  for(const url of ['http://example.com/','file:///C:/mock.txt','mailto:x@example.com','https://a@b.example','data:text/html,text',42]){
    assert.equal(externalUrl(url),undefined)
  }
  const mail={to:'team@studio.example',subject:'Proposal',text:'Hello + thanks'}
  assert.equal(mailto(mail),'mailto:team@studio.example?subject=Proposal&body=Hello%20%2B%20thanks')
  assert.equal(mailto({...mail,to:'team@studio.example?cc=test@studio.example'}),undefined)
  assert.equal(mailto({...mail,text:'x'.repeat(8001)}),undefined)
  assert.equal(mailto(null),undefined)
  assert.equal(mailto({...mail,text:''}),undefined)
})
test('A restored desktop window remains reachable after a monitor is disconnected',()=>{
  const display=[{x:0,y:0,width:1440,height:900}]
  const last={x:50,y:25,width:1280,height:840,maximized:true}
  assert.deepEqual(restoreWindow(last,display),last)
  assert.equal(restoreWindow({...last,x:1910},display),undefined)
  assert.equal(restoreWindow({...last,y:-50},display),undefined)
  assert.deepEqual(restoreWindow({...last,x:400,width:1450},display),{...last,x:0,width:1440})
  assert.equal(restoreWindow({x:'bad'},display),undefined)
})
test('Results saved by the first versions read the same in every language, and nothing else is touched',()=>{
  const mail={id:'1',from:'Lin',address:'lin@studio.example',subject:'产品评审',text:'已处理',time:1,folder:'inbox' as const,kind:'read' as const,star:true}
  const box={letters:[{...mail,result:'已处理' as never},{...mail,id:'2',result:'Kept' as const},{...mail,id:'3'}],drafts:[]}
  const {letters}=migrateResults(box)
  assert.deepEqual(letters.map(l=>l.result),['Done','Kept',undefined])
  assert.deepEqual({...letters[0],result:undefined},{...mail,result:undefined})
  assert.equal(letters[2],box.letters[2])
})
test('The sample is the same every time and only its own copy is translated',()=>{
  const one=demoInbox(),two=demoInbox()
  assert.deepEqual(one,two)
  assert.ok(one.letters.every((l,i)=>l===two.letters[i]))
  assert.equal(new Set(one.letters.map(l=>l.id)).size,one.letters.length)
  for(const l of one.letters)assert.match(l.address,/\.example$/,'made-up addresses never belong to anyone')
  const [first]=one.letters,mine={...first,subject:'My own words',star:true}
  const shown=localizedInbox({...one,letters:[mine]},true,'zh-CN').letters[0]
  assert.equal(shown.subject,'My own words')
  assert.equal(shown.star,true)
  assert.notEqual(shown.text,first.text)
  assert.equal(shown.time,first.time)
  const real={...mine,id:'real'}
  assert.equal(localizedInbox({letters:[real],drafts:[]},false,'zh-CN').letters[0],real)
})
