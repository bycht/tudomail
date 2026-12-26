import test from 'node:test'
import assert from 'node:assert/strict'
import {PictureJobs,ideaFor} from '../src/profiles/pictureJobs.ts'
import {translate} from '../src/i18n.ts'
import type {AvatarApi,AvatarResult} from '../src/avatarApi.ts'

test('Six local avatar ideas work in every language without exposing the source label',()=>{
  const labels=['github.com','账单','採用','flight','AI','郵便']
  const ideas=labels.map(name=>ideaFor('private-contact@'+name))
  assert.equal(new Set(ideas).size,6)
  assert.match(translate('zh-CN',ideas[0]),/小水獭/)
  for(const locale of ['zh-CN','ja','en'] as const){
    for(const idea of ideas){
      const description=translate(locale,idea)
      assert.doesNotMatch(description,/private-contact|@/)
      if(locale!=='en')assert.notEqual(description,idea)
    }
  }
  assert.ok(ideas.includes(ideaFor('personal-address@example.org')))
})

test('Only a local suggestion reaches the agent, and late results never cross into another profile',async()=>{
  const jobs=new PictureJobs()
  const a='real-user@github.com',b='other'
  const description=ideaFor(a)
  assert(!description.includes(a))
  const one=Promise.withResolvers<AvatarResult>()
  const calls:string[]=[]
  const api:AvatarApi={agents:async()=>['codex'],cancel:async()=>{},generate:async request=>{
    assert.deepEqual(Object.keys(request).sort(),['agent','description','requestId'])
    calls.push(request.description)
    return calls.length===1?one.promise:{ok:true,dataUrl:request.description}
  }}
  const resize=async (s:string)=>s
  const run=(key:string,s:string)=>jobs.run(api,key,s,'codex',()=>{},resize)
  const old=run(a,description)
  await run(a,'duplicate')
  await run(b,'second')
  jobs.cancel(api,a)
  await run(a,'latest')
  one.resolve({ok:true,dataUrl:'stale'})
  await old
  assert.deepEqual(calls,[description,'second','latest'])
  assert.equal(jobs.get(a)?.preview?.src,'latest')
  assert.equal(jobs.get(b)?.preview?.src,'second')
  const saved=jobs.get(b)!.preview!
  jobs.saved({...saved})
  assert.equal(jobs.get(b)?.preview,saved)
  jobs.saved(saved)
  assert.equal(jobs.get(b),undefined)
  assert.equal(jobs.get(a)?.preview?.src,'latest')
  api.generate=async()=>({ok:false,error:'usage-limit'})
  await run(a,'retry')
  assert.equal(jobs.get(a)?.error,'usage-limit')
  assert.equal(jobs.get(a)?.preview?.src,'latest')
  jobs.discard(a)
  assert.equal(jobs.get(a),undefined)
})
