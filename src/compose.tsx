import { useRef, useState, useEffect } from 'react'
import { toast } from 'sonner'
import { makeDraft, isAddress, draftUri } from './model.ts'
import type { Draft, Letter } from './model.ts'
import { dismiss, saveDraft, sendDemo, dropDraft, useDemo, useInbox, show, view, useView } from './store.ts'
import { Button, CopyButton, IconButton, Sheet } from './ui.tsx'
import { Send, NewLetter, Expand, Trash, X, ExternalLink, Sparkles, Check } from './icons.ts'

function Editor({draft, parent, inline=false, end}:{draft:Draft,parent?:Letter,inline?:boolean,end:()=>void}) {
  const [form,setForm]=useState(draft)
  const [touched,setTouched]=useState(false)
  const [warning,setWarning]=useState('')
  const [discard,setDiscard]=useState(false)
  const demo=useDemo()
  const textArea=useRef<HTMLTextAreaElement>(null)
  const sending=useRef(false)
  const hasChanges=!!(form.text.trim() || (!form.parent && (form.to || form.subject)))
  const canSend=!!form.text.trim() && isAddress(form.to)
  const edit=(changes:Partial<Draft>)=>{
    const next={...form,...changes}
    setForm(next)
    setWarning('')
    setDiscard(false)
    setTouched(true)
    saveDraft(next)
  }
  useEffect(()=>{
    if (!inline) return
    const el=textArea.current
    el?.focus({preventScroll:true})
    const reveal=()=>el?.closest('.editor')?.scrollIntoView({block:'nearest',behavior:'instant'})
    const timer=setTimeout(reveal,255)
    window.visualViewport?.addEventListener('resize',reveal)
    return ()=>{clearTimeout(timer);window.visualViewport?.removeEventListener('resize',reveal)}
  },[inline])
  function close(){
    end()
    if(hasChanges&&touched) toast('Draft saved')
  }
  function remove(){
    if(hasChanges && !discard) {setDiscard(true);return}
    dropDraft(form.id);end()
    if(hasChanges) toast('Draft discarded',{action:{label:'Undo',onClick:()=>saveDraft(form)}})
  }
  function send(){
    if (!isAddress(form.to)) { setWarning('Enter one valid email address.');return }
    if (!form.text.trim()) {setWarning('Write a message first.');textArea.current?.focus();return}
    if (!demo) {
      const uri=draftUri(form)
      if(!uri || uri.length>8000) {setWarning('This message is too long to open directly. Copy it into your mail app. Your draft is saved.');return}
      if(window.breeze){
        const {to,subject,text}=form
        void window.breeze.compose({to,subject,text}).then(opened=>{
          if(!opened)setWarning('Couldn’t open your mail app. Copy your message or set a default mail app in Windows.')
        })
      }else window.location.href=uri
      setWarning('Finish sending in your mail app. Your draft is saved here.')
      return
    }
    if (sending.current) return
    sending.current=true
    if(sendDemo(form)) end()
    else sending.current=false
  }
  const alternatives=parent?.plan?.blocks.find(b=>b.type==='choices')?.items
  const canSwitch=alternatives&&(!form.text.trim()||alternatives.some(item=>item.reply===form.text))
  const saved=useView(s=>s.saved)
  return <form className={inline?'inline-edit editor':'editor'} onSubmit={ev=>{ev.preventDefault();send()}} onKeyDown={ev=>{
    if(ev.nativeEvent.isComposing) return
    if((ev.ctrlKey||ev.metaKey)&&ev.key==='Enter'){ev.preventDefault();send()}
    if(inline && ev.key==='Escape') {ev.preventDefault();ev.stopPropagation();close()}
  }}>
    {inline?<div className="inline-top"><span>Reply to {parent?.from}</span><i/>
      <IconButton label="Expand reply" onClick={()=>{end();show({type:'compose',draft:form})}}><Expand size={15} trigger="parent"/></IconButton>
      <IconButton label="Close reply" onClick={close}><X size={17} trigger="parent"/></IconButton>
    </div>:<>
      <label className="address-line"><span>To</span><input data-focus={!form.to?'':undefined} value={form.to} maxLength={260} inputMode="email" autoComplete="off" placeholder="name@example.com" onChange={ev=>edit({to:ev.target.value})}/></label>
      <label className="address-line"><span>Subject</span><input maxLength={320} value={form.subject} placeholder="Add a subject" onChange={ev=>edit({subject:ev.target.value})}/></label>
    </>}
    <textarea data-focus={!inline&&form.to?'':undefined} ref={textArea} rows={inline?3:8} placeholder={parent?'Write a reply…':'Write your message…'} aria-label={parent?'Reply':'Message body'} value={form.text} maxLength={65000} onChange={ev=>edit({text:ev.target.value})}/>
    {canSwitch&&<div className="quick-replies prepared-replies" role="group" aria-label="Choose a reply">
      {alternatives.map(({value,reply})=><button key={value} type="button" aria-pressed={reply===form.text} onClick={()=>{
        edit({text:reply});textArea.current?.focus()
      }}>{value}</button>)}
    </div>}
    {!!parent?.suggestions && <div className="quick-replies"><Sparkles size={15} color="#7797ee" trigger="none"/>
      {parent.suggestions.map((s,i)=><button type="button" key={s} onClick={()=>{
        const current=form.text.trimEnd()
        const preset=parent.suggestions?.some(phrase=>phrase===current)
        edit({text:!current||preset?s:current.endsWith(s)?current:current+'\n'+s})
        textArea.current?.focus()
      }}>{['I’ll be there','Reschedule','Can’t make it'][i]||s}</button>)}</div>}
    {warning && <p role="status" className="notice">{warning}</p>}
    <div className="edit-controls">
      {discard?<><span>Discard this draft?</span><i/><Button tone="quiet" onClick={()=>setDiscard(false)}>Cancel</Button><Button tone="danger" onClick={remove}>Discard</Button></>:<>
        <IconButton label="Discard draft" onClick={remove}><Trash size={17} trigger="parent"/></IconButton>
        <span className="edit-save">{hasChanges&&saved?<><Check size={13}/>Draft saved</>:demo?'Demo only':'Send in your mail app'}</span>
        <i/>
        {!demo && !!form.text && <CopyButton value={form.text} quiet label="Copy text"/>}
        <Button type="submit" tone="main" disabled={!canSend && inline && !form.text.trim()}>
          {demo?<Send size={16} trigger="parent"/>:<ExternalLink size={16} trigger="parent"/>}{demo?'Send demo':'Open mail app'}
        </Button>
      </>}
    </div>
  </form>
}

export function InlineReply({l}:{l:Letter}) {
  const found=useInbox().drafts.find(d=>d.parent===l.id)
  const [initial]=useState(()=>found||makeDraft(l))
  return <Editor draft={initial} parent={l} inline end={()=>view({editing:undefined})}/>
}
export function Compose({draft}:{draft:Draft}) {
  const parent=useInbox().letters.find(l=>l.id===draft.parent)
  const demo=useDemo()
  return <Sheet title={parent?'Reply to '+parent.from:'New message'} className="compose-card" subtitle={demo?'Demo inbox · Messages stay on this device':'Local inbox · Finish sending in your default mail app'} autofocus headingIcon={<NewLetter color="#327eff" size={34}/>}>
    <Editor draft={draft} parent={parent} end={dismiss}/>
  </Sheet>
}
