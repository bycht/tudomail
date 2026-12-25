import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { tr, qty, formatTime } from './i18n.ts'
import { clock, makeDraft, matchMail, timeLabel, type Letter } from './model.ts'
import { chatTarget, contactKey, conversations, mergeContacts, splitContact, type Conversation } from './contacts.ts'
import { latestText, summaryOf } from './brief.ts'
import { Avatar, Button, Empty, Field, IconButton, Sheet } from './ui.tsx'
import { ArrowLeft, Chats, ChevronRight, Info, Paperclip, Reply, Search, X } from './icons.ts'
import { dismiss, openLetter, saveContacts, show, updateLetters, useInbox, useView, view } from './store.ts'
import { MobileTop } from './sidebar.tsx'
import { ChatReply } from './compose.tsx'
import { MailboxLabel } from './mailboxLabel.tsx'
import { HistoryControl } from './history.tsx'

const hasName=(g:Conversation,q:string)=>[g.name,...g.addresses].some(v=>v.toLowerCase().includes(q.toLowerCase()))
function Portrait({group,size=40}:{group:Conversation,size?:number}){
  return <Avatar l={{from:group.name,stamp:group.stamp,address:group.addresses[0]}} size={size}/>
}

export function ContactDetails({id}:{id:string}){
  const {letters,contacts}=useInbox()
  const groups=useMemo(()=>conversations(letters,contacts),[letters,contacts])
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
        {group.addresses.map(a=><div className="address-entry" key={a}><span>{a}</span>{group.addresses.length>1&&
          <Button tone="quiet" onClick={()=>{
            const next=splitContact(contacts,group,a)
            saveContacts(next,contactKey(a,next));dismiss()
          }}>{tr('Keep separate')}</Button>}</div>)}
      </>}
    </section>:<p>{tr('No matches')}</p>}
    <footer className="sheet-foot"><i/>{group&&groups.length>1&&<Button onClick={()=>pick(!merge)}>{tr(merge?'Back':'Merge contacts')}</Button>}</footer>
  </Sheet>
}

const subjectOf=(s:string)=>s.replace(/^(?:(?:re|回复|答复|返信)\s*[:：]\s*)+/i,'').trim()
function Turn({letter:l,previous,reply,active}:{letter:Letter,previous?:Letter,reply:()=>void,active:boolean}){
  const sent=l.folder==='sent'
  const newDay=!previous||new Date(previous.time).toDateString()!==new Date(l.time).toDateString()
  const subject=subjectOf(l.subject)
  const changed=!previous||subject!==subjectOf(previous.subject)
  const body=latestText(l.text)
  const brief=!sent&&l.kind!=='otp'&&(l.kind==='newsletter'||body.length>280||
    (l.summary||body.length>140)&&body.length>summaryOf(l).length+45)
  const keyInfo=brief&&l.summary&&l.extra&&!l.summary.includes(l.extra)?l.extra:undefined
  const address=sent?[l.to,l.cc].filter(Boolean).join(', '):l.address
  const stamp=formatTime(l.time,{year:'numeric',month:'short',day:'numeric',weekday:'short'})
  return <>
    {(newDay||changed)&&<div className="turn-break">
      {newDay&&<time>{stamp}</time>}{changed&&subject&&<span>{subject}</span>}
    </div>}
    <article className={'turn'+(sent?' mine':'')} data-letter={l.id} data-highlight={active}>
      {!sent&&<Avatar l={l} size={34}/>}
      <div className="turn-body">
        <div className="turn-caption">
          <span title={address}>{sent?tr('To {0}',address):address}</span>
          <MailboxLabel mail={l}/><time>{clock(l.time)}</time>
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

function Transcript({group,opened}:{group:Conversation,opened:boolean}){
  const {letters}=group
  const {drafts}=useInbox()
  const anchor=useView(s=>s.anchor)
  const latest=letters.at(-1)!
  const [selected,select]=useState<string|undefined>(()=>anchor||drafts.find(d=>d.parent&&letters.some(l=>l.id===d.parent))?.parent)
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
      select(anchor)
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
  return <section className="transcript" aria-label={tr('Chat history')}>
    <header className="chat-header">
      <IconButton className="chat-back" label={tr('Back to chats')} onClick={()=>view({chat:undefined,anchor:undefined})}><ArrowLeft size={20}/></IconButton>
      <button className="chat-person" onClick={()=>show({type:'contact',id:group.key})}>
        <Portrait group={group} size={38}/>
        <span><b>{group.name}</b><small>{group.addresses.length>1?tr('{0} addresses',group.addresses.length):group.addresses[0]} · {qty(letters.length,'message')}</small></span>
      </button>
      <IconButton label={tr('Contact details')} onClick={()=>show({type:'contact',id:group.key})}><Info size={19}/></IconButton>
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
        {begin===0?<HistoryControl earlier/>:<Button className="earlier-turns" tone="quiet" onClick={()=>{
          const el=list.current!
          past.current={height:el.scrollHeight,top:el.scrollTop}
          more(n=>n+60)
        }}>{tr('Load earlier messages')}</Button>}
        {visible.map((l,i)=><Turn key={l.id} letter={l} previous={visible[i-1]} reply={()=>answer(l)} active={l.id===selected}/>)}
        {end<letters.length&&<Button className="earlier-turns" tone="quiet" onClick={()=>extend(n=>n+60)}>{tr('Load more')}</Button>}
      </div>
    </div>
    {(unseen||end<letters.length)&&<Button tone="soft" className="new-turns" onClick={jumpToLatest}>{tr(unseen?'New messages':'Jump to latest')}</Button>}
    <div className="chat-input" ref={input}>
      {selected&&parent.id!==latest.id&&<div className="reply-context"><Reply size={14}/><span>{parent.subject}</span>
        <IconButton label={tr('Close reply')} onClick={()=>{select(undefined);jumpToLatest()}}><X size={15}/></IconButton></div>}
      {target?<div onInput={()=>{if(!selected)select(parent.id)}}><ChatReply key={parent.id+'-'+version} l={parent} done={finish}/></div>:
        <div className="review-destination"><span>{automatic?tr('Sender does not accept replies at this address.'):tr('To {0}',draft?.to||makeDraft(parent).to||parent.cc||'')}</span>
          <Button onClick={()=>answer(parent)}>{tr('Review recipients')}</Button></div>}
    </div>
  </section>
}

export function ChatsPage(){
  const {letters,contacts,drafts}=useInbox()
  const {chat,now}=useView()
  const groups=useMemo(()=>conversations(letters,contacts),[letters,contacts])
  const [query,setQuery]=useState('')
  const [opened,setOpened]=useState<string>()
  const draftsByParent=useMemo(()=>new Map(drafts.filter(d=>d.parent).map(d=>[d.parent,d])),[drafts])
  const [limit,more]=useState(60)
  const trimmed=query.trim()
  const results=useMemo(()=>groups.flatMap(group=>{
    if(!trimmed||hasName(group,trimmed))return [{group,hit:undefined as Letter|undefined}]
    const hit=group.letters.findLast(l=>matchMail(l,trimmed))
    return hit?[{group,hit}]:[]
  }),[groups,trimmed])
  const current=groups.find(g=>g.key===chat)
  const [wide,resize]=useState(()=>window.innerWidth>760)
  useEffect(()=>{
    const media=window.matchMedia('(min-width:761px)')
    const change=()=>resize(media.matches)
    media.addEventListener('change',change)
    return ()=>media.removeEventListener('change',change)
  },[])
  useEffect(()=>{
    if(wide&&!current&&groups.length){
      const first=groups.find(g=>g.letters.some(l=>l.folder==='sent')&&g.letters.some(l=>l.folder!=='sent'))||groups[0]
      view({chat:first.key,anchor:undefined})
    }
  },[wide,current,groups])
  function choose(group:Conversation,hit?:Letter){
    setOpened(group.key)
    view({chat:group.key,anchor:hit?.id})
  }
  return <div className="chats-page" data-open={!!current}>
    <div className="chat-list">
      <MobileTop/>
      <header><h1>{tr('Chats')}</h1><HistoryControl/></header>
      <label className="quick-find"><Search size={17}/><input value={query} aria-label={tr('Search people, organizations or mail')} placeholder={tr('Search people, organizations or mail')}
        onChange={e=>{setQuery(e.target.value);more(60)}} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>
        {query&&<IconButton label={tr('Clear search')} onClick={()=>setQuery('')}><X size={15}/></IconButton>}
      </label>
      <div className="chat-people">
        {results.slice(0,limit).map(({group,hit})=>{
          const l=hit||group.letters.at(-1)!
          const draft=hit?undefined:draftsByParent.get(l.id)||
            (draftsByParent.size?draftsByParent.get(group.letters.findLast(m=>draftsByParent.has(m.id))?.id):undefined)
          return <button type="button" key={group.key} className="chat-row" aria-current={current?.key===group.key?'true':undefined} onClick={()=>choose(group,hit)}>
            <Portrait group={group} size={42}/>
            <span className="chat-excerpt"><b>{group.name}</b><time>{timeLabel(l.time,now)}</time>
              <span>{draft?<><strong>{tr('Drafts')} · </strong>{draft.text}</>:<>{l.folder==='sent'&&<>{tr('Me')} · </>}{summaryOf(l)}</>}</span>
              {group.unread>0&&<i aria-label={tr('{0} unread',group.unread)}>{group.unread}</i>}
            </span>
          </button>
        })}
        {results.length>limit&&<Button className="show-more" onClick={()=>more(n=>n+60)}>{tr('Load more')}</Button>}
        {!results.length&&<Empty icon={<Chats size={42} color="#48ac98"/>} title={tr(trimmed?'No matches':'No conversations yet')}
          text={tr(trimmed?'Try another keyword or clear your filters.':'Messages with an email address will appear here.')}/>}
        <HistoryControl earlier/>
      </div>
    </div>
    {current&&<Transcript key={current.key} group={current} opened={opened===current.key}/>}
  </div>
}
