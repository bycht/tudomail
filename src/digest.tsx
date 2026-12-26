import { useMemo, useState } from 'react'
import { briefings, summaryOf } from './brief.ts'
import { qty, tr } from './i18n.ts'
import { inBriefing, matchMail, timeLabel, type Letter } from './model.ts'
import { openLetter, show, updateLetters, useInbox, useView } from './store.ts'
import { Button, Empty, IconButton } from './ui.tsx'
import { CheckCheck, ChevronRight, LayersIcon, Search, X } from './icons.ts'
import { MailboxLabel } from './mailboxLabel.tsx'
import { mailIdentity, IssueSender } from './profiles/MailIdentity.tsx'
import { MobileTop } from './sidebar.tsx'
import { useTranslatedLetter } from './translation.ts'
import { ReadExcerpt } from './readTranslation.tsx'

type Group=ReturnType<typeof briefings>[number]

function Issue({letter:l,showSender}:{letter:Letter,showSender:boolean}){
  const now=useView(s=>s.now)
  const {letter,ref}=useTranslatedLetter(l)
  const summary=summaryOf(letter)
  const label=tr('Read {0}',letter.subject)
  return <button type="button" ref={ref} className="issue" aria-label={l.read?label:tr('Unread')+' · '+label} onClick={()=>openLetter(l)}>
    <span><b>{showSender&&<IssueSender mail={l}/>}{summary}</b>{summary!==letter.subject&&<small>{letter.subject}</small>}</span>
    <time>{!l.read&&<i className="issue-unread"/>}{timeLabel(l.time,now)}</time><ChevronRight size={15}/>
  </button>
}

function Publication({group}:{group:Group}){
  const {latest,messages,unread,highlights}=group
  const sender=mailIdentity(useInbox(),latest,35,{batch:messages})
  const earlier=highlights[1]&&messages.slice(1,5).find(l=>summaryOf(l)===highlights[1])
  const [limit,more]=useState(4)
  return <article className="publication">
    <header>
      {sender.avatar}
      <div><h2>{sender.name}<MailboxLabel mail={latest}/></h2>
        <small>{latest.listId||latest.address}</small></div>
      {unread>0&&<i aria-label={tr('{0} unread',unread)}>{tr('{0} unread',unread)}</i>}
    </header>
    <Issue letter={latest} showSender={!sender.grouped}/>
    {messages.length>1&&<details>
      <summary><span>{unread>Number(!latest.read)&&<i className="issue-unread"/>}{tr('Earlier issues')} · {messages.length-1}</span>
        {earlier&&<small><ReadExcerpt l={earlier}/></small>}
      </summary>
      {messages.slice(1,limit).map(l=><Issue key={l.id} letter={l} showSender={!sender.grouped}/>)}
      {messages.length>limit&&<Button tone="quiet" onClick={()=>more(limit+20)}>{tr('Load more')}</Button>}
    </details>}
  </article>
}

export function DigestPage(){
  const {letters}=useInbox()
  const [query,setQuery]=useState('')
  const [limit,more]=useState(24)
  const all=useMemo(()=>letters.filter(l=>inBriefing(l)&&(l.folder==='inbox'||l.folder==='archive')),[letters])
  const list=useMemo(()=>all.filter(l=>matchMail(l,query)||l.listId?.toLowerCase().includes(query.toLowerCase())),[all,query])
  const groups=useMemo(()=>briefings(list),[list])
  const unread=list.filter(l=>!l.read)
  return <div className="mail-page digest-page">
    <MobileTop/>
    <div className="core">
      <header className="folder-title">
        <LayersIcon size={36} color="#9068ed"/><h1>{tr('Briefing')}</h1><span>{all.length}</span><i/>
        {!!all.length&&<Button onClick={()=>show({type:'subscriptions',ids:all.map(l=>l.id)})}>{tr('Manage subscriptions')}</Button>}
      </header>
      <div className="mail-tools">
        <label className="quick-find"><Search size={18}/>
          <input aria-label={tr('Search newsletters')} placeholder={tr('Search newsletters')} value={query}
            onChange={e=>{setQuery(e.target.value);more(24)}} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>
          {query&&<IconButton label={tr('Clear search')} onClick={()=>setQuery('')}><X size={15}/></IconButton>}
        </label>
        {!!unread.length&&<Button tone="quiet" onClick={()=>updateLetters(unread.map(l=>l.id),{read:true},tr('Briefing marked as read'))}>
          <CheckCheck size={16}/>{tr('Mark briefing as read')}
        </Button>}
      </div>
      {groups.length?<><div className="publications">
        {groups.slice(0,limit).map(group=><Publication key={group.key} group={group}/>)}
      </div>{groups.length>limit&&<Button className="show-more" onClick={()=>more(limit+24)}>{tr('Load more')}</Button>}</>:
        <Empty icon={<LayersIcon size={48} color="#9068ed"/>} title={tr(query?'No matches':'No newsletters yet')}
          text={tr(query?'Try another keyword or clear your filters.':'Your next newsletters will appear here.')}/>}
      <footer className="feed-foot">{qty(groups.length,'subscription')} · {qty(list.length,'message')}</footer>
    </div>
  </div>
}
