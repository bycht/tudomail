import assert from 'node:assert/strict'
import test from 'node:test'
import {conversations,mergeMany,setContactProfile,splitContact,type ContactBook,type Conversation} from '../src/contacts.ts'
import {complete,moveLetter,type Letter} from '../src/model.ts'
import {relayId} from '../src/senderDomain.ts'
import {chatIndex,contactOf} from '../src/topics.ts'

function mail(time:number,address:string,from:string):Letter{
  return {id:'m'+time,time,address,from,subject:'Daily report',text:'Update',kind:'reply',folder:'inbox'}
}
const ada=mail(1,'ada@home.example','Ada')
const ben=mail(2,'ben@studio.example','Ben')
const support=mail(3,'support@github.com','Support')
const builds=mail(4,'notifications@github.com','Builds')
const memberForLetter=(group:Conversation,l:Letter)=>group.members.find(m=>m.id===(relayId(l.address,l.from)||l.address))
/** The group around a letter: joined by hand, or several addresses of one organisation. */
const groupOf=(l:Letter,letters:Letter[],contacts?:ContactBook)=>{
  const talk=contactOf(l,{letters,contacts})
  return talk&&(talk.manual||talk.members.length>1)?talk:undefined
}
const nameOf=(l:Letter,letters:Letter[],contacts?:ContactBook)=>groupOf(l,letters,contacts)?.name

test('Group labels follow merges, renames and splits without rewriting mail',()=>{
  const letters=[ada,ben]
  const [target,source]=conversations(letters)
  assert.equal(nameOf(ada,letters),undefined)
  const merged=mergeMany(undefined,target,[source])
  for(const l of letters)assert.equal(nameOf(l,letters,merged),target.name)
  const [group]=conversations(letters,merged)
  const renamed=setContactProfile(merged,group,undefined,{name:'运行提醒'})
  for(const l of letters)assert.equal(nameOf(l,letters,renamed),'运行提醒')
  const split=splitContact(renamed,conversations(letters,renamed)[0],ada.address)
  for(const l of letters)assert.equal(nameOf(l,letters,split),undefined)
})

test('Different senders and repeated mail share one group picture without losing member edits',()=>{
  const letters=[ada,ben,mail(5,'chen@home.example','htchen57'),{...ada,id:'again',time:6}]
  const [target,...others]=conversations(letters)
  const merged=mergeMany(undefined,target,others)
  const [group]=conversations(letters,merged)
  const avatar={kind:'icon' as const,id:'Mail',color:'#eef'}
  const contacts=setContactProfile(merged,group,ben.address,{avatar})
  for(const letter of letters){
    const {members}=groupOf(letter,letters,contacts)!
    assert.deepEqual(members.map(m=>m.id),[ada.address,ben.address,letters[2].address])
    assert.deepEqual(members[1].profile.avatar,avatar)
  }
})

test('Group and sender pictures stay distinct when two employers use the same relay address',()=>{
  const relay='noreply-hire@mail.feishu.cn'
  const a=mail(1,relay,'A 企业'),b=mail(2,relay,'B 企业'),other=mail(3,relay,'C 企业')
  const letters=[a,b,other]
  const [first,second]=[a,b].map(l=>conversations([l])[0])
  let contacts=mergeMany(undefined,first,[second])
  const group=groupOf(a,letters,contacts)!
  const icon=(id:string)=>({kind:'icon' as const,id,color:'#edf4ff'})
  contacts=setContactProfile(contacts,group,undefined,{name:'招聘',avatar:icon('Chats')})
  contacts=setContactProfile(contacts,group,first.primary.id,{avatar:icon('Mail')})
  contacts=setContactProfile(contacts,group,second.primary.id,{avatar:icon('Cal')})
  const before=groupOf(b,letters,contacts)!
  assert.deepEqual(memberForLetter(before,b)?.profile.avatar,icon('Cal'))
  contacts=setContactProfile(contacts,before,undefined,{...before.profile,name:'面试通知'})
  contacts=setContactProfile(contacts,before,second.primary.id,{avatar:icon('Plane')})
  for(const [letter,picture] of [[a,'Mail'],[b,'Plane']] as const){
    const updated=groupOf(letter,letters,contacts)!
    assert.equal(updated.name,'面试通知')
    assert.deepEqual(updated.avatar,icon('Chats'))
    assert.deepEqual(memberForLetter(updated,letter)?.profile.avatar,icon(picture))
    assert.equal(memberForLetter(updated,other),undefined)
  }
  assert.equal(groupOf(other,letters,contacts),undefined)
})

test('A saved group applies to completed, snoozed, archived and newly arrived mail',()=>{
  const [target,source]=conversations([ada,ben])
  const merged=mergeMany(undefined,target,[source])
  const done={...ada,...complete('No reply needed',10)}
  const archived=moveLetter(ben,'archive')
  const snoozed={...mail(11,ada.address,ada.from),later:20}
  const incoming=mail(12,ben.address,ben.from)
  const {letters,contacts}=structuredClone({letters:[done,archived,snoozed,incoming],contacts:merged})
  for(const l of letters)assert.equal(nameOf(l,letters,contacts),target.name)
  assert.equal(nameOf(done,[done],contacts),target.name)
})

test('An automatic organization shows its name, repeated mail from one person does not',()=>{
  const again=mail(5,ada.address,ada.from)
  const letters=[support,builds,ada,again]
  for(const l of [support,builds])assert.equal(nameOf(l,letters),'GitHub')
  for(const l of [ada,again])assert.equal(nameOf(l,letters),undefined)
})

test('A sent letter is in the conversation of every visible recipient once, and never in a Bcc one',()=>{
  const sent:Letter={...mail(7,'me@home.example','Me'),folder:'sent',
    to:support.address+', '+builds.address,cc:'support@apple.com',bcc:'support@figma.com'}
  const letters=[support,builds,mail(5,'billing@apple.com','Billing'),
    mail(6,'billing@figma.com','Billing'),mail(8,'support@figma.com','Support'),sent]
  assert.deepEqual(chatIndex(letters).contacts.get(sent.id)?.map(g=>g.name).sort(),['Apple','GitHub'])
})

test('Trash shows the restored group without adding deleted members to live conversations',()=>{
  const deleted=moveLetter(builds,'trash')
  const letters=[support,deleted]
  assert.equal(nameOf(support,letters),undefined)
  assert.equal(nameOf(deleted,letters),'GitHub')
  assert.equal(nameOf(support,letters),undefined)
  const index=chatIndex(letters)
  assert.equal(index.contacts.has(deleted.id),false)
  assert.deepEqual(index.people[0].letters,[support])
  assert.equal(deleted.folder,'trash')
})
