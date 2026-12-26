import test from 'node:test'
import assert from 'node:assert/strict'
import {assetPath,externalUrl,mailto,policy,restoreWindow} from '../desktop/policy.ts'
import {isNight,greeting,count,complete} from '../src/model.ts'
import {demoAddress,demoInbox,demoName,refreshDemoProfile,migrateResults} from '../src/seed.ts'

test('The greeting follows local time at 6 PM, midnight and 5 AM',()=>{
  const at=(hour:number,min=0)=>new Date(2026,11,23,hour,min).getTime()
  assert.equal(isNight(at(17,59)),false)
  assert.equal(isNight(at(18)),true)
  assert.equal(greeting(at(18)),'Good evening')
  assert.equal(isNight(at(23,59)),true)
  assert.equal(isNight(at(0)),true)
  assert.equal(isNight(at(4,59)),true)
  assert.equal(isNight(at(5)),false)
  assert.equal(greeting(at(5)),'Good morning')
  assert.equal(greeting(at(13)),'Good afternoon')
  assert.equal(count(1,'message'),'1 message')
  assert.equal(count(0,'action'),'0 actions')
})
test('The desktop origin serves only packaged, explicitly named assets',()=>{
  assert.equal(assetPath('breeze://app/'),'index.html')
  assert.equal(assetPath('breeze://app/assets/avatar-123.webp'),'assets/avatar-123.webp')
  assert.equal(assetPath('breeze://app/manifest.webmanifest'),'manifest.webmanifest')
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
test('An upgrade translates built-in examples while preserving dates, stars, folders and personal mail',()=>{
  const demo=demoInbox(new Date(2026,10,4,9).getTime())
  const original=demo.letters.find(m=>m.id==='jia')!
  const old={...original,...complete('Done'),subject:'产品评审',text:'朋友，你好！\n\n评审已安排。',star:true}
  const migrated=refreshDemoProfile('朋友',{letters:[old],drafts:[]})
  assert.equal(migrated.name,demoName)
  assert.equal(migrated.demo.letters[0].text,original.text)
  assert.equal(migrated.demo.letters[0].result,'Done')
  assert.equal(migrated.demo.letters[0].star,true)
  assert.equal(migrated.demo.letters[0].time,original.time)
  assert.equal(migrated.demo.letters[0].folder,original.folder)
  const personal={...old,id:'local-sample'}
  assert.deepEqual(migrateResults({letters:[personal],drafts:[]}).letters,[personal])
  assert.equal(refreshDemoProfile('Max',{letters:[old],drafts:[]}).name,'Max')
})
test('The saved seat invitation gets a portrait without resetting seat choices, edited tools or drafts',()=>{
  const invite={id:'view-seats',from:'Theater',address:'seats@example.org',time:42,subject:'Seats',text:'Choose two',
    folder:'archive' as const,kind:'action' as const,star:true,live:{source:'my edit',state:'{"pair":"B3"}'},
    plan:{title:'Seats',action:'reply' as const,detail:'',blocks:[],draft:''}}
  const draft={id:'draft',parent:invite.id,to:invite.address,time:43,subject:'Seats',text:'Our choice'}
  const other={...invite,id:'another'}
  const {demo}=refreshDemoProfile(demoName,{letters:[invite,other],drafts:[draft]})
  const [saved]=demo.letters
  assert.equal(saved.from,'王宁')
  assert.equal(saved.stamp,'ning')
  assert.equal(saved.plan?.title,saved.action)
  assert.equal(saved.address,draft.to)
  assert.deepEqual(saved.live,invite.live)
  assert.equal(saved.folder,'archive')
  assert.equal(saved.star,true)
  assert.deepEqual(demo.drafts,[draft])
  assert.deepEqual(demo.letters[1],other)
  assert.deepEqual(refreshDemoProfile(demoName,demo).demo,demo)
  assert.deepEqual(refreshDemoProfile(demoName,{letters:[],drafts:[]}).demo.letters,[])
})
test('The new sender address applies to saved demo replies only',()=>{
  const sent=demoInbox().letters.find(l=>l.id==='out1')!
  const old={...sent,address:'demo@breeze.example',id:'my-reply',text:'My reply'}
  const inbox={letters:[old],drafts:[]}
  const {demo}=refreshDemoProfile(demoName,inbox)
  assert.equal(sent.address,demoAddress)
  assert.deepEqual(demo.letters,[{...old,address:demoAddress}])
  assert.deepEqual(migrateResults(inbox).letters,[old])
})
