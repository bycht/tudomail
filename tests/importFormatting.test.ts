import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFile} from '../src/parse.ts'
import {addLocalMail,importKinds,type Letter} from '../src/model.ts'
import {importDirection} from '../src/contacts.ts'

async function message(){
  const raw=['From: Pat <pat@example.org>','To: Lee <lee@example.org>','Subject: Report',
    'Message-ID: <report@example.org>','MIME-Version: 1.0','Content-Type: text/html; charset=utf-8',
    '','<p>Review the <strong>report</strong> today.</p>'].join('\r\n')
  return parseFile(new File([raw],'report.eml'))
}

test('Reimport restores formatting in place once, keeping old mail state and new mail order',async()=>{
  const source=await message()
  assert.ok(source.bodyHtml)
  const saved:Letter={...source,folder:'archive',read:true,star:true,arrived:7,finished:9,result:'Done',summary:'Reviewed'}
  delete saved.bodyHtml
  const other={...source,id:'other'}
  const fresh={...source,id:'new'}
  const inbox={letters:[other,saved],drafts:[]}
  const incoming=[source,fresh,source,fresh]
  assert.deepEqual(importKinds(inbox.letters,incoming),['format','new','duplicate','duplicate'])
  const {added,updated,restored}=addLocalMail(inbox,incoming)
  assert.equal(restored,1)
  assert.deepEqual(added,[fresh])
  assert.deepEqual(updated.letters,[fresh,other,{...saved,bodyHtml:source.bodyHtml}])
  assert.equal(saved.bodyHtml,undefined)
  assert.deepEqual(importKinds(updated.letters,incoming),incoming.map(()=>'duplicate'))
  assert.equal(addLocalMail(updated,incoming).restored,0)
})

test('Reimport leaves a previously identified Sent copy in Sent without asking for the address again',async()=>{
  const source=await message()
  const sent=importDirection(source,'pat@example.org')
  assert.equal(sent.folder,'sent')
  assert.ok(sent.bodyHtml)
  const saved={...sent,bodyHtml:undefined}
  const {updated,added}=addLocalMail({letters:[saved],drafts:[]},[source])
  assert.deepEqual(updated.letters,[sent])
  assert.deepEqual(added,[])
})

test('No replacement for mismatched, remote, already checked or plain copies',async()=>{
  const source=await message()
  const old={...source,bodyHtml:undefined}
  const remote={uid:1,validity:'1'}
  const invalid=[{address:'other@example.org'},{subject:'Other'},{text:'Other'},{remote},{bodyHtml:null},{bodyHtml:undefined}]
    .map(change=>({...source,...change}))
  const {updated,added,restored}=addLocalMail({letters:[old],drafts:[]},invalid)
  assert.deepEqual(added,[])
  assert.equal(restored,0)
  assert.equal(updated.letters[0],old)
  assert.deepEqual(importKinds([old],[...invalid,source]),[...invalid.map(()=>'duplicate'),'format'])
  for(const saved of [{...old,remote},{...old,bodyHtml:null},{...old,bodyHtml:{tree:'["original"]'}}]){
    const result=addLocalMail({letters:[saved],drafts:[]},[source])
    assert.equal(result.restored,0)
    assert.equal(result.updated.letters[0],saved)
  }
})
