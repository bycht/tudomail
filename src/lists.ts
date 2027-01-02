import {formatTime,tr} from './i18n.ts'
import {archiveRule,bareSubject,inBriefing,sourceKey,type Inbox,type Letter} from './model.ts'
import {chatIndex,contactOf,subjectOf} from './topics.ts'
import type {Conversation} from './contacts.ts'
import {deliveredTo} from './identities.ts'
import {doColumns,inColumn,isWait,taskOf,tasksOn,waitColumns,type Column,type Task} from './board.ts'
import {ageOf,dayWord,monthWords} from './when.ts'
import {senderIdentity} from './senders.ts'
import {toSelf} from './selfMail.ts'
import type {Only,Origin,Place,View} from './view.ts'

// Which letters belong to a place, in the order they are shown. Lines are letters,
// conversations ("@" and a key) or topics ("topic:" and a name).
export type Group={key:string,name:string,ids:string[]}
export type Scope={box:Inbox,now:number,view:Pick<View,'place'|'mode'|'from'|'open'|'back'|'only'|'mailbox'|'tab'>}

export const isDraftId=(id:string)=>id.startsWith('draft:')
export const isTalk=(id:string)=>id.startsWith('@')
export const isTopicId=(id:string)=>id.startsWith('topic:')
export const isPaper=(l:Letter)=>l.kind==='newsletter'||inBriefing(l)
export type Route='brief'|'inbox'|'done'
/** Where new issues of a subscription go. */
export function routeOf(l:Letter,box:Inbox):Route{
  const key=archiveRule(l)?.key
  return !key?'brief':box.rules?.some(r=>r.key===key)?'done':box.inboxRules?.some(r=>r.key===key)?'inbox':'brief'
}
export const snoozed=(l:Letter,now:number)=>l.folder==='inbox'&&!l.result&&l.later!==undefined&&l.later>now
export const isDone=(l:Letter)=>l.folder==='archive'&&(l.finished!==undefined||l.kind==='newsletter')&&l.previous!=='sent'||l.folder==='sent'&&l.finished!==undefined
/** Finished by itself: a subscription that skips the list. */
export const isAuto=(l:Letter)=>l.folder==='archive'&&l.finished===undefined
const inboxed=(l:Letter,box:Inbox,now:number)=>l.folder==='inbox'&&!snoozed(l,now)&&(!isPaper(l)||!!l.added||!!l.plan?.spec&&l.kind!=='newsletter'||routeOf(l,box)==='inbox')
const recent=(a:Letter,b:Letter)=>b.time-a.time
/** What the number on a line counts: unread mail that waits in the inbox. */
export const unreadOf=(letters:Letter[],box:Inbox,now:number)=>letters.filter(l=>!l.read&&inboxed(l,box,now)).length

export function byId(box:Inbox){
  let map=maps.get(box.letters)
  if(!map)maps.set(box.letters,map=new Map(box.letters.map(l=>[l.id,l])))
  return map
}
const maps=new WeakMap<Letter[],Map<string,Letter>>()

function named(letters:Letter[],now:number,time:(l:Letter)=>number=l=>l.time):Group[]{
  const groups:Group[]=[]
  const add=(key:string,name:string,id:string)=>{
    const last=groups.find(g=>g.key===key)
    if(last)last.ids.push(id)
    else groups.push({key,name,ids:[id]})
  }
  const month=now-30*86400_000
  for(const l of letters){
    const t=time(l),age=ageOf(t,now)
    if(age==='earlier'&&t<month)add(formatTime(t,{year:'numeric',month:'2-digit'}),monthName(t,now),l.id)
    else add(age,tr(age==='today'?'Today':age==='yesterday'?'Yesterday':'Earlier'),l.id)
  }
  return groups
}
const monthName=monthWords
/** Pinned lines come first, under their own heading. */
function pinnedFirst(groups:Group[],pinOf:(id:string)=>number|undefined):Group[]{
  const pins=groups.flatMap(g=>g.ids).map(id=>({id,at:pinOf(id)})).filter((p):p is {id:string,at:number}=>p.at!==undefined).sort((a,b)=>b.at-a.at).map(p=>p.id)
  if(!pins.length)return groups
  const chosen=new Set(pins)
  return [{key:'pinned',name:tr('Pinned'),ids:pins},...groups.map(g=>({...g,name:g.name||tr('Others'),ids:g.ids.filter(id=>!chosen.has(id))}))].filter(g=>g.ids.length)
}
export function matchesOnly(l:Letter,only:Only|undefined,now:number){
  return !only||(only==='unread'?!l.read:only==='task'?!!taskOf(l,now):!!l.files?.some((_,i)=>!l.inlineFiles?.includes(i)))
}

// A topic is a matter that several emails belong to. Its name comes with the
// card, or from the subject of a thread.
export type Matter={id:string,name:string,letters:Letter[],line:string}
const matters=new WeakMap<Letter[],Matter[]>()
/** The subject of a thread in the language the letter is read in. */
const inReading=(l:Letter,name='')=>{
  const pair=name&&l.translation?.pairs.find(([a])=>subjectOf(a)===name)
  return pair?subjectOf(pair[1]):name
}
export function mattersOf(box:Inbox):Matter[]{
  const known=matters.get(box.letters)
  if(known)return known
  const groups=new Map<string,{name:string,letters:Letter[]}>()
  const index=chatIndex(box.letters,box.contacts)
  for(const l of box.letters){
    if(l.folder==='trash'||isPaper(l))continue
    // Older mail still in the inbox follows a newer answer into its topic, so a thread is listed once.
    // Two threads that merely share a subject stay apart.
    const thread=index.byLetter.get(l.id),given=l.topic||l.folder==='inbox'&&thread?.letters.findLast(x=>x.topic)?.topic
    const name=given||(!l.code&&inReading(l,thread?.name))||''
    if(!name)continue
    const id=given?'topic:'+given:thread!.key,group=groups.get(id)
    if(group)group.letters.push(l)
    else groups.set(id,{name,letters:[l]})
  }
  const all=[...groups].map(([id,{name,letters}])=>{
    letters.sort(recent)
    return {id,name,letters,line:letters.find(l=>l.topicLine)?.topicLine||letters.find(l=>l.summary)?.summary||bareSubject(letters[0].subject)}
  })
  matters.set(box.letters,all)
  return all
}
export const matterById=(box:Inbox,id:string)=>mattersOf(box).find(m=>m.id===id)
/** Conversations with a person, without bulk mail and machines. */
const talks=new WeakMap<Letter[],{book:Inbox['contacts'],list:Conversation[]}>()
const machine=/^(?:no-?reply|do-?not-?reply|notifications?|mailer-daemon|postmaster)(?:[+@._-]|$)/i
export function talksOf(box:Inbox):Conversation[]{
  const known=talks.get(box.letters)
  if(known&&known.book===box.contacts)return known.list
  const list=chatIndex(box.letters,box.contacts).people.filter(p=>p.letters.some(l=>!isPaper(l))&&
    !(p.addresses.every(a=>machine.test(a))&&!p.letters.some(l=>l.folder==='sent')))
  talks.set(box.letters,{book:box.contacts,list})
  return list
}
export const talkById=(box:Inbox,id:string)=>chatIndex(box.letters,box.contacts).people.find(p=>'@'+p.key===id)
export const talkFor=(box:Inbox,l:Letter)=>contactOf(l,box)
export const isSelf=(talk:Conversation)=>talk.letters.every(toSelf)
/** The latest of a conversation. Mail that was put off stays out of sight until it returns. */
export const lastOf=(talk:Conversation,now:number)=>talk.letters.findLast(l=>!snoozed(l,now))??talk.letters.at(-1)!

/** Letters behind a line: one letter, or what is still in the inbox of a person or topic. */
export function within(box:Inbox,id:string,now:number):Letter[]{
  if(isTalk(id))return talkById(box,id)?.letters.filter(l=>inboxed(l,box,now))||[]
  if(isTopicId(id))return matterById(box,id)?.letters.filter(l=>l.folder==='inbox')||[]
  const l=byId(box).get(id)
  return l?[l]:[]
}

function inboxGroups({box,now,view}:Scope):Group[]{
  const {mode,mailbox,only}=view
  // The open letter stays in the list next to it, even after it was finished.
  const open=view.from==='inbox'?view.open:undefined
  if(mode==='topics'){
    const list=mattersOf(box).filter(m=>m.letters.some(l=>inboxed(l,box,now)||snoozed(l,now)))
      .sort((a,b)=>urgency(a,now)-urgency(b,now))
    return pinnedFirst(list.length?[{key:'all',name:'',ids:list.map(m=>m.id)}]:[],id=>pinOf(matterById(box,id)?.letters))
  }
  if(mode==='people'){
    const list=talksOf(box).filter(p=>p.letters.some(l=>inboxed(l,box,now))||isSelf(p)||'@'+p.key===open)
      .sort((a,b)=>lastOf(b,now).time-lastOf(a,now).time)
    // Someone who wrote once is shown by that email, with its card next to it.
    const single=(p:Conversation)=>p.letters.length===1&&p.letters[0].folder==='inbox'&&!isSelf(p)&&'@'+p.key!==open
    return pinnedFirst(list.length?[{key:'all',name:'',ids:list.map(p=>single(p)?p.letters[0].id:'@'+p.key)}]:[],id=>pinOf(isTalk(id)?talkById(box,id)?.letters:box.letters.filter(l=>l.id===id)))
  }
  const letters=box.letters.filter(l=>(inboxed(l,box,now)||l.id===open&&l.folder!=='trash')&&(!mailbox||deliveredTo(l,mailbox))&&matchesOnly(l,only,now)).sort(recent)
  return pinnedFirst(named(letters,now),id=>byId(box).get(id)?.pinned)
}
const pinOf=(letters:Letter[]|undefined)=>{
  const pins=letters?.map(l=>l.pinned).filter(t=>t!==undefined)
  return pins?.length?Math.max(...pins):undefined
}
const urgency=(m:Matter,now:number)=>{
  const orders=m.letters.filter(l=>l.folder==='inbox').map(l=>taskOf(l,now)).filter(t=>!!t).map(t=>t.order)
  return Math.min(Infinity,...orders)
}

/** One line per subscription: its newest issue, until it is finished. Older ones only return when they were put back. */
export function issues(box:Inbox):Letter[]{
  const latest=new Map<string,Letter>(),again=new Map<string,Letter>()
  for(const l of box.letters){
    if(!isPaper(l)||l.folder==='sent'||l.previous==='sent')continue
    const key=sourceKey(l)
    for(const map of l.back?[latest,again]:[latest]){
      const old=map.get(key)
      if(!old||old.time<l.time)map.set(key,l)
    }
  }
  const shows=(l:Letter|undefined)=>!!l&&l.folder==='inbox'&&!l.result&&routeOf(l,box)==='brief'
  for(const [key,l] of latest){
    const back=again.get(key)
    if(shows(l))continue
    if(shows(back))latest.set(key,back!)
    else latest.delete(key)
  }
  return [...latest.values()].sort(recent)
}
export type Subscription={key:string,letter:Letter,letters:Letter[],route:Route}
export function subscriptions(box:Inbox):Subscription[]{
  const groups=new Map<string,Letter[]>()
  for(const l of box.letters){
    if(l.kind!=='newsletter'||l.folder==='sent'||l.folder==='trash')continue
    const key=sourceKey(l),list=groups.get(key)
    if(list)list.push(l)
    else groups.set(key,[l])
  }
  return [...groups].map(([key,letters])=>{
    letters.sort(recent)
    return {key,letter:letters[0],letters,route:routeOf(letters[0],box)}
  }).sort((a,b)=>b.letter.time-a.letter.time)
}

export const doneLetters=(box:Inbox)=>box.letters.filter(isDone).sort((a,b)=>doneAt(b)-doneAt(a))
export const doneAt=(l:Letter)=>l.finished??l.time
/** Finished today, also shown on Today. */
export function doneToday(box:Inbox,now:number){
  return doneLetters(box).filter(l=>!isAuto(l)&&ageOf(doneAt(l),now)==='today')
}

export function groupsOf(scope:Scope,place:Place=scope.view.place):Group[]{
  const {box,now}=scope
  const {letters,drafts}=box
  switch(place){
    case 'inbox':return inboxGroups(scope)
    case 'papers':return [{key:'issue',name:tr('This issue'),ids:issues(box).map(l=>l.id)}].filter(g=>g.ids.length)
    case 'later':{
      const list=letters.filter(l=>snoozed(l,now)).sort((a,b)=>a.later!-b.later!)
      const groups:Group[]=[]
      for(const l of list){
        const name=partOf(l.later!,now),last=groups.at(-1)
        if(last?.name===name)last.ids.push(l.id)
        else groups.push({key:name,name,ids:[l.id]})
      }
      return groups
    }
    case 'star':return one(letters.filter(l=>l.star&&l.folder!=='trash').sort(recent))
    case 'sent':return [{key:'all',name:'',ids:[...drafts.filter(d=>d.sendAt).map(d=>'draft:'+d.id),
      ...letters.filter(l=>l.folder==='sent').sort(recent).map(l=>l.id)]}].filter(g=>g.ids.length)
    case 'done':return named(doneLetters(box),now,doneAt).filter(g=>g.ids.length)
    case 'trash':return one(letters.filter(l=>l.folder==='trash').sort((a,b)=>(b.trashed??b.time)-(a.trashed??a.time)))
    case 'drafts':return [{key:'all',name:'',ids:drafts.filter(d=>!d.sendAt).sort((a,b)=>b.time-a.time).map(d=>'draft:'+d.id)}].filter(g=>g.ids.length)
    default:return []
  }
}
const one=(letters:Letter[]):Group[]=>letters.length?[{key:'all',name:'',ids:letters.map(l=>l.id)}]:[]
/** Tonight and tomorrow morning read better than a day alone. */
export function partOf(t:number,now:number){
  const word=dayWord(t,now),hour=new Date(t).getHours()
  return ageOf(t,now)==='today'&&t>now&&dayWord(t,now)===tr('Today')&&hour>=18?tr('Tonight'):word
}

export const columnName=(column:Column)=>tr(column==='today'?'Today':column==='week'?'This week':column==='later'?'Later on':
  column==='person'?'Waiting for people':column==='parcel'?'Waiting for things':'Waiting for money')
export function columnsOf(tasks:Task[],wait:boolean){
  return (wait?waitColumns:doColumns).map(key=>({key,name:columnName(key),tasks:inColumn(tasks,key)}))
}
/** The list beside an open letter, which is also the order of J and K. */
export function deckOf(scope:Scope):Group[]{
  const {box,now,view}=scope
  const from:Origin=view.from
  if(from==='do'||from==='wait'){
    const tasks=tasksOn(box.letters,now),open=view.back??view.open
    const groups=columnsOf(tasks.filter(t=>isWait(t)===(from==='wait')),from==='wait').map(c=>({key:c.key as string,name:c.name,ids:c.tasks.map(t=>t.id)}))
    // A finished letter keeps its place until the next one opens.
    if(open&&!isTalk(open)&&!groups.some(g=>g.ids.includes(open))&&byId(box).get(open)?.folder!=='trash'){
      if(groups[0])groups[0].ids.push(open)
    }
    return groups.filter(g=>g.ids.length)
  }
  if(from==='over')return [{key:'today',name:tr('Today'),ids:doneToday(box,now).map(l=>l.id)}].filter(g=>g.ids.length)
  if(isTopicId(from)){
    const matter=matterById(box,from)
    return [{key:'topic',name:'',ids:(matter?.letters||[]).filter(l=>l.folder==='inbox'||l.id===view.open).map(l=>l.id)}].filter(g=>g.ids.length)
  }
  return groupsOf(scope,from as Place)
}
export const flowOf=(scope:Scope)=>deckOf(scope).flatMap(g=>g.ids).filter(id=>!isTopicId(id)&&!isDraftId(id))

export function counts(box:Inbox,now:number){
  const tasks=tasksOn(box.letters,now)
  const todo=tasks.filter(t=>!isWait(t)).length
  const inbox=box.letters.filter(l=>inboxed(l,box,now))
  return {today:todo,wait:tasks.length-todo,inbox:inbox.filter(l=>!l.read).length,papers:issues(box).filter(l=>!l.read).length,
    later:box.letters.filter(l=>snoozed(l,now)).length,drafts:box.drafts.filter(d=>!d.sendAt).length}
}
/** Senders that look like a company get a square mark, people a round one. */
export function isCompany(address:string,from?:string){
  const sender=senderIdentity(address,from)
  return !!(sender.stamp||sender.organization||sender.icon!==undefined||sender.symbol)
}
