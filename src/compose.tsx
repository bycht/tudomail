import { tr } from './i18n.ts'
import { useRef, useState, useEffect } from 'react'
import { toast } from 'sonner'
import { recipients, recipientLimit } from './recipients.ts'
import { replyChoices } from './prepared.ts'
import { makeDraft, isAddress, draftUri } from './model.ts'
import type { Draft, Letter } from './model.ts'
import { dismiss, saveDraft, dropDraft, useData, useDemo, useInbox, show, view, useView } from './store.ts'
import { mailProblem,useMail } from './sync.ts'
import { missingAttachment } from './attachmentHint.ts'
import { queueDelivery } from './delivery.ts'
import { useReplyTranslation } from './replyTranslationUI.tsx'
import { senderFor,sendingAddresses } from './mailAccounts.ts'
import { FollowUpPicker } from './followUpControls.tsx'
import { Dot } from './mailboxLabel.tsx'
import { identityFor,ownerOf } from './identities.ts'
import { Button, CopyButton, IconButton, Options, Sheet } from './ui.tsx'
import { Send, NewLetter, Expand, Trash, X, ExternalLink, Sparkles, Check, Paperclip, ChevronRight } from './icons.ts'

function Editor({draft, parent, inline=false, end,partial,chat=false}:{draft:Draft,parent?:Letter,inline?:boolean,end:()=>void,partial?:boolean,chat?:boolean}) {
  const demo=useDemo()
  const {accounts,sending}=useMail()
  const connected=!demo&&!!window.breeze?.mail&&(accounts.length>0||!!(draft.accountId||parent?.accountId))
  const [form,setForm]=useState<Draft>(()=>({...draft,accountId:draft.accountId||(!demo?senderFor(draft,parent,accounts)?.id||(parent?.remote?.sent?undefined:parent?.accountId):undefined)}))
  const [composing,setComposing]=useState(false)
  const reply=useReplyTranslation(form,parent,composing)
  const sender=senderFor(form,parent,accounts)
  const available=sendingAddresses(accounts)
  const labels=useData(s=>s.labels)
  const mailbox=ownerOf(accounts,sender?.id)
  const badge=mailbox&&identityFor(mailbox,labels)
  const senderLabel=mailbox&&labels[mailbox.id]?.label
  const working=sending===draft.id
  const [attaching,setAttaching]=useState(false)
  const picker=useRef<HTMLInputElement>(null)
  const mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false}},[])
  const locked=working||attaching
  const [touched,setTouched]=useState(false)
  const [warning,setWarning]=useState(partial?tr('Some addresses were rejected. Only those remain in Drafts.'):'')
  const [copies,showCopies]=useState(!!(draft.cc||draft.bcc))
  const [checked,check]=useState(false)
  const [discard,setDiscard]=useState(false)
  const textArea=useRef<HTMLTextAreaElement>(null)
  const hint=missingAttachment(form)
  const hasChanges=!!(form.followDays || form.files?.length || form.cc?.trim() || form.bcc?.trim() || form.text.trim() || (!form.parent && (form.to || form.subject)))
  const validTo=connected?!!recipients(form):isAddress(form.to)
  const canSend=!!(form.text.trim()||form.files?.length)&&validTo&&(!connected||!!sender)
  const badAddresses=connected&&checked&&!!(form.to||form.cc||form.bcc)&&!validTo
  const addressHint=tr('Use up to {0} different addresses, separated by commas.',recipientLimit)
  async function attach(files:File[]){
    if(!files.length||locked)return
    const current=form.files||[]
    if(files.length+current.length>10||current.reduce((n,f)=>n+f.bytes.byteLength,0)+files.reduce((n,f)=>n+f.size,0)>15*1024*1024){
      setWarning(tr('Attach up to 10 files totaling 15 MB.'));return
    }
    setAttaching(true)
    try{
      const incoming=await Promise.all(files.map(async f=>({name:f.name,bytes:new Uint8Array(await f.arrayBuffer())})))
      if(mounted.current)edit({files:[...current,...incoming]})
    }catch{setWarning(mailProblem('file'))}
    finally{setAttaching(false)}
  }
  const edit=(changes:Partial<Draft>)=>{
    const next={...form,...changes}
    if('to' in changes||'cc' in changes||'bcc' in changes)delete next.replyLanguage
    setForm(next)
    setWarning('')
    setDiscard(false)
    setTouched(true)
    saveDraft(next)
  }
  useEffect(()=>{
    if (!inline||chat) return
    const el=textArea.current
    el?.focus({preventScroll:true})
    const reveal=()=>el?.closest('.editor')?.scrollIntoView({block:'nearest',behavior:'instant'})
    const timer=setTimeout(reveal,255)
    window.visualViewport?.addEventListener('resize',reveal)
    return ()=>{clearTimeout(timer);window.visualViewport?.removeEventListener('resize',reveal)}
  },[inline,chat])
  function close(){
    if(locked)return
    end()
    if(hasChanges&&touched) toast(tr('Draft saved'))
  }
  function remove(){
    if(hasChanges && !discard) {setDiscard(true);return}
    dropDraft(form.id);end()
    if(hasChanges) toast(tr('Draft discarded'),{action:{label:tr('Undo'),onClick:()=>saveDraft(form)}})
  }
  async function send(){
    if(locked||useMail.getState().sending||discard||reply.blocked)return
    if (!validTo) { setWarning(connected?addressHint:tr('Enter one valid email address.'));return }
    if (!form.text.trim()&&!form.files?.length) {setWarning(tr('Write a message first.'));textArea.current?.focus();return}
    if(connected||demo){
      if(connected&&(!sender||!window.breeze?.mail)){setWarning(mailProblem('account'));return}
      if(!useView.getState().saved){setWarning(mailProblem('storage'));return}
      setWarning('')
      await queueDelivery(reply.outgoing,parent,end,connected?sender:undefined,mailbox?.id,reply.authored)
      return
    }
    const uri=draftUri(reply.outgoing)
    if(!uri || uri.length>8000) {setWarning(tr('This message is too long to open directly. Copy it into your mail app. Your draft is saved.'));return}
    if(window.breeze){
      const {to,subject,text}=reply.outgoing
      void window.breeze.compose({to,subject,text}).then(opened=>{
        if(!opened)setWarning(tr('Couldn’t open your mail app. Copy your message or set a default mail app in Windows.'))
      })
    }else window.location.href=uri
    setWarning(tr('Finish sending in your mail app. Your draft is saved here.'))
  }
  const alternatives=reply.suggestions&&replyChoices(reply.suggestions)
  const canSwitch=alternatives&&(!reply.text.trim()||alternatives.some(item=>item.reply===reply.text))
  const suggestions=reply.suggestions?.suggestions
  const sendLabel=reply.label?tr(demo?'Send demo in {0}':connected?'Send in {0}':'Open mail app · {0}',reply.label):
    tr(demo?'Send demo':connected?'Send':'Open mail app')
  const saved=useView(s=>s.saved)
  return <form className={inline?'inline-edit editor':'editor'} onSubmit={ev=>{ev.preventDefault();send()}} onKeyDown={ev=>{
    if(ev.nativeEvent.isComposing||locked) return
    if((ev.ctrlKey||ev.metaKey)&&ev.key==='Enter'){ev.preventDefault();send()}
    if(ev.key==='Enter'&&ev.target instanceof HTMLInputElement&&!ev.ctrlKey&&!ev.metaKey)ev.preventDefault()
    if(inline && ev.key==='Escape') {ev.preventDefault();ev.stopPropagation();close()}
  }}>
    {connected&&<div className="address-line sender-line">
      <span>{tr('From')}</span>
      <Options align="start" label={tr('From')+' · '+(sender?.email||tr('Choose a sender'))+(senderLabel?' '+senderLabel:'')} className="sender-options"
        items={available.map(a=>{
          const owner=ownerOf(accounts,a.id)!
          const identity=identityFor(owner,labels)
          return {name:a.email,icon:<Dot color={identity.color}/>,hint:labels[owner.id]?.label,
            checked:sender?.id===a.id,run:()=>edit({accountId:a.id})}
        })}
        trigger={<button type="button" disabled={locked||!available.length} className="sender-picker">
          {badge&&<Dot color={badge.color}/>}
          <b>{sender?.email||tr('Choose a sender')}</b>{available.length>0&&<ChevronRight size={14}/>}
          {senderLabel&&<small>{senderLabel}</small>}
        </button>}/>
      {!sender&&!available.length&&<Button tone="quiet" onClick={()=>{saveDraft(form);show({type:'account'})}}>{tr('Mail accounts')}</Button>}
    </div>}
    {inline?<div className="inline-top"><span>{tr('Reply to {0}',connected||chat?form.to:parent?.from||'')}</span><i/>
      <IconButton disabled={locked} label={tr('Expand reply')} onClick={()=>{if(!chat)end();show({type:'compose',draft:form})}}><Expand size={15} trigger="parent"/></IconButton>
      {!chat&&<IconButton disabled={locked} label={tr('Close reply')} onClick={close}><X size={17} trigger="parent"/></IconButton>}
    </div>:null}
    {(!inline||copies)&&<>
      <div className="address-line recipient-line">
        <label><span>{tr('To')}</span><input disabled={locked} data-focus={!form.to?'':undefined} value={form.to} maxLength={connected?13000:260} inputMode="email" spellCheck={false} autoComplete="off" placeholder="name@example.com"
          onFocus={()=>check(false)} onBlur={()=>check(true)} onChange={ev=>edit({to:ev.target.value})}/></label>
        {connected&&!copies&&<button type="button" disabled={locked} onClick={()=>showCopies(true)}>{tr('Cc / Bcc')}</button>}
      </div>
      {connected&&copies&&<>
        <label className="address-line"><span>{tr('Cc')}</span><input disabled={locked} value={form.cc||''} maxLength={13000} inputMode="email" spellCheck={false} autoComplete="off"
          onFocus={()=>check(false)} onBlur={()=>check(true)} onChange={ev=>edit({cc:ev.target.value})}/></label>
        <label className="address-line"><span>{tr('Bcc')}</span><input disabled={locked} value={form.bcc||''} maxLength={13000} inputMode="email" spellCheck={false} autoComplete="off"
          onFocus={()=>check(false)} onBlur={()=>check(true)} onChange={ev=>edit({bcc:ev.target.value})}/></label>
      </>}
      {badAddresses&&!warning&&<p role="status" className="notice danger-text">{addressHint}</p>}
      <label className="address-line"><span>{tr('Subject')}</span><input disabled={locked} maxLength={320} value={form.subject} placeholder={tr('Add a subject')} onChange={ev=>edit({subject:ev.target.value})}/></label>
    </>}
    <textarea disabled={locked} data-focus={!inline&&form.to?'':undefined} ref={textArea} rows={chat?2:inline?3:8} placeholder={parent?tr('Write a reply…'):tr('Write your message…')} aria-label={parent?tr('Reply'):tr('Message body')} value={reply.text} maxLength={65000}
      onCompositionStart={()=>setComposing(true)} onCompositionEnd={()=>setComposing(false)} onChange={ev=>edit({text:ev.target.value})}/>
    {reply.status}
    {!chat&&!locked&&canSwitch&&<div className="quick-replies prepared-replies" role="group" aria-label={tr('Choose a reply')}>
      {alternatives.map(({value,reply:text})=><button key={value} type="button" aria-pressed={text===reply.text} onClick={()=>{
        edit({text});textArea.current?.focus()
      }}>{value}</button>)}
    </div>}
    {!chat&&!locked&&!!suggestions && <details className="suggested-drafts">
      <summary><Sparkles size={15} color="#7797ee" trigger="none"/>{tr('Reply suggestions')}</summary>
      <div className="quick-replies">{suggestions.map((s,i)=><button type="button" key={s} onClick={event=>{
        const current=reply.text.trimEnd()
        const preset=suggestions.some(phrase=>phrase===current)
        edit({text:!current||preset?s:current.endsWith(s)?current:current+'\n'+s})
        event.currentTarget.closest('details')?.removeAttribute('open')
        textArea.current?.focus()
      }}>{[tr('I’ll be there'),tr('Reschedule'),tr('Can’t make it')][i]||s}</button>)}</div>
    </details>}
    {(connected||demo)&&!!form.files?.length&&<div className="draft-files">
      {form.files.map((file,i)=><div key={i}><Paperclip size={14}/><span>{file.name}</span>
        <IconButton disabled={locked} label={tr('Remove {0}',file.name)} onClick={()=>edit({files:form.files?.filter((_,n)=>n!==i)})}><X size={14}/></IconButton>
      </div>)}
    </div>}
    {warning && <p role="status" className="notice">{warning}</p>}
    <div className="edit-controls">
      {discard?<><span>{tr('Discard this draft?')}</span><i/><Button tone="quiet" onClick={()=>setDiscard(false)}>{tr('Cancel')}</Button><Button tone="danger" onClick={remove}>{tr('Discard')}</Button></>:<>
        <IconButton disabled={locked} label={tr('Discard draft')} onClick={remove}><Trash size={17} trigger="parent"/></IconButton>
        {(connected||demo)&&<>
          <input hidden multiple type="file" ref={picker} aria-label={tr('Attach files')} onChange={ev=>{void attach(Array.from(ev.target.files||[]));ev.target.value=''}}/>
          {hint?<button className="attachment-hint" type="button" aria-label={tr('Attach a file')} disabled={locked} onClick={()=>picker.current?.click()}>
            <Paperclip size={16}/><span role="status">{tr('Attach a file')}</span>
          </button>:<IconButton label={tr('Attach files')} disabled={locked} onClick={()=>picker.current?.click()}><Paperclip size={17} trigger="parent"/></IconButton>}
        </>}
        {(connected||demo)&&<FollowUpPicker value={form.followDays} disabled={locked} onChange={followDays=>edit({followDays})}/>}
        {!hint&&<span className="edit-save">{hasChanges&&saved?<><Check size={13}/>{tr('Draft saved')}</>:demo?tr('Demo only'):connected?null:tr('Send in your mail app')}</span>}
        {hint&&!connected&&!demo&&<span role="status">{tr('Attach the file in your mail app.')}</span>}
        <i/>
        {!demo && !connected && !!form.text && !reply.blocked && <CopyButton value={reply.outgoing.text} quiet label={tr('Copy text')}/>}
        {reply.controls(<Button type="submit" tone="main" busy={working} disabled={!!sending||attaching||reply.blocked||(!canSend&&(connected||inline&&!form.text.trim()))}>
          {!working&&(demo||connected?<Send size={16} trigger="parent"/>:<ExternalLink size={16} trigger="parent"/>)}<span>{working?tr('Sending…'):sendLabel}</span>
        </Button>,replyLanguage=>edit({replyLanguage}),locked)}
      </>}
    </div>
  </form>
}

export function InlineReply({l}:{l:Letter}) {
  const found=useInbox().drafts.find(d=>d.parent===l.id)
  const [initial]=useState(()=>found||makeDraft(l))
  return <Editor draft={initial} parent={l} inline end={()=>view({editing:undefined})}/>
}
export function ChatReply({l,done}:{l:Letter,done:()=>void}){
  const found=useInbox().drafts.find(d=>d.parent===l.id)
  const overlay=useView(s=>s.overlay)
  const [initial]=useState(()=>makeDraft(l))
  // The expanded composer can change the destination and draft contents.
  // Remount with the latest stored draft when coming back from it.
  if(overlay?.type==='compose')return null
  const draft=found||initial
  return <Editor key={draft.id} draft={draft} parent={l} inline chat end={done}/>
}
export function Compose({draft,partial}:{draft:Draft,partial?:boolean}) {
  const parent=useInbox().letters.find(l=>l.id===draft.parent)
  const working=useMail(s=>s.sending===draft.id)
  return <Sheet lock={working} title={parent?.folder==='sent'?tr('Follow up'):parent?tr('Reply to {0}',parent.from):tr('New message')} className="compose-card" autofocus headingIcon={<NewLetter color="#327eff" size={34}/>}>
    <Editor draft={draft} parent={parent} end={dismiss} partial={partial}/>
  </Sheet>
}
