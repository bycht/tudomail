import { tr, qty } from './i18n.ts'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { sections, kinds, folderItems, matchMail, matchingFile, searchMail, getPhase, timeLabel, dateLabel, clock, makeDraft } from './model.ts'
import { expiredCode, versions } from './versions.ts'
import type { Draft, Letter, Kind, Section } from './model.ts'
import { view, go, openLetter, updateLetters, useDemo, useInbox, useView, dropDraft, saveDraft, show, move, restore, dismiss, removeForever, finish } from './store.ts'
import { Button, Empty, IconButton, Options, Sheet } from './ui.tsx'
import type { Choice } from './ui.tsx'
import { StarButton, ActionButtons } from './actions.tsx'
import { ActionTools } from './actionTools.tsx'
import { CardParts } from './cardParts.tsx'
import { ReaderUnsubscribe } from './subscriptions.tsx'
import { LiveTool } from './live/LiveTool.tsx'
import { summaryOf } from './brief.ts'
import { useTranslatedLetter } from './translation.ts'
import { ReadSubject, useReadingView } from './readTranslation.tsx'
import { MessageBody } from './messageBody.tsx'
import { ReaderResize } from './readerResize.tsx'
import { plainPreview } from './plainLinks.ts'
import { parties } from './contacts.ts'
import { chatIndex } from './topics.ts'
import { openChat } from './store.ts'
import { HistoryControl } from './history.tsx'
import { matchesFilter } from './inboxView.ts'
import { InboxTools, InboxHeading, InboxModes, useMailScope, type MailScope } from './inboxModes.tsx'
import { LayersIcon, MessagesSquare, Sparkles } from './icons.ts'
import { MailboxFilter,MailboxLabel } from './mailboxLabel.tsx'
import { mailIdentity } from './profiles/MailIdentity.tsx'
import { deliveredTo } from './identities.ts'
import { FollowUpStatus,SentReminder } from './followUpControls.tsx'
import { MobileTop, compose } from './sidebar.tsx'
import { mailProblem, refreshMail, useMail } from './sync.ts'
import { ArrowLeft, Download, RotateCcw, Spinner, ArrowDown, ArrowUp, Archive, Trash, Reply, CornerDownLeft, Clock, Paperclip, MailOpen, MailUnread, Check, CheckCheck, Search, Inbox, OpenMail, ImportIcon, SquarePen, Undo, X, Tray, GoldStar, DraftIcon, Plane, BoxIcon, Bin, More, Star, ChevronRight, FindIcon, Sliders, CircleCheck } from './icons.ts'

function toggleRead(l:Letter){
  updateLetters([l.id],{read:!l.read},l.read?tr('Marked as unread'):tr('Marked as read'))
}
export function RowMenu({l,subject=l.subject}:{l:Letter,subject?:string}){
  const items:Choice[]=[
    {name:l.read?tr('Mark as unread'):tr('Mark as read'),icon:l.read?<MailUnread size={16}/>:<MailOpen size={16}/>,run:()=>toggleRead(l)},
    {name:l.star?tr('Remove star'):tr('Add star'),icon:<Star size={16}/>,run:()=>updateLetters([l.id],{star:!l.star})}
  ]
  if(l.folder==='inbox') items.push({name:tr('Archive'),icon:<Archive size={16}/>,run:()=>move([l.id],'archive')})
  if(l.folder==='archive') items.push({name:tr('Move to Inbox'),icon:<Inbox size={16}/>,run:()=>move([l.id],'inbox')})
  if(l.folder!=='trash')items.push({name:tr('Move to Trash'),icon:<Trash size={16}/>,run:()=>move([l.id],'trash'),danger:true,divider:true})
  else items.push({name:tr('Restore message'),icon:<Undo size={16}/>,run:()=>move([l.id],'restore')})
  return <Options items={items} label={tr('Message options')+' · '+subject} trigger={<button className="icon-btn" data-kubai-trigger=""><More size={17} trigger="parent"/></button>}/>
}
function FolderIcon({section}:{section:Section}){
  const Illustration={today:OpenMail, all:Tray,starred:GoldStar,drafts:DraftIcon,sent:Plane,archive:BoxIcon,trash:Bin,digest:LayersIcon}[section]
  return <Illustration size={37} color={{today:'#4081f2', all:'#3681f3',starred:'#ffb12d',drafts:'#9672e0',sent:'#488df5',archive:'#43ad8e',trash:'#8699b2',digest:'#9468e7'}[section]}/>
}

function DraftLine({d}:{d:Draft}) {
  const now=useView(s=>s.now)
  const pending=useMail(s=>s.sending===d.id)
  return <li className="mail-row draft-line">
    <button disabled={pending} className="mail-hit" onClick={()=>show({type:'compose',draft:d})}>
      <span className="draft-avatar"><SquarePen size={17} trigger="parent"/></span>
      <span className="row-body"><span className="row-author"><b>{d.to||d.cc||d.bcc||tr('No recipient')}</b><MailboxLabel mail={d}/></span>
        <span className="subject-line">{d.subject||tr('(No subject)')}</span><span className="preview-line">{d.text||tr('Empty draft')}</span>
      </span>
      <time>{pending?tr('Sending…'):timeLabel(d.time,now)}</time>
    </button>
    <div className="row-option"><IconButton disabled={pending} label={tr('Delete draft')} onClick={()=>{dropDraft(d.id);toast(tr('Draft deleted'),{action:{label:tr('Undo'),onClick:()=>saveDraft(d)}})}}><Trash size={16} trigger="parent"/></IconButton></div>
  </li>
}
function LetterLine({l,selected,query,updated}:{l:Letter,selected?:string,query:string,updated:boolean}){
  const now=useView(s=>s.now)
  const {letter:display,ref}=useTranslatedLetter(l)
  const file=matchingFile(l,query)
  const inactive=updated||expiredCode(l,now)||l.invitation?.cancelled
  const phase=getPhase(l,now)
  const sent=l.folder==='sent'||l.previous==='sent'
  const person=mailIdentity(useInbox(),l,39,{recipient:sent})
  const summary=plainPreview(summaryOf(display))
  return <li ref={ref} className={clsx('mail-row',!l.read&&'unread')}>
    <button className="mail-hit" onClick={()=>openLetter(l,file?.index)}>
      {person.avatar}
      <span className="row-body">
        <span className="row-author"><b>{person.name}</b>
          <MailboxLabel mail={l} selected={selected}/>
          {sent&&<FollowUpStatus l={l}/>}
          {inactive?<em className="mail-kind complete">{tr(updated?'Superseded':l.invitation?.cancelled?'Cancelled':'Expired')}</em>:l.kind!=='read'&&<em className={'mail-kind '+(phase==='done'?'complete':l.kind)}>
            {tr(phase==='later'?'Snoozed':l.result||kinds[l.kind])}</em>}
          {!!l.files?.length&&<Paperclip size={14}/>}
        </span>
        <span className="subject-line">{file?.name||display.subject}</span>
        {file?<span className="preview-line">{display.subject}</span>:summary!==display.subject?<span className="preview-line">{summary}</span>:!l.text&&!l.bodyHtml&&<span className="preview-line">{l.remote?.limited?tr('Open the original in webmail to read this message.'):tr('(No text)')}</span>}
      </span>
      <time>{timeLabel(l.time,now)}</time>
    </button>
    <div className="row-option"><StarButton l={l}/><RowMenu l={l} subject={display.subject}/></div>
  </li>
}

const blank=()=>({
  digest:[tr('No newsletters yet'),''],
  all:[tr('Your inbox is empty'),tr('Imported messages will appear here.')],
  today:[tr('All caught up'),''],sent:[tr('No sent messages'),tr('Replies and messages sent in the demo appear here.')],
  drafts:[tr('No drafts'),tr('Unfinished messages are saved here automatically.')],starred:[tr('No starred messages'),tr('Star a message to find it here later.')],
  trash:[tr('Trash is empty'),tr('You can restore messages you move here.')],archive:[tr('No archived messages'),tr('Archive messages to keep your inbox clear.')],
})
export function Mailbox(){
  const scope=useMailScope()
  return <MailList scope={scope}/>
}

export function MailList({scope}:{scope:MailScope}){
  const section=useView(s=>s.section)
  const {letters,drafts}=useInbox()
  const demo=useDemo()
  const {mailbox:account,pickAccount,query,setQuery,limit,setLimit,setFilter,top}=scope
  const filter=scope.filter==='discussion'?'all':scope.filter
  useLayoutEffect(()=>{
    if(section!=='all')return
    const workspace=document.querySelector('.workspace')
    if(!workspace)return
    workspace.scrollTop=top.current
    return ()=>{top.current=workspace.scrollTop}
  },[section,top])
  const {accounts,status}=useMail()
  const multiple=!demo&&section==='all'&&accounts.length>1
  const selected=multiple&&accounts.some(a=>a.id===account)?account:undefined
  const [purge,setPurge]=useState(false)
  const now=useView(s=>s.now)
  const isDraft=section==='drafts'
  const all=folderItems(letters,section).filter(l=>!selected||deliveredTo(l,selected))
  const hasUnread=all.some(m=>!m.read)
  const {newer}=versions(letters)
  const source=all.filter(l=>matchMail(l,query)&&matchesFilter(l,filter,now,newer))
  const filtered=drafts.filter(d=>[d.to,d.cc||'',d.bcc||'',d.subject,d.text,...(d.files||[]).map(f=>f.name)].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
  const filterItems=([['all',tr('All messages')],['unread',tr('Unread')],['action',tr('Needs action')],['attachment',tr('Has attachments')]] as const)
  const hasFilter=!!query||filter!=='all'||!!selected
  const length=isDraft?filtered.length:source.length
  const active=accounts.filter(a=>!a.paused&&(!selected||selected===a.id))
  const busy=active.some(a=>status[a.id]?.busy)
  const connected=!demo&&!!accounts.length
  const live=connected&&section==='all'&&active.length>0
  const cursors=useInbox().cursors
  const older=live&&active.some(a=>cursors?.[a.id]?.before)
  const localSent=!demo&&section==='sent'&&!window.breeze?.mail&&!all.length
  const compact=section==='all'&&!scope.wide
  const refresh=live&&<IconButton label={tr('Refresh inbox')} disabled={busy} onClick={()=>void refreshMail(false,false,selected)}>{busy?<Spinner size={16} className="spinner" trigger="none"/>:<RotateCcw size={16} trigger="parent"/>}</IconButton>
  return <div className={clsx('mail-page',compact&&'compact-inbox')}>
    <MobileTop/>
    {compact&&<>
      <InboxHeading active="list">{refresh}</InboxHeading>
      <InboxTools mode="list" scope={scope} incoming={all} account={selected} multiple={multiple} onChange={()=>setLimit(40)}/>
    </>}
    <div className="core">
      {!compact&&<header className={clsx('folder-title',section==='all'&&'list-title')}>
        <FolderIcon section={section}/>
        <h1>{tr(sections[section])}</h1><span>{length}</span>
        {section==='all'&&<InboxModes active="list"/>}
        {section==='sent'&&<HistoryControl sentOnly/>}
        {refresh}<i/>
        {section==='trash'&&all.length>0?
          <Button className="clear-trash" tone="red" onClick={()=>setPurge(true)}><Trash size={15}/>{tr('Empty trash')}</Button>:
          section==='drafts'?<Button tone="main" onClick={compose}><SquarePen size={15}/>{tr('Compose')}</Button>:
            section==='all'&&hasUnread?<Button tone="quiet" onClick={()=>updateLetters(all.filter(l=>!l.read).map(l=>l.id),{read:true},tr('Inbox marked as read'))}><CheckCheck size={16}/>{tr('Mark all as read')}</Button>:null}
      </header>}
      {purge&&<div className="confirm-trash"><p>{tr('Permanently delete {0}? This can’t be undone.',qty(all.length,'message'))}</p>
        <Button onClick={()=>setPurge(false)}>{tr('Cancel')}</Button><Button tone="danger" onClick={()=>{removeForever(all.map(l=>l.id));setPurge(false)}}>{tr('Delete forever')}</Button></div>}
      {!localSent&&!compact&&<div className={clsx('mail-tools',multiple&&'multiple')}>
        <label className="quick-find"><Search size={18} strokeWidth={1.8}/><input type="text" aria-label={tr('Search {0}',tr(sections[section]))} value={query} placeholder={tr('Search {0}',tr(sections[section]))} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>
          {query&&<IconButton label={tr('Clear search')} onClick={()=>setQuery('')}><X size={16}/></IconButton>}</label>
        {multiple&&<MailboxFilter active={selected} choose={id=>{pickAccount(id);setLimit(40)}}/>}
        {!isDraft&&<Options label={tr('Filter mail')+' · '+filterItems.find(([id])=>filter===id)?.[1]} items={filterItems.map(([id,name])=>({name,checked:filter===id,run:()=>setFilter(id)}))}
          trigger={<button data-kubai-trigger="" className="btn line"><Sliders size={16} trigger="parent"/>{filterItems.find(([id])=>filter===id)?.[1]}</button>}/>}
      </div>}
      {length?<><ul className="mail-list">{isDraft?filtered.slice(0,limit).map(d=><DraftLine key={d.id} d={d}/>):source.slice(0,limit).map(l=><LetterLine key={l.id} l={l} selected={selected} query={query} updated={newer.has(l.id)}/>)}</ul>
        {limit<length&&<Button className="show-more" onClick={()=>setLimit(limit+40)}>{tr('Load more')}</Button>}</>:
        <Empty icon={section==='all'&&!hasFilter&&!connected?<ImportIcon size={57} color="#548ef5"/>:<OpenMail size={57} color="#548ef5"/>}
          title={hasFilter?tr('No matches'):busy&&live?tr('Syncing…'):localSent?tr('Check Sent in your mail app'):blank()[section][0]}
          text={hasFilter?tr('Try another keyword or clear your filters.'):connected&&section==='all'?tr('New messages will appear here.'):!demo&&!localSent&&section==='sent'?tr('Sent mail will appear here.'):localSent?tr('Tudo Mail saves a draft here. Your default mail app handles sending.'):blank()[section][1]}>
          {hasFilter?<Button onClick={()=>{setFilter('all');setQuery('');pickAccount(undefined)}}>{tr('Clear filters')}</Button>:
            section==='all'&&connected?null:section==='all'&&window.breeze?.mail?<Button tone="main" onClick={()=>show({type:'mailSetup'})}>{tr('Add account')}</Button>:section==='all'?<Button tone="main" onClick={()=>show({type:'import'})}>{tr('Import mail')}</Button>:
              localSent?<Button onClick={()=>go('drafts')}>{tr('Open drafts')}</Button>:null}
        </Empty>}
      {older&&length<=limit&&<Button className="show-more" busy={busy} onClick={()=>void refreshMail(true,false,selected)}>{tr('Load earlier mail')}</Button>}
      {section==='sent'&&length<=limit&&<HistoryControl earlier sentOnly/>}
    </div>
  </div>
}

function PreviousReply({reply,now}:{reply:Letter,now:number}){
  const {ref,display,control}=useReadingView(reply,'list')
  return <div className="mail-previous" ref={ref}>
    <p>{tr('My reply')} · {timeLabel(reply.time,now)}{control}</p>
    <div dir="auto">{plainPreview(display.text)}</div>
  </div>
}

export function MailReader({letter:l,fileIndex,embedded=false}:{letter:Letter,fileIndex?:number,embedded?:boolean}){
  const inbox=useInbox()
  const {letters,drafts,contacts}=inbox
  const sender=mailIdentity(inbox,l,43,{full:true})
  const {display,control,original:showOriginal,translated,again,bodyView}=useReadingView(l)
  const active=useView(s=>s.section==='all'&&s.inboxMode==='topics'?s.chat:undefined)
  const {byLetter}=chatIndex(letters,contacts)
  const topic=byLetter.get(l.id)
  const discussion=!embedded&&topic&&(!active||topic!==byLetter.get(active))?topic:undefined
  const latest=versions(letters).newer.get(l.id)
  const linkedFile=useRef<HTMLParagraphElement>(null)
  useEffect(()=>{
    if(fileIndex===undefined)return
    const frame=requestAnimationFrame(()=>{
      linkedFile.current?.focus({preventScroll:true})
      linkedFile.current?.scrollIntoView({block:'center'})
    })
    return ()=>cancelAnimationFrame(frame)
  },[fileIndex])
  const now=useView(s=>s.now)
  const demo=useDemo()
  const [confirmDel,setConfirmDel]=useState(false)
  const [downloading,setDownloading]=useState<number>()
  const [plainId,setPlainId]=useState<string>()
  const plain=plainId===l.id
  const accounts=useMail(s=>s.accounts)
  const source=l.remote&&[{accountId:l.accountId,...l.remote},...(l.copies||[])]
    .find(item=>accounts.some(a=>a.id===item.accountId&&!a.paused))
  const canSave=!!source
  async function download(index:number){
    if(!source?.accountId||!window.breeze?.mail||downloading!==undefined)return
    setDownloading(index)
    try{
      const result=await window.breeze.mail.download({accountId:source.accountId,uid:source.uid,validity:source.validity,index,sent:source.sent})
      if(result.error)toast.error(mailProblem(result.error))
      else if(result.data)toast.success(tr('Attachment saved'))
    }catch{toast.error(mailProblem('file'))}
    finally{setDownloading(undefined)}
  }
  const replied=letters.filter(m=>m.reference===l.id && m.folder==='sent')
  const original=letters.find(m=>m.id===l.reference)
  const sent=l.folder==='sent'||l.previous==='sent'
  const phase=getPhase(l,now)
  const inactive=!!latest||expiredCode(l,now)||l.invitation?.cancelled
  const action=!inactive&&l.kind!=='read'&&l.folder==='inbox'
  const summary=plainPreview(summaryOf(display))
  const detail=showOriginal?undefined:plainPreview(display.plan?.detail||display.extra||'')
  const showSummary=!showOriginal&&!sent&&l.kind!=='otp'&&summary!==display.subject&&summary!==display.text.trim()&&(display.summary||display.text.length>summary.length+24)
  const heading=sent?tr('Sent message'):tr(translated&&!showOriginal?'Translated message':'Original message')
  const parent=()=>show({type:'compose',draft:drafts.find(d=>d.parent===l.id)||makeDraft(l)})
  const closeReader=()=>embedded?view({chat:undefined,anchor:undefined,chatOrigin:undefined}):dismiss()
  const moveOut=()=>{move([l.id],l.folder==='archive'?'inbox':'archive');closeReader()}
  const mark=()=>{toggleRead(l); if(l.read) closeReader()}
  const choices: Choice[]=[
    {name:l.read?tr('Mark as unread'):tr('Mark as read'),icon:l.read?<MailUnread size={16}/>:<MailOpen size={16}/>,run:mark},
  ]
  if(again)choices.push(again)
  if(l.bodyHtml&&l.text&&!bodyView.authored)choices.push({
    name:tr(plain?'Show original formatting':'Show plain text'),run:()=>setPlainId(plain?undefined:l.id)
  })
  if(!sent&&l.folder!=='trash'){
    choices.push({name:tr('Reply to sender'),icon:<Reply size={16}/>,run:parent})
    if(action&&phase!=='done')choices.push({name:tr('Mark as done'),icon:<Check size={16}/>,run:()=>{finish([l.id],'Done');closeReader()}})
    if(action&&phase!=='pending')choices.push({name:tr('Move to To do'),icon:<Undo size={16}/>,run:()=>{restore([l.id]);closeReader()}})
  }
  if(l.folder!=='trash')choices.push({name:tr('Move to Trash'),icon:<Trash size={16}/>,run:()=>{move([l.id],'trash');closeReader()},divider:true,danger:true})
  const kindChoices=(['read','reply','offer','newsletter'] as Kind[]).map(key=>({
    name:tr(kinds[key]),checked:l.kind===key,run:()=>{
      if(l.kind===key)return
      updateLetters([l.id],{kind:key,reviewed:'manual',tools:undefined,watch:undefined,plan:undefined,live:undefined,checked:undefined,action:l.subject,link:undefined,extra:undefined,expires:undefined,code:undefined,later:undefined,result:undefined,finished:undefined},tr('Message type changed'))
    }
  }))
  const controls=<div className="reader-actions">
    <StarButton l={l}/>
    {action&&phase!=='done'&&<IconButton label={tr('Snooze')} onClick={()=>show({type:'snooze',ids:[l.id]})}><Clock size={18} trigger="parent"/></IconButton>}
    {!sent&&l.folder!=='trash'&&<IconButton label={l.folder==='archive'?tr('Move to Inbox'):tr('Archive')} onClick={moveOut}>{l.folder==='archive'?<Inbox size={18}/>:<Archive size={18} trigger="parent"/>}</IconButton>}
    <Options label={tr('Message actions')} items={choices}/>
  </div>
  const content=<>
    <section className="sheet-scroll">
      <h2 tabIndex={-1} className="mail-title" dir="auto">{display.subject}</h2>
      <div className="reader-from">
        {sender.avatar}<div>
          <b>{sender.name}</b>
          <span>{l.address}</span>
          {l.folder!=='trash'&&!!parties(l).length&&<button className="reader-chat" data-kubai-trigger="" onClick={()=>openChat(l,!!discussion)}><MessagesSquare size={15} trigger="parent"/>
            {discussion?tr('View discussion')+' · '+qty(discussion.letters.length,'message'):tr('Open chat')}</button>}</div>
        <time>{dateLabel(l.time)} {clock(l.time)}</time>
      </div>
      {sent&&<div className="recipient">
        {l.to&&<div>{tr('To {0}',l.to)}</div>}
        {l.cc&&<div>{tr('Cc')} · {l.cc}</div>}
        {l.bcc&&<div>{tr('Bcc')} · {l.bcc}</div>}
      </div>}
      <MailboxLabel mail={l} full/>
      {sent&&<SentReminder l={l}/>}
      {l.replyTo&&l.replyTo!==l.address&&<div className="hint-row">{tr('Replies go to a different address')} · {l.replyTo}</div>}
      {!demo&&!sent&&l.folder!=='trash'&&<ReaderUnsubscribe letter={l}/>}
      {(control||!demo&&l.folder==='inbox')&&<div className="reader-language">
        {control}
        {!demo&&l.folder==='inbox'&&<div className="reader-safety">
          <Options label={tr('Change message type')+' · '+tr(kinds[l.kind])} items={kindChoices} trigger={<button>{tr(kinds[l.kind])}<ChevronRight size={14}/></button>}/>
        </div>}
      </div>}
      {showSummary&&<aside className="mail-summary"><b><Sparkles size={14}/>{tr(display.summary?'Summary':'Key points')}</b><p>{summary}</p>
        {detail&&!summary.includes(detail)&&<p className="summary-facts">{detail}</p>}
      </aside>}
      {!inactive&&!sent&&l.folder!=='trash'&&l.kind!=='otp'&&<>
        {!showSummary&&detail&&detail!==display.text.trim()&&<p className="summary-facts">{detail}</p>}
        {l.plan?.blocks.length&&phase!=='done'?<div className="in-reader"><CardParts l={l} display={display} showChoices/></div>:null}
        <ActionTools key={'tools-'+l.id} l={l} reader/>
        <LiveTool key={l.id} letter={l}/>
      </>}
      <MessageBody key={l.id} letter={l} text={display.text} source={source} plain={plain} view={bodyView}/>
      {l.files?.map((file,i)=><p className="file-name" tabIndex={fileIndex===i?-1:undefined} ref={fileIndex===i?linkedFile:undefined} data-match={fileIndex===i||undefined} key={i}><Paperclip size={16}/>{file==='Unnamed attachment'?tr('Unnamed attachment'):file}{canSave?<IconButton label={tr('Save {0}',file)} onClick={()=>void download(i)} disabled={downloading!==undefined}>{i===downloading?<Spinner className="spinner" size={16}/>:<Download size={16}/>}</IconButton>:<small>{tr('Name only')}</small>}</p>)}
      {original&&<button className="related" onClick={()=>openLetter(original)}><Reply size={15}/>{tr('Original message')} · <ReadSubject l={original}/></button>}
      {replied.map(reply=><PreviousReply key={reply.id} reply={reply} now={now}/>)}
    </section>
    {l.folder==='trash'?<footer className="sheet-foot">
      {confirmDel?<><span>{tr('Delete permanently?')}</span><i/><Button onClick={()=>setConfirmDel(false)}>{tr('Cancel')}</Button><Button tone="danger" onClick={()=>{removeForever([l.id]);closeReader()}}>{tr('Delete')}</Button></>:
        <><Button tone="red" onClick={()=>setConfirmDel(true)}>{tr('Delete forever')}</Button><i/><Button onClick={()=>{move([l.id],'restore');closeReader()}}><Undo size={15}/>{tr('Restore')}</Button></>}
    </footer>:!sent&&<footer className="sheet-foot reader-foot">
      {latest&&latest.folder!=='trash'?<Button tone="main" onClick={()=>openLetter(latest)}>{tr('View latest')}<ChevronRight size={15}/></Button>:
        inactive?<span className="result-badge">{tr(latest?'Superseded':l.invitation?.cancelled?'Cancelled':'Code expired')}</span>:
        action&&phase==='done'?<><span className="result-badge"><CircleCheck size={15}/>{l.result&&tr(l.result)}</span><i/>{l.kind==='otp'?<ActionButtons l={l} location="letter"/>:<Button onClick={parent}><Reply size={16}/>{tr('Reply')}</Button>}</>:
        action?<ActionButtons l={l} location="letter"/>:<Button tone="main" onClick={parent}><Reply size={16}/>{tr('Reply')}</Button>}
    </footer>}
  </>
  if(embedded)return <section className="reader inbox-reader" aria-label={heading}>
    <header className="sheet-head">
      <IconButton className="chat-back" label={tr('Back to inbox')} onClick={closeReader}><ArrowLeft size={20}/></IconButton>
      <div className="sheet-titles"><span className="sheet-title">{heading}</span></div>{controls}
    </header>
    {content}
  </section>
  return <Sheet title={heading} kind="drawer" className="reader" actions={controls}>
    {content}
    <ReaderResize/>
  </Sheet>
}

export function Lookup({initial='',index=0}:{initial?:string,index?:number}){
  const inbox=useInbox()
  const [input,setInput]=useState(initial)
  const [pick,setPick]=useState(index)
  const drill=({letter,file}:ReturnType<typeof searchMail>[number])=>{
    view({overlay:{type:'search',query:input,index:pick}})
    openLetter(letter,file?.index)
  }
  const now=useView(s=>s.now)
  const list=useRef<HTMLDivElement>(null)
  const results=searchMail(inbox.letters,input)
  useEffect(()=>{list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'})},[pick])
  return <Sheet title={tr('Search mail')} kind="spotlight" autofocus>
    <label className="spot-input"><Search size={21} strokeWidth={1.7}/><input autoComplete="off" data-focus="" role="combobox" aria-label={tr('Search term')} aria-controls="search-list" aria-autocomplete="list" aria-expanded="true" aria-activedescendant={results[pick]?'pick-'+pick:undefined}
      placeholder={tr('Search mail or file names')} value={input} onChange={ev=>{setInput(ev.target.value);setPick(0)}} onKeyDown={ev=>{
        if(ev.nativeEvent.isComposing || !results.length) return
        if(ev.key==='Enter'){ev.preventDefault();drill(results[pick]||results[0])}
        if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();setPick((pick+(ev.key==='ArrowDown'?1:-1)+results.length)%results.length)}
      }}/>{input&&<IconButton label={tr('Clear search')} onClick={()=>{setInput('');setPick(0)}}><X size={16}/></IconButton>}
    </label>
    <div aria-live="polite" className="lookup-meta">{input?qty(results.length,'result')+(results.length===80?' '+tr('(first 80 shown)'):''):tr('Recent messages')}</div>
    <div className="lookup-results" ref={list} role="listbox" id="search-list" aria-label={tr('Matching messages')}>
      {results.map(({letter:l,file},i)=>{
        const sender=mailIdentity(inbox,l,32)
        return <button key={l.id} role="option" aria-selected={i===pick} id={'pick-'+i} tabIndex={-1}
          onPointerMove={()=>{if(i!==pick)setPick(i)}} onClick={()=>drill(results[i])}>
          {sender.avatar}<span><b>{file?<><Paperclip size={14}/> {file.name}</>:<ReadSubject l={l}/>}</b>
            <small>{sender.name} · {timeLabel(l.time,now)}{file&&<> · <ReadSubject l={l}/></>}</small></span>
          <MailboxLabel mail={l}/>
          {i===pick&&<CornerDownLeft size={17}/>}
        </button>
      })}
      {!results.length&&<Empty title={tr('No messages found')} icon={<FindIcon size={44} color="#6286b8"/>} text={tr('Try a name, an email address or a shorter keyword.')}/>}
    </div>
    <footer className="lookup-foot"><kbd><ArrowUp size={12}/><ArrowDown size={12}/></kbd>{tr('Select')}<kbd>Enter</kbd>{tr('Open')}<kbd>Esc</kbd>{tr('Close')}</footer>
  </Sheet>
}
