import { useState } from 'react'
import { IssuePreview } from './readTranslation.tsx'
import {MailboxLabel} from './mailboxLabel.tsx'
import {mailIdentity} from './profiles/MailIdentity.tsx'
import { create } from 'zustand'
import { toast } from 'sonner'
import { qty, tr } from './i18n.ts'
import { Archive, Check, ChevronRight, ExternalLink, LayersIcon } from './icons.ts'
import { archiveRule, inBriefing, listRecipient, sourceKey, type Letter, type UnsubscribeStatus } from './model.ts'
import { Button, CopyButton, SelectBox, Sheet } from './ui.tsx'
import { archiveSubscriptions, dismiss, finish, finishOverlay, pref, useData, useInbox } from './store.ts'
import { useMail } from './sync.ts'
import { recordUnsubscribe, submitUnsubscribes, subscriptionGroups, unsubscribeUrl, type SubscriptionGroup } from './unsubscribe.ts'

const useBatch=create<{active?:AbortController,remaining:number}>(()=>({remaining:0}))
async function submit(groups:SubscriptionGroup[]){
  const send=window.breeze?.mail.unsubscribe
  if(!send||useBatch.getState().active||!groups.length||useData.getState().box!=='local')return
  const active=new AbortController()
  useBatch.setState({active,remaining:groups.length})
  try{
    const stopped=await submitUnsubscribes(groups,send,(group,status,time)=>{
      pref(s=>({local:recordUnsubscribe(s.local,group,status,time)}))
      useBatch.setState(s=>({remaining:s.remaining-1}))
    },active.signal)
    if(stopped)toast(tr('Return to Tudo Mail to submit the remaining requests.'))
  }finally{useBatch.setState({active:undefined,remaining:0})}
}

function Receipt({status}:{status:UnsubscribeStatus}){
  const sent=status==='submitted'
  return <span role="status" className={'unsub-receipt '+status}>
    {sent&&<Check size={14}/>}
    {tr(sent?'Unsubscribe requested':status==='manual'?'Couldn’t verify one-click unsubscribe.':
      status==='unknown'?'Request status unknown. Check with the sender before retrying.':'Request failed. Try again or use the website.')}
  </span>
}
function PublisherLink({url,disabled}:{url:string,disabled:boolean}){
  const label=tr('Open unsubscribe page')
  const title=label+' · '+new URL(url).hostname
  const content=<>{tr('Unsubscribe page')}<ExternalLink size={13}/></>
  return window.breeze?<Button tone="line" title={title} aria-label={title} disabled={disabled} onClick={async()=>{
    if(!await window.breeze!.visit(url).catch(()=>false))toast.error(tr('Couldn’t open a browser. Copy the link to continue.'))
  }}>{content}</Button>:<a className="btn line" title={title} aria-label={title} href={url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{content}</a>
}

export function ReaderUnsubscribe({letter}:{letter:Letter}){
  const accounts=useMail(s=>s.accounts)
  const busy=useBatch(s=>!!s.active)
  const url=unsubscribeUrl(letter)
  if(!url)return null
  const [group]=subscriptionGroups([letter],accounts,!!window.breeze?.mail.unsubscribe)
  const recipient=listRecipient(letter)||accounts.find(a=>a.id===letter.accountId)?.email
  const status=letter.unsubscribeStatus
  function send(){
    // The user chose this exact message. Use its signed link, and update
    // earlier issues of the same list in the same receiving mailbox.
    const messages=useData.getState().local.letters.filter(l=>l.id===letter.id||
      inBriefing(letter)&&inBriefing(l)&&l.folder==='inbox'&&!l.result&&
      l.time<=letter.time&&sourceKey(l)===group.key)
    void submit([{...group,messages}])
  }
  return <div className="reader-unsubscribe">
    <div>{status&&<Receipt status={status}/>}<small>{[recipient,new URL(url).hostname].filter(Boolean).join(' · ')}</small></div>
    {status!=='submitted'&&(!group.request||status==='failed')&&<PublisherLink url={url} disabled={busy}/>}
    {group.request&&<Button tone="soft" busy={busy} onClick={send}>{tr('One-click unsubscribe')}</Button>}
  </div>
}

export function LocalSubscriptions({list}:{list:Letter[]}){
  const inbox=useInbox()
  const accounts=useMail(s=>s.accounts)
  const {active,remaining}=useBatch()
  const busy=!!active
  const groups=subscriptionGroups(list,accounts,!!window.breeze?.mail.unsubscribe)
  const [selected,setSelected]=useState(()=>new Set(groups.length===1?[groups[0].key]:[]))
  const [opened,setOpened]=useState<string>()
  const [archive,setArchive]=useState(false)
  const [stopping,setStopping]=useState(false)
  const pending=groups.filter(g=>g.letter.unsubscribeStatus!=='submitted')
  const chosen=pending.filter(g=>selected.has(g.key))
  const requests=chosen.filter(g=>g.request)
  const all=chosen.length===pending.length
  const canArchive=!!chosen.length&&chosen.every(g=>archiveRule(g.letter))
  const any=groups.some(g=>g.request)
  const selectedLetters=chosen.flatMap(g=>g.messages)
  const done=!!groups.length&&!pending.length
  const submitted=groups.length-pending.length
  function toggle(key:string){
    const next=new Set(selected)
    if(next.has(key))next.delete(key)
    else next.add(key)
    setSelected(next)
  }
  return <Sheet title={tr(archive?'Confirm auto-archive':done?'Results':'Manage subscriptions')}
    headingIcon={<LayersIcon color="#8866ef" size={34}/>} className="subscriptions local-subs" lock={busy}
    subtitle={archive?tr('Move these messages and future imports from the same lists to Archive.'):
      submitted?submitted===1?tr('Unsubscribe requested'):tr('{0} unsubscribe requests submitted',submitted):any?tr('Select the lists you want to stop receiving.'):
        tr('Use the sender’s unsubscribe page or organize mail on this device.')}>
    <section className="sheet-scroll">
      {!archive&&!done&&<button className="select-all" role="checkbox" disabled={busy}
        aria-checked={all||(chosen.length?'mixed':false)} onClick={()=>setSelected(new Set(all?[]:pending.map(g=>g.key)))}>
        <SelectBox active={all} mixed={!!chosen.length&&!all}/>{tr('Select all')}<span>{tr('{0} selected',chosen.length)}</span>
      </button>}
      <div className="source-list">
        {(archive?chosen:groups).map(({letter:l,key,url,request,messages})=>{
          const checking=!archive&&l.unsubscribeStatus!=='submitted'
          const expanded=opened===key
          const peek=()=>setOpened(expanded?undefined:key)
          const recipient=listRecipient(l)||accounts.find(a=>a.id===l.accountId)?.email
          const details=[l.listId||l.address||l.subject,recipient].filter(Boolean).join(' → ')
          const sender=mailIdentity(inbox,l,31,{batch:messages})
          return <div key={key} className="sub-wrap">
            <div className="sub-line">
              <button role={checking?'checkbox':undefined} aria-checked={checking?selected.has(key):undefined} disabled={busy}
                onClick={()=>checking?toggle(key):peek}>
                {checking&&<SelectBox active={selected.has(key)}/>}{sender.avatar}
                <span><b>{sender.name} <MailboxLabel mail={l}/></b><small title={details}>{details}</small></span>
              </button>
              <button className="peek-button" onClick={peek} aria-expanded={expanded}
                aria-label={tr('View messages from {0} · {1}',l.from,messages.length)}>{qty(messages.length,'email')}<ChevronRight size={14}/></button>
            </div>
            {!archive&&<div className="unsub-options">
              {l.unsubscribeStatus?<Receipt status={l.unsubscribeStatus}/>:request?<span className="unsub-ready">{tr(l.unsubscribe?'One-click available':'Verify before sending')}</span>:
                !url?<span>{tr('No unsubscribe link')}</span>:null}
              {url&&l.unsubscribeStatus!=='submitted'&&<>
                <small>{new URL(url).hostname}</small>
                {(!request||expanded||l.unsubscribeStatus==='failed')&&<PublisherLink url={url} disabled={busy}/>}
              </>}
            </div>}
            {expanded&&<div className="peek">
              {messages.map(m=><IssuePreview key={m.id} l={m} showSender={!sender.grouped}/>)}
              {url?<div className="url-full"><p>{url}</p><div><CopyButton value={url} quiet/></div></div>:
                <p>{tr('No usable link found. Check the original message or the sender’s website.')}</p>}
            </div>}
          </div>
        })}
      </div>
      {!done&&<div className="hint-row">
        {archive?tr('Only your local inbox changes. You can turn this off in Settings.'):
          chosen.length>requests.length&&any?tr('Only the {0} eligible selections will receive a request.',requests.length):
          any?tr('One click sends a request to each selected sender. Original messages stay here.'):
          !canArchive&&chosen.length?tr('Some messages have no list ID or sender address. Deselect them to auto-archive.'):tr('Auto-archive only changes your local inbox.')}
      </div>}
    </section>
    <footer className="sheet-foot">
      {busy?<><span role="status">{tr('{0} remaining',remaining)}</span><i/>
        {remaining>1&&<Button disabled={stopping} onClick={()=>{active.abort();setStopping(true)}}>{tr('Stop after this request')}</Button>}</>:
        done?<><i/><Button tone="main" onClick={finishOverlay}>{tr('Finish')}</Button></>:
        archive?<><Button onClick={()=>setArchive(false)}>{tr('Back')}</Button><i/>
          <Button tone="main" disabled={!canArchive} onClick={()=>{archiveSubscriptions(selectedLetters);finishOverlay()}}>{tr('Auto-archive')} ({chosen.length})</Button></>:
          <><Button tone="quiet" disabled={!chosen.length} onClick={()=>{
            finish(selectedLetters.map(l=>l.id),'Done',tr('Subscriptions reviewed'));finishOverlay()
          }}>{tr('Mark as done')}</Button>
          <Button disabled={!canArchive} onClick={()=>{setArchive(true);setOpened(undefined)}}><Archive size={15}/>{tr('Auto-archive')}</Button><i/>
          {any?<Button tone="main" disabled={!requests.length} onClick={()=>{
            setStopping(false)
            void submit(requests).then(()=>setSelected(new Set()))
          }}>{tr('One-click unsubscribe')}{requests.length?' ('+requests.length+')':''}</Button>:
            <Button tone="main" onClick={dismiss}>{tr('Close')}</Button>}</>}
    </footer>
  </Sheet>
}
