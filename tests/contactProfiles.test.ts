import assert from 'node:assert/strict'
import test from 'node:test'
import {
  chatTarget, contactKey, contactMatches, conversations, memberForLetter,
  mergeContacts, mergeMany, pictureSources, setContactProfile, splitContact,
  type ContactBook, type ContactProfile
} from '../src/contacts.ts'
import {makeInbox} from '../src/inboxView.ts'
import type {Letter} from '../src/model.ts'

const ada:ContactProfile={name:'Ada 工作',avatar:{kind:'mascot',id:'A1',color:'#112233',outfit:'tie'}}
const ben:ContactProfile={name:'Ben 私人',avatar:{kind:'image',src:'data:image/png;base64,AA==',description:'A small owl'}}
const squad:ContactProfile={name:'开发组',avatar:{kind:'icon',id:'tools',color:'#edf4ff'}}
function mail(address:string,from:string,time:number):Letter{
  return {id:'m'+time,address,from,time,subject:'Review',text:'OK',kind:'read',folder:'inbox'}
}
const a={...mail('ada@home.example','Ada Lovelace',1),accountId:'work'}
const b={...mail('ben@studio.example','Ben Johnson',2),accountId:'personal'}
const c=mail('cam@study.example','Cameron',3)

test('A group offers every current member picture and the distinct originals, even for one brand',()=>{
  const letters=['support','notifications','security','billing'].map((id,i)=>mail(id+'@github.com',id,i+1))
  const [group]=conversations(letters)
  let book:ContactBook|undefined
  for(const [index,profile] of [ada,ben,squad].entries())
    book=setContactProfile(book,group,letters[index].address,profile)
  const [org]=conversations(letters,book)
  assert.equal(org.manual,false)
  const options=pictureSources(org.members)
  assert.deepEqual(options.map(o=>o.source),[
    ...letters.slice(0,3).map(l=>({kind:'source',id:l.address,follow:true})),
    {kind:'source',id:letters[3].address},
    ...letters.slice(0,3).map(l=>({kind:'source',id:l.address}))
  ])
  assert.deepEqual(options.slice(0,3).map(o=>o.member.profile.avatar),[ada.avatar,ben.avatar,squad.avatar])
  assert.equal(options[1].member,options[5].member)
})

test('A merged group can follow a member picture across saved edits without copying it or changing other senders',()=>{
  const letters=[a,b,c]
  const [target,...rest]=conversations(letters)
  let book=mergeMany(undefined,target,rest)
  const [merged]=conversations(letters,book)
  book=setContactProfile(book,merged,b.address,ben)
  const [before]=conversations(letters,book)
  const selected=pictureSources(before.members).find(o=>o.source.follow)!.source
  book=setContactProfile(book,before,undefined,{name:'Team',avatar:selected})
  const [saved]=conversations(letters,structuredClone(book))
  assert.deepEqual(saved.avatar,{kind:'source',id:b.address,follow:true})
  assert.deepEqual(memberForLetter(saved,b)?.profile,ben)
  assert.deepEqual(memberForLetter(saved,a)?.profile,{})
  book=setContactProfile(book,saved,b.address,ada)
  const [updated]=conversations(letters,book)
  assert.deepEqual(updated.avatar,selected)
  assert.deepEqual(pictureSources(updated.members).find(o=>o.source.follow)?.member.profile,ada)
  const split=splitContact(book,updated,b.address)
  const [remaining,detached]=conversations(letters,split)
  assert.equal(remaining.avatar,undefined)
  assert.equal(remaining.name,'Team')
  assert.deepEqual(detached.profile,ada)
})

test('Picking a sender logo for the group never overwrites its sender, and splitting that sender restores the default stack',()=>{
  const letters=[a,b,c]
  const [target,...rest]=conversations(letters)
  const merged=mergeMany(undefined,target,rest)
  const [together]=conversations(letters,merged)
  const book=setContactProfile(merged,together,undefined,{name:'Team',avatar:{kind:'source',id:a.address}})
  const [withLogo]=conversations(letters,book)
  assert.equal(withLogo.avatar?.kind,'source')
  assert.equal(memberForLetter(withLogo,a)?.profile.avatar,undefined)
  const split=splitContact(book,withLogo,a.address)
  const [remaining]=conversations(letters,split)
  assert.equal(remaining.avatar,undefined)
  assert.equal(remaining.manual,true)
  assert.equal(remaining.name,'Team')
  assert.equal(book.groups?.[withLogo.key]?.profile.avatar?.kind,'source')
})

test('A single correspondent shares one profile, with reversible edits and the original identity still searchable',()=>{
  const [original]=conversations([a])
  const first=setContactProfile(undefined,original,undefined,{...ada,name:'  Ada\u202e 工作  '})
  const [saved]=conversations([a],structuredClone(first))
  assert.deepEqual(saved.profile,ada)
  assert.deepEqual(saved.primary.profile,ada)
  assert.equal(saved.name,ada.name)
  assert.equal(saved.defaultName,a.from)
  for(const q of ['ada 工作','LOVELACE','HOME.example'])assert.ok(contactMatches(saved,q))
  assert.ok(!contactMatches(saved,'Ben'))
  const next=setContactProfile(first,saved,saved.primary.id,{name:'\u200b  '})
  assert.deepEqual(conversations([a],next)[0].profile,{})
  assert.equal(conversations([a],next)[0].name,a.from)
  assert.deepEqual(conversations([a],first)[0].profile,ada)
})

test('Batch merge keeps three personal profiles, counts a shared sent letter once and never changes reply targets',()=>{
  const sent:Letter={...mail('me@work.example','Me',4),folder:'sent',to:a.address,cc:b.address}
  const later={...a,time:5,id:'later',address:'ADA@home.example'}
  const letters=[sent,c,a,b]
  const original=structuredClone(letters)
  const [first,second,third]=[a,b,c].map(l=>conversations([l])[0])
  let book=setContactProfile(undefined,first,undefined,ada)
  book=setContactProfile(book,second,undefined,ben)
  const [target,source,extra]=[first,second,third].map(g=>conversations(letters,book).find(t=>t.key===g.key)!)
  const merged=mergeMany(book,target,[source,extra])
  assert.deepEqual(merged,mergeContacts(mergeContacts(book,target,source),target,extra))
  const [together]=conversations(letters,merged)
  assert.equal(together.name,ada.name)
  assert.equal(together.avatar,undefined)
  const named=setContactProfile(merged,together,undefined,squad)
  const [group,...rest]=conversations([...letters,later],structuredClone(named))
  assert.equal(rest.length,0)
  assert.equal(group.manual,true)
  assert.deepEqual(group.profile,squad)
  assert.deepEqual(group.letters,[a,b,c,sent,later])
  assert.equal(group.unread,4)
  assert.deepEqual(memberForLetter(group,later)?.profile,ada)
  assert.deepEqual(memberForLetter(group,b)?.profile,ben)
  assert.deepEqual(memberForLetter(group,c)?.profile,{})
  assert.equal(memberForLetter(group,sent),undefined)
  for(const q of ['开发组','私人','LOVELACE',c.address])assert.ok(contactMatches(group,q))
  assert.equal(chatTarget(a,group),a.address)
  assert.equal(chatTarget(b,group),b.address)
  assert.equal(chatTarget(sent,group),undefined)
  assert.equal(chatTarget({...a,replyTo:b.address},group),undefined)
  assert.deepEqual(letters,original)
  const scoped=makeInbox(letters,named,'personal').index.people[0]
  assert.equal(scoped.manual,true)
  assert.deepEqual(scoped.profile,squad)
  assert.deepEqual(scoped.primary.profile,ben)
  const removed=setContactProfile(named,group,b.address,{})
  const [updated]=conversations(letters,removed)
  assert.deepEqual(memberForLetter(updated,b)?.profile,{})
  assert.deepEqual(updated.profile,squad)
  assert.deepEqual(memberForLetter(group,b)?.profile,ben)
})

test('Detaching the anchor moves the aggregate profile only to the remaining group, then each singleton resumes its own profile',()=>{
  const letters=[a,b,c]
  const [first,second,third]=letters.map(l=>conversations([l])[0])
  let book=mergeMany(undefined,first,[second,third])
  const [start]=conversations(letters,book)
  book=setContactProfile(book,start,undefined,squad)
  book=setContactProfile(book,start,a.address,ada)
  book=setContactProfile(book,start,b.address,ben)
  const [group]=conversations(letters,book)
  const next=splitContact(book,group,a.address)
  const [remaining,detached]=conversations(letters,structuredClone(next))
  assert.deepEqual(detached.profile,ada)
  assert.equal(detached.manual,false)
  assert.deepEqual(remaining.profile,squad)
  assert.equal(remaining.manual,true)
  assert.deepEqual(memberForLetter(remaining,b)?.profile,ben)
  for(const id of [b.address,c.address]){
    const again=splitContact(next,remaining,id)
    const restored=conversations(letters,again)
    assert.deepEqual(restored.map(g=>g.profile),[{},ben,ada])
    assert.ok(restored.every(g=>!g.manual))
  }
})

test('Automatic organization keeps the saved look across new addresses, then each address can differ and be split',()=>{
  const github=mail('support@github.com','Support',1)
  const notices=mail('notifications@github.com','Builds',2)
  const letters=[github,notices]
  const [single]=conversations([github])
  let book=setContactProfile(undefined,single,single.primary.id,ada)
  const [org]=conversations(letters,book)
  assert.equal(org.manual,false)
  assert.deepEqual(org.profile,ada)
  assert.deepEqual(memberForLetter(org,github)?.profile,ada)
  assert.deepEqual(memberForLetter(org,notices)?.profile,{})
  book=setContactProfile(book,org,notices.address,ben)
  book=setContactProfile(book,org,undefined,squad)
  const [updated]=conversations(letters,book)
  assert.equal(updated.defaultName,'GitHub')
  assert.ok(contactMatches(updated,'github'))
  assert.deepEqual(updated.profile,squad)
  const [scoped]=conversations([notices],structuredClone(book))
  assert.deepEqual(scoped.profile,squad)
  assert.deepEqual(scoped.primary.profile,ben)
  const reset=setContactProfile(book,updated,undefined,{})
  assert.equal(conversations(letters,reset)[0].name,'GitHub')
  for(const id of [github.address,notices.address]){
    const separate=splitContact(book,updated,id)
    const restored=conversations(letters,separate)
    assert.deepEqual(restored.map(g=>g.profile),[ben,ada])
    assert.equal(restored.find(g=>g.primary.id===id)?.key,'mail:'+id)
  }
})

test('Named senders on a shared relay never inherit another name or a bare relay preference',()=>{
  const address='noreply-hire@mail.feishu.cn'
  const x=mail(address,'A 企业',1),y=mail(address,'B 企业',2),other=mail(address,'C 企业',3)
  const legacy:ContactBook={links:{[address]:'mail:'+address},names:{['mail:'+address]:'旧中继'}}
  const [second,first]=conversations([x,y],legacy)
  let book=mergeContacts(legacy,first,second)
  const [both]=conversations([x,y],book)
  book=setContactProfile(book,both,first.primary.id,ada)
  book=setContactProfile(book,both,second.primary.id,ben)
  const [third,pair]=conversations([x,y,other],book)
  assert.equal(third.name,other.from)
  assert.equal(pair.addresses.length,1)
  assert.equal(pair.members.length,2)
  assert.deepEqual(pictureSources(pair.members).map(o=>o.source.id),[first.primary.id,second.primary.id,first.primary.id,second.primary.id])
  assert.deepEqual(memberForLetter(pair,x)?.profile,ada)
  assert.deepEqual(memberForLetter(pair,y)?.profile,ben)
  assert.equal(memberForLetter(pair,other),undefined)
  const separate=splitContact(book,pair,first.primary.id)
  assert.deepEqual(conversations([x,y],separate).map(g=>g.profile),[ben,ada])
  assert.equal(contactKey(address,separate,x.from),first.key)
})

test('Legacy labels survive joining, clearing the group profile and splitting without reviving stale names',()=>{
  const [first,second]=[a,b].map(l=>conversations([l])[0])
  const legacy:ContactBook={links:{},names:{[first.key]:'A 旧备注',[second.key]:'B 旧备注'}}
  const [source,target]=conversations([a,b],legacy)
  const merged=mergeContacts(legacy,target,source)
  const [group]=conversations([a,b],merged)
  assert.equal(group.name,'A 旧备注')
  const reset=setContactProfile(merged,group,undefined,{})
  const [cleared]=conversations([a,b],reset)
  assert.equal(cleared.name,a.from)
  const restored=conversations([a,b],splitContact(reset,cleared,a.address))
  assert.deepEqual(restored.map(g=>g.name),['B 旧备注','A 旧备注'])
  assert.deepEqual(legacy,{links:{},names:{[first.key]:'A 旧备注',[second.key]:'B 旧备注'}})
})

test('Already merged legacy addresses retain their own labels on lookup, filtering, detachment and anchor changes',()=>{
  const key='mail:'+a.address
  const legacy:ContactBook={
    links:{[b.address]:key,[c.address]:key},
    names:{[key]:'原小组',['mail:'+b.address]:'原成员 B',['mail:'+c.address]:'原成员 C'}
  }
  const original=structuredClone(legacy)
  const letters=[a,b,c]
  const [group]=conversations(letters,legacy)
  assert.equal(group.name,'原小组')
  assert.deepEqual(memberForLetter(group,a)?.profile,{})
  assert.equal(memberForLetter(group,b)?.profile.name,'原成员 B')
  assert.ok(contactMatches(group,'原成员 B'))
  const scoped=makeInbox(letters,legacy,'personal').index.people[0]
  assert.equal(scoped.name,'原小组')
  assert.equal(scoped.primary.profile.name,'原成员 B')
  const detached=splitContact(legacy,group,b.address)
  assert.equal(conversations([b],detached)[0].name,'原成员 B')
  const promoted=splitContact(legacy,group,a.address)
  const [remaining]=conversations(letters,structuredClone(promoted))
  assert.equal(remaining.name,'原小组')
  assert.equal(memberForLetter(remaining,b)?.profile.name,'原成员 B')
  const restored=splitContact(promoted,remaining,b.address)
  assert.deepEqual(conversations(letters,restored).map(g=>g.name),['原成员 C','原成员 B',a.from])
  const removed=setContactProfile(legacy,group,b.address,{})
  const renamed=setContactProfile(removed,group,c.address,ben)
  const [current]=conversations(letters,structuredClone(renamed))
  assert.deepEqual(memberForLetter(current,b)?.profile,{})
  assert.deepEqual(memberForLetter(current,c)?.profile,ben)
  assert.equal(conversations([b],splitContact(renamed,current,b.address))[0].name,b.from)
  assert.deepEqual(legacy,original)
})

test('A pending group edit survives the same save that detaches the last member of the original brand',()=>{
  const github=mail('support@github.com','Support',4)
  const letters=[github,a,b]
  const [brand,...sources]=conversations(letters)
  const merged=mergeMany(undefined,brand,sources)
  const [before]=conversations(letters,merged)
  const edited=setContactProfile(merged,before,undefined,squad)
  const result=splitContact(edited,before,github.address)
  const newNotice=mail('security@github.com','Account security',5)
  const [unrelated,detached,remaining]=conversations([...letters,newNotice],result)
  assert.equal(unrelated.name,'GitHub')
  assert.equal(detached.name,github.from)
  assert.deepEqual(remaining.profile,squad)
  assert.deepEqual(remaining.letters,[a,b])
})
