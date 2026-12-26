import assert from 'node:assert/strict'
import test from 'node:test'
import {conversations,memberForLetter,mergeContacts,mergeMany,pictureRows,setContactProfile,splitContact,type ContactBook} from '../src/contacts.ts'
import {complete,moveLetter,type Letter} from '../src/model.ts'
import {chatIndex,groupsForLetter} from '../src/topics.ts'

function mail(time:number,address:string,from:string):Letter{
  return {id:'m'+time,time,address,from,subject:'Daily report',text:'Update',kind:'reply',folder:'inbox'}
}
const ada=mail(1,'ada@home.example','Ada')
const ben=mail(2,'ben@studio.example','Ben')
const support=mail(3,'support@github.com','Support')
const builds=mail(4,'notifications@github.com','Builds')
const names=(l:Letter,letters:Letter[],contacts?:ContactBook)=>
  groupsForLetter(l,{letters,contacts}).map(g=>g.name).sort()

test('Group labels follow merges, renames and splits without rewriting mail',()=>{
  const letters=[ada,ben]
  const [target,source]=conversations(letters)
  assert.deepEqual(names(ada,letters),[])
  const merged=mergeContacts(undefined,target,source)
  for(const l of letters)assert.deepEqual(names(l,letters,merged),[target.name])
  const [group]=conversations(letters,merged)
  const renamed=setContactProfile(merged,group,undefined,{name:'运行提醒'})
  for(const l of letters)assert.deepEqual(names(l,letters,renamed),['运行提醒'])
  const split=splitContact(renamed,conversations(letters,renamed)[0],ada.address)
  for(const l of letters)assert.deepEqual(names(l,letters,split),[])
})

test('Group pictures keep small layouts, then reserve the top right for the exact remaining count',()=>{
  const members=Array.from({length:108},(_,i)=>({id:String(i),address:i+'@home.example',profile:{}}))
  const layout=(n:number,compact=false)=>pictureRows(members.slice(0,n),compact).map(row=>
    row.map(t=>'member' in t?t.member.id:'+'+t.more))
  assert.deepEqual(layout(2),[['0','1']])
  assert.deepEqual(layout(3),[['0'],['1','2']])
  assert.deepEqual(layout(4),[['0','1'],['2','3']])
  for(const n of [5,9,12,108]){
    assert.deepEqual(layout(n),[['0','+'+(n-3)],['1','2']])
    assert.deepEqual(layout(n,true),layout(4))
  }
})

test('Only repeated default marks use initials, including brand aliases and generated marks',()=>{
  const initials=(letters:Letter[])=>{
    const members=letters.map(l=>conversations([l])[0].primary)
    return pictureRows(members).flat().map(t=>'member' in t?t.initial:undefined)
  }
  assert.deepEqual(initials([support,builds,ada]),['S','B',undefined])
  assert.deepEqual(initials([{...support,from:'GitHub'},{...builds,from:'GitHub'}]),['S','N'])
  assert.deepEqual(initials([mail(1,'updates@shop.amazon.co.jp','Updates'),mail(2,'orders@amazon.com','Orders')]),['U','O'])
  assert.deepEqual(initials([mail(1,'news@freshgarden.co.uk','News'),mail(2,'support@mail.freshgarden.co.uk','客服')]),['N','客'])
  assert.deepEqual(initials([ada,ben]),[undefined,undefined])
})

test('Personal pictures override duplicate brand marks, and original members stay unchanged',()=>{
  const [g]=conversations([support,builds,mail(5,'billing@github.com','Billing')])
  const before=structuredClone(g.members)
  const book=setContactProfile(undefined,g,builds.address,{name:'构建'})
  const edited=setContactProfile(book,g,support.address,{avatar:{kind:'icon',id:'Mail',color:'#eef'}})
  const [saved]=conversations(g.letters,edited)
  const tiles=pictureRows(saved.members).flat()
  assert.deepEqual(tiles.map(t=>'member' in t?t.initial:undefined),[undefined,'构','B'])
  assert.equal(saved.members[0].profile.avatar?.kind,'icon')
  assert.deepEqual(g.members,before)
})

test('Different senders and repeated mail share one group picture without losing member edits',()=>{
  const letters=[ada,ben,mail(5,'chen@home.example','htchen57'),{...ada,id:'again',time:6}]
  const [target,...others]=conversations(letters)
  const merged=mergeMany(undefined,target,others)
  const [group]=conversations(letters,merged)
  const avatar={kind:'icon' as const,id:'Mail',color:'#eef'}
  const contacts=setContactProfile(merged,group,ben.address,{avatar})
  for(const letter of letters){
    const [picture]=groupsForLetter(letter,{letters,contacts})
    const members=pictureRows(picture.members).flatMap(row=>row.flatMap(t=>'member' in t?[t.member]:[]))
    assert.deepEqual(members.map(m=>m.id),[ada.address,ben.address,letters[2].address])
    assert.deepEqual(members[1].profile.avatar,avatar)
  }
})

test('Group and sender pictures stay distinct when two employers use the same relay address',()=>{
  const relay='noreply-hire@mail.feishu.cn'
  const a=mail(1,relay,'A 企业'),b=mail(2,relay,'B 企业'),other=mail(3,relay,'C 企业')
  const letters=[a,b,other]
  const [first,second]=[a,b].map(l=>conversations([l])[0])
  let contacts=mergeContacts(undefined,first,second)
  const [group]=groupsForLetter(a,{letters,contacts})
  const icon=(id:string)=>({kind:'icon' as const,id,color:'#edf4ff'})
  contacts=setContactProfile(contacts,group,undefined,{name:'招聘',avatar:icon('Chats')})
  contacts=setContactProfile(contacts,group,first.primary.id,{avatar:icon('Mail')})
  contacts=setContactProfile(contacts,group,second.primary.id,{avatar:icon('Cal')})
  const [before]=groupsForLetter(b,{letters,contacts})
  assert.deepEqual(memberForLetter(before,b)?.profile.avatar,icon('Cal'))
  contacts=setContactProfile(contacts,before,undefined,{...before.profile,name:'面试通知'})
  contacts=setContactProfile(contacts,before,second.primary.id,{avatar:icon('Plane')})
  for(const [letter,picture] of [[a,'Mail'],[b,'Plane']] as const){
    const [updated]=groupsForLetter(letter,{letters,contacts})
    assert.equal(updated.name,'面试通知')
    assert.deepEqual(updated.avatar,icon('Chats'))
    assert.deepEqual(memberForLetter(updated,letter)?.profile.avatar,icon(picture))
    assert.equal(memberForLetter(updated,other),undefined)
  }
  assert.deepEqual(groupsForLetter(other,{letters,contacts}),[])
})

test('A saved group applies to completed, snoozed, archived and newly arrived mail',()=>{
  const [target,source]=conversations([ada,ben])
  const merged=mergeContacts(undefined,target,source)
  const done={...ada,...complete('No reply needed',10)}
  const archived=moveLetter(ben,'archive')
  const snoozed={...mail(11,ada.address,ada.from),later:20}
  const incoming=mail(12,ben.address,ben.from)
  const {letters,contacts}=structuredClone({letters:[done,archived,snoozed,incoming],contacts:merged})
  for(const l of letters)assert.deepEqual(names(l,letters,contacts),[target.name])
  assert.deepEqual(names(done,[done],contacts),[target.name])
})

test('An automatic organization shows its name, repeated mail from one person does not',()=>{
  const again=mail(5,ada.address,ada.from)
  const letters=[support,builds,ada,again]
  for(const l of [support,builds])assert.deepEqual(names(l,letters),['GitHub'])
  for(const l of [ada,again])assert.deepEqual(names(l,letters),[])
})

test('Sent labels count each visible recipient group once and omit Bcc groups',()=>{
  const sent:Letter={...mail(7,'me@home.example','Me'),folder:'sent',
    to:support.address+', '+builds.address,cc:'support@apple.com',bcc:'support@figma.com'}
  const letters=[support,builds,mail(5,'billing@apple.com','Billing'),
    mail(6,'billing@figma.com','Billing'),mail(8,'support@figma.com','Support'),sent]
  assert.deepEqual(names(sent,letters),['Apple','GitHub'])
})

test('Trash shows the restored group without adding deleted members to live conversations',()=>{
  const deleted=moveLetter(builds,'trash')
  const letters=[support,deleted]
  assert.deepEqual(names(support,letters),[])
  assert.deepEqual(names(deleted,letters),['GitHub'])
  assert.deepEqual(names(support,letters),[])
  const index=chatIndex(letters)
  assert.equal(index.contacts.has(deleted.id),false)
  assert.deepEqual(index.people[0].letters,[support])
  assert.equal(deleted.folder,'trash')
})
