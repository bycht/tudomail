import {memberForLetter,parties} from '../contacts.ts'
import {tr} from '../i18n.ts'
import type {Inbox,Letter} from '../model.ts'
import {groupsForLetter} from '../topics.ts'
import {useInbox} from '../store.ts'
import {Avatar} from '../ui.tsx'
import {compactPortrait,MemberPortrait,Portrait} from './Portrait.tsx'

type Options={recipient?:boolean,full?:boolean,batch?:Letter[]}

// Resolve both halves together. Nicknames and pictures are display-only.
// Replies, addresses and the original message keep their own identities.
export function mailIdentity(inbox:Inbox,mail:Letter,size=40,{recipient,full,batch}:Options={}){
  const groups=groupsForLetter(mail,inbox)
  const group=groups[0]
  const to=mail.to||mail.cc||mail.bcc||''
  const original=recipient?{from:to||tr('Me'),address:parties(mail)[0]}:mail
  const fallback=recipient?tr('To {0}',to):mail.from
  // List IDs can span several senders. Never attribute a mixed batch to its first issue.
  if(!group||batch?.some(l=>groupsForLetter(l,inbox)[0]?.key!==group.key))
    return {grouped:false,avatar:<Avatar l={original} size={size}/>,name:fallback,label:fallback}

  const matches=recipient?group.members.filter(m=>m.address===original.address):[]
  const member=matches.length===1?matches[0]:memberForLetter(group,mail)
  const person=recipient?fallback:member?.profile.name||fallback
  const names=groups.map(g=>g.name).join(' · ')
  const count=compactPortrait(size)&&group.members.length>4&&(!group.avatar||group.avatar.kind==='stack')
  const secondary=person!==group.name?person:undefined
  const label=secondary?names+' · '+secondary:names
  const badge=Math.max(12,Math.round(size*.48))
  const avatar=<span className="mail-portrait" style={{width:size,height:size}} aria-hidden>
    <Portrait group={group} size={size}/>
    <span className="member-portrait">
      {member?<MemberPortrait member={member} letter={recipient?undefined:mail} size={badge}/>:<Avatar l={original} size={badge}/>}
    </span>
  </span>
  const name=<span className="mail-names" data-full={full||undefined} title={tr('In {0}',names)+' · '+fallback}>
    <bdi className="group-label">{full?names:group.name}{count&&` (${group.members.length})`}</bdi>
    {!full&&groups.length>1&&<span>+{groups.length-1}</span>}
    {secondary&&<bdi className="member-label">{secondary}</bdi>}
  </span>
  return {grouped:true,avatar,name,label}
}

export function IssueSender({mail}:{mail:Letter}){
  const sender=mailIdentity(useInbox(),mail,21)
  return sender.grouped?<span className="issue-sender">{sender.avatar}{sender.name}</span>:null
}
