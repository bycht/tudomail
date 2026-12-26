import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { tr, qty, formatTime, language } from './i18n.ts'
import { clock, makeDraft, matchMail, timeLabel, type Letter } from './model.ts'
import { chatTarget, contactKey, mergeContacts, parties, sameSpeaker, splitContact, turnAddress, type Conversation } from './contacts.ts'
import { chatIndex, isTopic, subjectOf, type Chat, type Topic } from './topics.ts'
import { latestText, summaryOf } from './brief.ts'
import { Avatar, Button, Empty, Field, IconButton, Options, Sheet } from './ui.tsx'
import { ArrowLeft, Chats, ChevronRight, Info, Paperclip, Reply, Search, X } from './icons.ts'
import { backToList, dismiss, openLetter, saveContacts, show, updateLetters, useDemo, useInbox, useView, view } from './store.ts'
import { MobileTop } from './sidebar.tsx'
import { ChatReply } from './compose.tsx'
import { MailboxLabel } from './mailboxLabel.tsx'
import { HistoryControl } from './history.tsx'
import { MailList, MailReader } from './mail.tsx'
import { useMail } from './sync.ts'
import { makeInbox, inboxResults, type InboxMode } from './inboxView.ts'
import { InboxTools, InboxHeading, useMailScope, type MailScope } from './inboxModes.tsx'
import { InboxLine } from './inboxList.tsx'

const hasName=(g:Chat,q:string)=>[g.name,...g.addresses,...(isTopic(g)?g.people.map(p=>p.name):[])].some(v=>v.toLowerCase().includes(q.toLowerCase()))
const chatName=(g:Chat)=>g.name||tr('(No subject)')
const participants=(topic:Topic)=>topic.people.map(p=>p.name).join(' · ')
function chatPortrait(group:Chat,size:number){
  if(!isTopic(group))return <Portrait group={group} size={size}/>
  if(group.people.length===1)return <Portrait group={group.people[0]} size={size}/>
  return <span className="topic-avatars" style={{width:size,height:size}} aria-hidden>
    {group.people.slice(0,2).map(p=><Portrait key={p.key} group={p} size={Math.round(size*.66)}/>)}
  </span>
}
function Portrait({group,size=40}:{group:Conversation,size?:number}){
  return <Avatar l={{from:group.primary.from||group.name,stamp:group.stamp,address:group.primary.address}} size={size}/>
}

export function ContactDetails({id}:{id:string}){
  const {letters,contacts}=useInbox()
  const groups=chatIndex(letters,contacts).people
  const group=groups.find(g=>g.key===id)
  const [name,rename]=useState(group?.name||'')
  const [merge,pick]=useState(false)
  const [query,search]=useState('')
  const label=name.replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()
  const others=groups.filter(g=>g.key!==id&&hasName(g,query.trim()))
  return <Sheet title={tr(merge?'Merge contacts':'Contact details')} className="contact-details" headingIcon={group&&<Portrait group={group}/>}>
    {group?<section className="sheet-scroll">
      <p>{tr('Only changes how mail is grouped on this device. Each reply still goes to its own address.')}</p>
      {merge?<><h3>{tr('Group with {0}',group.name)}</h3>
        <label className="quick-find"><Search size={17}/><input autoFocus placeholder={tr('Search')} aria-label={tr('Search')} value={query} onChange={e=>search(e.target.value)}/></label>
        {!others.length&&<p>{tr('No matches')}</p>}
        {others.slice(0,50).map(g=><button key={g.key} className="merge-row" onClick={()=>{
          saveContacts(mergeContacts(contacts,group,g),id);dismiss()
        }}><Portrait group={g} size={32}/><span><b>{g.name}</b><small>{g.addresses.join(' · ')}</small></span><ChevronRight size={15}/></button>)}
      </>:<>
        <div className="contact-name">
          <Field label={tr('Display name')}><input value={name} maxLength={48} onChange={e=>rename(e.target.value)}/></Field>
          <Button tone="soft" disabled={!label||label===group.name} onClick={()=>{
            saveContacts({links:contacts?.links||{},names:{...contacts?.names,[id]:label}},id);dismiss()
          }}>{tr('Save changes')}</Button>
        </div>
        {group.members.map(({id:a,address,from})=><div className="address-entry" key={a}><span>{a===address?address:from+' · '+address}</span>{group.members.length>1&&
          <Button tone="quiet" onClick={()=>{
            const next=splitContact(contacts,group,a)
            saveContacts(next,contactKey(a,next));dismiss()
          }}>{tr('Keep separate')}</Button>}</div>)}
      </>}
    </section>:<p>{tr('No matches')}</p>}
    <footer className="sheet-foot"><i/>{group&&groups.length>1&&<Button onClick={()=>pick(!merge)}>{tr(merge?'Back':'Merge contacts')}</Button>}</footer>
  </Sheet>
}

type ChatIndex=ReturnType<typeof chatIndex>
function recipientNames(l:Letter,index:ChatIndex){
  const recipients=index.contacts.get(l.id)
  return parties(l).map(address=>{
    const person=recipients?.find(p=>p.addresses.length===1&&p.addresses[0]===address)
    return person?.name||address
  }).join(language()==='en'?', ':'、')
}

function Turn({letter:l,previous,reply,active,group,index}:{
  letter:Letter,previous?:Letter,reply:()=>void,active:boolean,group:Chat,index:ChatIndex
}){
  const topic=index.byLetter.get(l.id)
  const previousTopic=previous&&index.byLetter.get(previous.id)
  const sent=l.folder==='sent'
  const newDay=!previous||new Date(previous.time).toDateString()!==new Date(l.time).toDateString()
  const subject=topic?chatName(topic):subjectOf(l.subject)
  const changed=!isTopic(group)&&(!previous||topic!==previousTopic||(!topic&&subject!==subjectOf(previous.subject)))
  const body=latestText(l.text)
  const brief=!sent&&l.kind!=='otp'&&(l.kind==='newsletter'||body.length>280||
    (l.summary||body.length>140)&&body.length>summaryOf(l).length+45)
  const keyInfo=brief&&l.summary&&l.extra&&!l.summary.includes(l.extra)?l.extra:undefined
  const address=turnAddress(l)
  const continued=!changed&&sameSpeaker(l,previous)
  const [expanded,toggle]=useState(false)
  const role=address.toLowerCase().split(/[+@]/,1)[0]
  const direct=group.addresses.length===1&&address.trim().toLowerCase()===group.addresses[0]
  const recipient=sent?recipientNames(l,index):''
  const name=sent?tr('To {0}',recipient):role==='support'?tr('Customer support'):role==='billing'?tr('Billing'):
    role==='security'?tr('Account security'):l.from&&l.from!==l.address&&l.from!==group.name?l.from:address
  const disclose=sent?recipient!==address:name!==address
  const stamp=formatTime(l.time,{year:'numeric',month:'short',day:'numeric',weekday:'short'})
  return <>
    {(newDay||changed)&&<div className="turn-break">
      {newDay&&<time>{stamp}</time>}
      {changed&&subject&&(topic?<button type="button" className="turn-topic" aria-label={tr('View discussion about {0}',subject)}
        onClick={()=>view({inboxMode:'topics',chat:l.id,anchor:l.id,chatOrigin:group.key})}><span>{subject}</span><small>{qty(topic.letters.length,'message')}</small><ChevronRight size={13}/></button>:<span>{subject}</span>)}
    </div>}
    <article className={'turn'+(sent?' mine':'')+(continued?' continued':'')} data-letter={l.id} data-highlight={active} aria-label={address}>
      {!sent&&(continued?<span className="turn-indent"/>:<Avatar l={l} size={34}/>)}
      <div className="turn-body">
        <div className="turn-caption">
          {!continued&&<>
            {!direct&&(disclose?<button type="button" className="turn-sender" title={address} aria-expanded={expanded} aria-label={name+' · '+address}
                onClick={()=>toggle(!expanded)}>{expanded?address:name}</button>:<span title={address}>{name}</span>)}
            <MailboxLabel mail={l}/>
          </>}
          <time title={address}>{clock(l.time)}</time>
        </div>
        <div className="turn-main">
          <button className="bubble" onClick={()=>openLetter(l)} title={tr('View email')}>
            {brief&&<b>{tr(l.kind==='newsletter'?'Briefing':l.summary?'Summary':'Key points')}</b>}
            <span dir="auto">{brief?summaryOf(l):body||l.text||tr('(No text)')}</span>
            {keyInfo&&<small>{keyInfo}</small>}
            {!!l.files?.length&&<small><Paperclip size={14}/>{l.files.join(' · ')}</small>}
            {(brief||body.length>600||l.remote?.limited)&&<em>{tr('View email')}<ChevronRight size={13}/></em>}
          </button>
          <IconButton label={tr('Reply to this message')} onClick={reply}><Reply size={16} trigger="parent"/></IconButton>
        </div>
      </div>
    </article>
  </>
}

function TopicHeader({topic,returnTo}:{topic:Topic,returnTo:(p:Conversation)=>void}){
  const people=topic.people
  return <>
    <div className="chat-person">
      {chatPortrait(topic,38)}
      <span><b title={chatName(topic)}>{chatName(topic)}</b>
        <small title={participants(topic)}>{participants(topic)} · {qty(topic.letters.length,'message')}</small></span>
    </div>
    {people.length===1?<button type="button" className="topic-history" onClick={()=>returnTo(people[0])}>{tr('Open chat')}</button>:
      <Options label={tr('Open chat')} trigger={<button type="button" className="topic-history">{tr('Open chat')}<ChevronRight size={13}/></button>}
        items={people.map(p=>({name:people.some(other=>other!==p&&other.name===p.name)?p.name+' · '+p.primary.address:p.name,
          icon:<Portrait group={p} size={24}/>,run:()=>returnTo(p)}))}/>}
  </>
}

function Transcript({group,opened,index,account}:{group:Chat,opened:boolean,index:ChatIndex,account?:string}){
  const {letters}=group
  const {drafts}=useInbox()
  const {anchor,chatOrigin,chat,fromList}=useView()
  const inTopic=isTopic(group)
  const latest=letters.at(-1)!
  // Navigation highlights a message. Only a reply action or an existing draft
  // should change the recipient of the editor at the bottom.
  const [selected,select]=useState<string|undefined>(()=>drafts.find(d=>d.parent&&letters.some(l=>l.id===d.parent))?.parent)
  const [version,reset]=useState(0)
  const [limit,more]=useState(60)
  const [after,extend]=useState(0)
  const list=useRef<HTMLDivElement>(null)
  const frame=useRef({width:0,height:0})
  const input=useRef<HTMLDivElement>(null)
  const past=useRef<{height:number,top:number}>(undefined)
  const follow=useRef(true)
  const parent=letters.find(l=>l.id===selected)||latest
  const draft=drafts.find(d=>d.parent===parent.id)
  const target=chatTarget(parent,group,draft)
  const at=anchor?letters.findIndex(l=>l.id===anchor):-1
  // Searching years back should not mount the entire intervening history.
  const center=at<0?letters.length:Math.min(letters.length,at+30)
  const begin=Math.max(0,center-limit)
  const end=Math.min(letters.length,center+after)
  const visible=letters.slice(begin,end)
  const [unseen,notify]=useState(false)
  const seen=useRef(new Set<string>())
  useEffect(()=>{
    const root=list.current
    if(!opened||!root||!group.unread)return
    const unread=new Set(letters.slice(begin,end).filter(l=>l.folder!=='sent'&&!l.read&&!seen.current.has(l.id)).map(l=>l.id))
    if(!unread.size)return
    // Only an explicitly opened, visible message counts as read. Search and
    // the default desktop preview must not clear the entire sender history.
    const observer=new IntersectionObserver(entries=>{
      if(document.hidden||useView.getState().overlay)return
      const ids:string[]=[]
      for(const entry of entries){
        const id=(entry.target as HTMLElement).dataset.letter
        if(id&&unread.has(id)&&entry.isIntersecting&&entry.intersectionRatio>=.25){
          ids.push(id);unread.delete(id);seen.current.add(id)
          observer.unobserve(entry.target)
        }
      }
      if(ids.length)updateLetters(ids,{read:true})
    },{root,threshold:.25})
    for(const el of root.querySelectorAll<HTMLElement>('[data-letter]'))if(unread.has(el.dataset.letter!))observer.observe(el)
    return ()=>observer.disconnect()
  },[opened,letters,group.unread,begin,end])
  function bottom(){
    const el=list.current
    if(el)el.scrollTop=el.scrollHeight
    follow.current=true;notify(false)
  }
  function jumpToLatest(){
    view({anchor:undefined})
    bottom()
  }
  useLayoutEffect(()=>{
    const el=list.current
    if(!el)return
    const resize=new ResizeObserver(()=>{
      frame.current={width:el.clientWidth,height:el.clientHeight}
      if(follow.current&&!anchor&&!past.current)el.scrollTop=el.scrollHeight
    })
    resize.observe(el)
    if(el.firstElementChild)resize.observe(el.firstElementChild)
    return ()=>resize.disconnect()
  },[anchor])
  useLayoutEffect(()=>{
    const el=list.current
    if(!el)return
    more(60);extend(0)
    if(anchor){
      const target=Array.from(el.querySelectorAll<HTMLElement>('[data-letter]')).find(node=>node.dataset.letter===anchor)
      target?.scrollIntoView({block:'center'})
      follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<60
    }else bottom()
  },[anchor])
  useLayoutEffect(()=>{
    const el=list.current
    if(!el)return
    if(past.current){
      el.scrollTop=past.current.top+el.scrollHeight-past.current.height
      past.current=undefined
    }
  },[begin])
  const prev=useRef(latest.id)
  useLayoutEffect(()=>{
    if(prev.current===latest.id)return
    const writing=drafts.some(d=>d.parent===parent.id||d.parent===prev.current)
    prev.current=latest.id
    if(latest.folder==='sent'&&!writing){
      select(undefined);view({anchor:undefined});bottom()
    }else if(follow.current&&!anchor)bottom()
    else notify(true)
  },[latest.id,latest.folder,anchor,drafts,parent.id])
  function answer(l:Letter){
    const found=drafts.find(d=>d.parent===l.id)
    if(!chatTarget(l,group,found)){
      show({type:'compose',draft:found||makeDraft(l)})
      return
    }
    select(l.id)
    requestAnimationFrame(()=>input.current?.querySelector('textarea')?.focus({preventScroll:true}))
  }
  function finish(){
    select(undefined);reset(n=>n+1)
  }
  const automatic=/^(?:no[-_.]?reply|do[-_.]?not[-_.]?reply)(?:[+@._-])/i.test(parent.replyTo||parent.address)&&parent.folder!=='sent'
  function returnTo(person:Conversation){
    const origin=anchor||chat
    const back=origin&&person.letters.some(l=>l.id===origin)?origin:person.letters.findLast(l=>index.byLetter.get(l.id)===group)?.id
    view({inboxMode:'people',chatOrigin:undefined,chat:person.key,anchor:back})
  }
  const origin=inTopic&&group.people.find(p=>p.key===chatOrigin)
  return <section className="transcript" aria-label={tr(inTopic?'Topics':'Chat history')}>
    <header className="chat-header">
      <IconButton className={fromList?'chat-back back-to-list':'chat-back'}
        label={origin?tr('Back to {0}',origin.name):fromList?tr('Back to list'):tr('Back to inbox')}
        onClick={()=>origin?returnTo(origin):fromList?backToList():view({chat:undefined,chatOrigin:undefined,anchor:undefined})}>
        <ArrowLeft size={20}/>
      </IconButton>
      {inTopic?<TopicHeader topic={group} returnTo={returnTo}/>:<>
      <button className="chat-person" onClick={()=>show({type:'contact',id:group.key})}>
        <Portrait group={group} size={38}/>
        <span><b>{group.name}</b><small>{group.addresses.length>1?tr('{0} addresses',group.addresses.length):group.addresses[0]} · {qty(letters.length,'message')}</small></span>
      </button>
      <IconButton label={tr('Contact details')} onClick={()=>show({type:'contact',id:group.key})}><Info size={19}/></IconButton>
      </>}
    </header>
    <div className="turns" ref={list} onScroll={e=>{
      const el=e.currentTarget
      // A browser can dispatch a pending scroll before the new dimensions
      // reach ResizeObserver. That should not cancel bottom-following.
      if(frame.current.width!==el.clientWidth||frame.current.height!==el.clientHeight)return
      follow.current=el.scrollHeight-el.clientHeight-el.scrollTop<60
      if(follow.current&&unseen)notify(false)
    }}>
      <div className="turn-records">
        {begin===0?<HistoryControl earlier account={account}/>:<Button className="earlier-turns" tone="quiet" onClick={()=>{
          const el=list.current!
          past.current={height:el.scrollHeight,top:el.scrollTop}
          more(n=>n+60)
        }}>{tr('Load earlier messages')}</Button>}
        {visible.map((l,i)=><Turn key={l.id} letter={l} previous={visible[i-1]} reply={()=>answer(l)} active={l.id===(selected||anchor)}
          group={group} index={index}/>)}
        {end<letters.length&&<Button className="earlier-turns" tone="quiet" onClick={()=>extend(n=>n+60)}>{tr('Load more')}</Button>}
      </div>
    </div>
    {(unseen||end<letters.length)&&<Button tone="soft" className="new-turns" onClick={jumpToLatest}>{tr(unseen?'New messages':'Jump to latest')}</Button>}
    <div className="chat-input" ref={input} onFocusCapture={()=>{
      if(!opened)view({chat:inTopic?letters[0].id:group.key})
    }}>
      {selected&&parent.id!==latest.id&&<div className="reply-context"><Reply size={14}/><span>{latestText(parent.text).slice(0,100)||parent.subject}</span>
        <IconButton label={tr('Close reply')} onClick={()=>{select(undefined);jumpToLatest()}}><X size={15}/></IconButton></div>}
      {target?<div onInput={()=>{if(!selected)select(parent.id)}}><ChatReply key={parent.id+'-'+version} l={parent} done={finish}/></div>:
        <div className="review-destination"><span>{automatic?tr('Sender does not accept replies at this address.'):tr('To {0}',draft?.to||makeDraft(parent).to||parent.cc||'')}</span>
          <Button onClick={()=>answer(parent)}>{tr('Review recipients')}</Button></div>}
    </div>
  </section>
}

export function InboxPage(){
  const scope=useMailScope()
  const classic=useView(s=>s.inboxMode==='list')
  return classic?<MailList scope={scope}/>:<ConversationInbox scope={scope}/>
}

function ConversationInbox({scope}:{scope:MailScope}){
  const {letters,contacts,drafts}=useInbox()
  const {chat,inboxMode,chatOrigin,now}=useView()
  const {accounts,status}=useMail()
  const demo=useDemo()
  const multiple=!demo&&accounts.length>1
  const {mailbox,pickAccount,query,setQuery,filter,setFilter,wide}=scope
  const account=multiple&&accounts.some(a=>a.id===mailbox)?mailbox:undefined
  const box=useMemo(()=>makeInbox(letters,contacts,account),[letters,contacts,account])
  const {index}=box
  const {people,byLetter}=index
  const [limit,more]=useState(50)
  const [preferred,prefer]=useState<string>()
  const draftsByParent=useMemo(()=>new Map(drafts.filter(d=>d.parent).map(d=>[d.parent,d])),[drafts])
  const trimmed=query.trim()
  const topic=chat&&inboxMode==='topics'?byLetter.get(chat):undefined
  // An archived thread may still be open from a person's history. Once its
  // last inbox message is archived in Topics, release the stale selection.
  const focus=topic&&(chatOrigin||topic.letters.some(l=>l.folder==='inbox'))?topic:undefined
  const inHistory=!!focus&&!!chatOrigin&&!focus.letters.some(l=>l.folder==='inbox')
  const byPerson=inboxMode==='people'||inHistory
  const results=useMemo(()=>byPerson?[]:inboxResults(box,trimmed,filter,now),[byPerson,box,trimmed,filter,now])
  const contactsFound=useMemo(()=>!byPerson?[]:people.flatMap(group=>{
    if(!trimmed||hasName(group,trimmed))return [{group,hit:undefined as Letter|undefined}]
    const hit=group.letters.findLast(l=>matchMail(l,trimmed))
    return hit?[{group,hit}]:[]
  }),[byPerson,people,trimmed])
  const chosenPerson=byPerson?people.find(g=>g.key===(inHistory?chatOrigin:chat)):undefined
  const choice=chat&&!byPerson?box.byId.get(chat):undefined
  const picked=choice?.folder==='inbox'?choice:undefined
  const person=chosenPerson||byPerson&&wide&&(!trimmed&&people.find(p=>p.key===preferred)||contactsFound[0]?.group)
  const preview=wide&&!byPerson&&!picked&&!focus&&results[0]
  const current=focus||person||preview&&preview.row.discussion
  const single=!current&&(picked||preview&&preview.letter)
  const count=byPerson?contactsFound.length:results.length
  const busy=!demo&&accounts.some(a=>(!account||account===a.id)&&status[a.id]?.busy)
  const activeFilter=!byPerson&&filter!=='all'
  const filtered=!!trimmed||activeFilter||!!account
  function list(mode:boolean){
    more(50)
    view({inboxMode:mode?'people':'topics',chat:undefined,chatOrigin:undefined,anchor:undefined,fromList:undefined})
  }
  function switchMode(mode:InboxMode){
    more(50)
    if(mode==='list'&&filter==='discussion')setFilter('all')
    if(mode==='people'){
      const latest=current&&current.letters.at(-1)||single
      prefer(chatOrigin||latest&&index.contacts.get(latest.id)?.[0]?.key||undefined)
    }else prefer(undefined)
  }
  function reset(){
    pickAccount(undefined);setFilter('all');setQuery('');prefer(undefined);list(byPerson)
  }
  return <div className="chats-page inbox-page" data-open={!!(current||single)}>
    <div className="chat-list">
      <MobileTop/>
      <InboxHeading active={byPerson?'people':'topics'} beforeChange={switchMode}>
        <HistoryControl account={account}/>
      </InboxHeading>
      <InboxTools mode={byPerson?'people':'topics'} scope={scope} incoming={box.incoming} multiple={multiple}
        account={account} onChange={()=>{prefer(undefined);list(byPerson)}}/>
      <div className="chat-people" key={byPerson?'people':'inbox'}>
        {byPerson?contactsFound.slice(0,limit).map(({group,hit})=>{
          const l=hit||group.letters.at(-1)!
          const draft=hit?undefined:draftsByParent.get(l.id)||
            (draftsByParent.size?draftsByParent.get(group.letters.findLast(m=>draftsByParent.has(m.id))?.id):undefined)
          return <button type="button" key={group.key} className="chat-row" aria-current={person&&person.key===group.key?'true':undefined}
            onClick={()=>view({inboxMode:'people',chat:group.key,anchor:hit?.id,chatOrigin:undefined,fromList:undefined})}>
            {chatPortrait(group,42)}
            <span className="chat-excerpt"><b>{group.name}</b><time>{timeLabel(l.time,now)}</time>
              <span>{draft?<><strong>{tr('Drafts')} · </strong>{draft.text}</>:<>{l.folder==='sent'&&<>{tr('Me')} · </>}{summaryOf(l)}</>}</span>
              {group.unread>0&&<i aria-label={tr('{0} unread',group.unread)}>{group.unread}</i>}
            </span>
          </button>
        }):results.slice(0,limit).map(entry=><InboxLine key={entry.row.key} {...entry}
          active={!!(current&&current===entry.row.discussion||single&&single.id===entry.letter.id)} account={account} query={trimmed}/>)}
        {count>limit&&<Button className="show-more" onClick={()=>more(n=>n+50)}>{tr('Load more')}</Button>}
        {!count&&<Empty icon={<Chats size={42} color="#48ac98"/>} title={tr(filtered?'No matches':busy?'Syncing…':byPerson?'No conversations yet':'Your inbox is empty')}
          text={tr(filtered?'Try another keyword or clear your filters.':byPerson?'Messages with an email address will appear here.':'New messages will appear here.')}>
          {filtered?<Button onClick={reset}>{tr('Clear filters')}</Button>:!demo&&!accounts.length&&
            (window.breeze?.mail?<Button tone="main" onClick={()=>show({type:'mailSetup'})}>{tr('Add account')}</Button>:<Button tone="main" onClick={()=>show({type:'import'})}>{tr('Import mail')}</Button>)}
        </Empty>}
        {count<=limit&&<HistoryControl earlier account={account}/>}
      </div>
    </div>
    {current?<Transcript key={focus?'topic:'+chat:current.key} group={current} opened={!!(focus||chosenPerson)} index={index} account={account}/>:
      single?<MailReader key={single.id} letter={single} embedded/>:null}
  </div>
}
