import { useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { tr } from './i18n.ts'
import { chooseInboxMode, updateLetters, useData } from './store.ts'
import type { InboxFilter, InboxMode } from './inboxView.ts'
import type { Letter } from './model.ts'
import { IconButton, Options, type Choice } from './ui.tsx'
import { CheckCheck, Search, Sliders, X } from './icons.ts'
import { MailboxFilter } from './mailboxLabel.tsx'

const desktop=window.matchMedia('(min-width:761px)')
function subscribe(resize:()=>void){
  desktop.addEventListener('change',resize)
  return ()=>desktop.removeEventListener('change',resize)
}

// A single inbox owns the search and account scope. Going to a discussion
// and back should leave the ordinary list exactly where the user was reading.
export function useMailScope(){
  const [query,setQuery]=useState('')
  const [mailbox,pickAccount]=useState<string>()
  const [filter,setFilter]=useState<InboxFilter>('all')
  const [limit,setLimit]=useState(40)
  const wide=useSyncExternalStore(subscribe,()=>desktop.matches)
  const top=useRef(0)
  return {query,setQuery,mailbox,pickAccount,filter,setFilter,limit,setLimit,top,wide}
}
export type MailScope=ReturnType<typeof useMailScope>

const modes=[['list','List'],['topics','Topics'],['people','People']] as const
export function InboxModes({active,beforeChange}:{active:InboxMode,beforeChange?:(mode:InboxMode)=>void}){
  const saved=useData(s=>s.inboxMode)
  return <div className="chat-modes" role="group" aria-label={tr('Inbox view')}>
    {modes.map(([mode,label])=><button key={mode} type="button" aria-pressed={mode===active}
      onClick={()=>{
        if(mode===active&&saved===mode)return
        beforeChange?.(mode)
        chooseInboxMode(mode)
      }}>{tr(label)}</button>)}
  </div>
}

export function InboxHeading({active,beforeChange,children}:{active:InboxMode,beforeChange?:(mode:InboxMode)=>void,children?:ReactNode}){
  return <header className="inbox-heading">
    <h1>{tr('Inbox')}</h1>
    <InboxModes active={active} beforeChange={beforeChange}/>
    {children}
  </header>
}

type ToolProps={
  mode:InboxMode
  scope:MailScope
  incoming:Letter[]
  multiple:boolean
  account?:string
  onChange:()=>void
}
export function InboxTools({mode,scope,incoming,multiple,account,onChange}:ToolProps){
  const {query,setQuery,filter,setFilter,pickAccount}=scope
  const people=mode==='people'
  const search=people?tr('Search people, organizations or mail'):tr('Search {0}',tr('Inbox'))
  const find=(value:string)=>{setQuery(value);onChange()}
  const choose=(value:InboxFilter)=>{setFilter(value);onChange()}
  const filters=[['all',tr('All messages')],['unread',tr('Unread')],['discussion',tr('Conversations')],
    ['action',tr('Needs action')],['attachment',tr('Has attachments')]] as const
  const options:Choice[]=filters.filter(([value])=>mode==='topics'||value!=='discussion')
    .map(([value,name])=>({name,checked:filter===value,run:()=>choose(value)}))
  const unread=people?[]:incoming.filter(l=>!l.read)
  if(unread.length)options.push({name:tr('Mark all as read'),divider:true,icon:<CheckCheck size={16}/>,
    run:()=>updateLetters(unread.map(l=>l.id),{read:true},tr('Inbox marked as read'))})
  const active=!people&&filter!=='all'
  const name=filters.find(f=>f[0]===filter)![1]
  const label=tr('Filter mail')+' · '+name
  return <>
    <div className="inbox-tools">
      <label className="quick-find"><Search size={17}/><input value={query} aria-label={search} placeholder={search}
        onChange={e=>find(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')find('')}}/>
        {query&&<IconButton label={tr('Clear search')} onClick={()=>find('')}><X size={15}/></IconButton>}
      </label>
      {!people&&<Options label={label} items={options}
        trigger={<button type="button" title={label} className="icon-btn inbox-filter" data-filtered={active}><Sliders size={17}/></button>}/>}
    </div>
    {(multiple||active)&&<div className="inbox-scopes">
      {multiple&&<MailboxFilter active={account} choose={id=>{pickAccount(id);onChange()}}/>}
      {active&&<button type="button" className="inbox-applied" onClick={()=>choose('all')}
        aria-label={tr('Clear filters')+' · '+name}>{name}<X size={14}/></button>}
    </div>}
  </>
}
