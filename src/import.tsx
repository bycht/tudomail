import { tr, known, qty } from './i18n.ts'
import { useState, useRef, useEffect } from 'react'
import clsx from 'clsx'
import { useData, useAI, switchBox, dismiss, importLetters, useView } from './store.ts'
import { kinds, isAddress, matchesRule, type Letter } from './model.ts'
import { senderLabel } from './samples.ts'
import { mailProvider, recentLimit } from './providers.ts'
import { Avatar, Sheet, Button, Field, SelectBox } from './ui.tsx'
import { Tray, ImportIcon, ShieldCheck, Upload, ArrowLeft, FileText, Pencil, Inbox, ArrowRight } from './icons.ts'

type Mode='file'|'paste'|'remote'
const remoteAvailable=!!window.breeze || location.protocol==='http:' && location.hostname==='127.0.0.1' &&
  document.documentElement.dataset.localMail==='enabled'

export function ImportDialog({files}:{files?:File[]}) {
  const ai=useAI(s=>s.account.provider)
  const [mode,setMode]=useState<Mode>('file')
  const [from,setFrom]=useState('')
  const [subject,setSubject]=useState('')
  const [text,setText]=useState('')
  const [email,setEmail]=useState('')
  const secret=useRef<HTMLInputElement>(null)
  const [letters,setLetters]=useState<Letter[]>([])
  const [excluded,exclude]=useState(new Set<number>())
  const [errors,setErrors]=useState<string[]>([])
  const [busy,setBusy]=useState(false)
  const [committing,setCommitting]=useState(false)
  const pick=useRef<HTMLInputElement>(null)
  const last=useRef(0)
  const remote=useRef<AbortController|null>(null)
  const existing=useData(s=>s.local.letters)
  const rules=useData(s=>s.local.rules)
  const showing=useView(s=>s.overlay?.type==='import')
  const provider=mailProvider(email)
  const openPreview=letters.length>0
  function stop(){
    last.current++
    if(remote.current && !remote.current.signal.aborted){
      remote.current.abort()
      window.breeze?.cancelPreview()
    }
    if(secret.current) secret.current.value=''
  }
  useEffect(()=>()=>stop(),[])
  useEffect(()=>{if(!showing) stop()},[showing])
  function choose(next:Mode){
    stop()
    setMode(next);setBusy(false);setErrors([]);setLetters([]);exclude(new Set())
  }
  function preview(messages:Letter[],problems:string[]=[]) {
    setBusy(false);setErrors(problems);exclude(new Set());setLetters(messages)
  }
  async function parse(files: File[]) {
    choose('file')
    const token=++last.current
    if (files.length>50||files.reduce((n,f)=>n+f.size,0)>40*1024*1024) {
      setErrors([tr('Choose up to 50 messages totaling 40 MB per batch.')])
      return
    }
    setBusy(true)
    const incoming: Letter[]=[], problems: string[]=[]
    for(const file of files){
      if(token!==last.current)return
      try {
        const {parseFile}=await import('./parse.ts')
        incoming.push(await parseFile(file))
      } catch(err){problems.push(file.name+' · '+ (err instanceof Error?known(err.message):tr('Couldn’t read this file')))}
    }
    if(token===last.current)preview(incoming,problems)
  }
  useEffect(()=>{if(files?.length)void parse(files)},[files])
  const parsePaste=async ()=>{
    if(busy)return
    const token=++last.current
    setBusy(true);setErrors([])
    try{
      const {parseRaw,analyze}=await import('./parse.ts')
      const email=from.trim().match(/<([^<>]+)>$/)?.[1]||from.trim()
      const addr=isAddress(email)?email:''
      const name=from.replace(/<[^<>]+>$/,'').trim()
      const message=!from&&!subject&&/^(from|subject|received|delivered-to):/im.test(text)&&/\r?\n\r?\n/.test(text)?
        await parseRaw(text):analyze({from:name===addr?'':name,address:addr,subject,text})
      if(token===last.current)preview([message])
    }catch(error){if(token===last.current)preview([],[error instanceof Error?known(error.message):tr('Couldn’t read this message')])}
  }
  async function fetchRemote() {
    if (busy || !remoteAvailable || !secret.current) return
    if (!provider || !isAddress(email)) {setErrors([tr('Enter a Gmail, iCloud, QQ or 163 address.')]);return}
    const code=secret.current.value.trim()
    if (!code) {secret.current.focus();setErrors([tr('Enter an app password or authorization code.')]);return}
    secret.current.value=''
    const token=++last.current
    const controller=new AbortController()
    remote.current=controller
    setBusy(true);setErrors([])
    try{
      const res=window.breeze ? undefined : await fetch('/api/preview',{
        method:'POST', headers:{'Content-Type':'application/json','X-Breeze-Local':'preview'},
        cache:'no-store',mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
        redirect:'error', signal:controller.signal,body:JSON.stringify({email,code})
      })
      const data= res ? await res.json() : await window.breeze!.preview(email,code)
      if(remote.current===controller) remote.current=null
      if (last.current!==token) return
      if ((res && !res.ok) || !Array.isArray(data.letters)) {preview([],[data.error?known(data.error):tr('Couldn’t fetch mail. Try again later.')]);return}
      preview(data.letters, data.skipped?[tr('Skipped {0} due to size, removal or an unreadable format.',qty(data.skipped,'message'))]:
        !data.letters.length?[tr('Your inbox is empty.')]:[])
    } catch {
      if(token===last.current)preview([],[tr('Couldn’t reach the mail service. Try again or import files instead.')])
    }
  }
  const seen = new Set(existing.map(l=>l.id))
  const duplicates=letters.map(l=>{if(seen.has(l.id))return true;seen.add(l.id);return false})
  const available=duplicates.filter(v=>!v).length
  const selected=letters.filter((_,i)=>!duplicates[i]&&!excluded.has(i))
  const count=selected.length
  const closed=()=>{stop();dismiss()}
  const subtitle=openPreview?available?tr('{0} selected. Confirm to save to your local inbox.',count):tr('These messages are already in your local inbox.'):
    mode==='remote'?tr('Preview the latest {0} messages without marking them as read.',recentLimit):tr('Preview messages before saving them to your local inbox. Demo mail stays separate.')
  return <Sheet title={openPreview?tr('Review messages'):tr('Import mail')} headingIcon={<ImportIcon size={34} color="#4586ee"/>}
      subtitle={subtitle} className="import-dialog" lock={committing} onClose={closed}>
    <section className="sheet-scroll" key={openPreview?'preview':'form'}>
      {openPreview?<div className="import-results">
        {available>1&&<button role="checkbox" aria-checked={count===available||(count?'mixed':false)} className="select-all" onClick={()=>exclude(new Set(count===available?letters.map((_,i)=>i):[]))}>
          <SelectBox active={count===available} mixed={count>0&&count<available}/>{tr('Select all')}<span>{tr('{0} of {1} selected',count,available)}</span></button>}
        {letters.map((l,i)=><button key={i} className="import-line" role="checkbox" aria-checked={!duplicates[i]&&!excluded.has(i)}
            disabled={duplicates[i]} onClick={()=>{const next=new Set(excluded);if(next.has(i))next.delete(i);else next.add(i);exclude(next)}}>
          <SelectBox active={!duplicates[i]&&!excluded.has(i)}/><Avatar l={l} size={33}/>
          <span className="import-copy"><b>{l.subject}</b><small>{senderLabel(l)}{l.listId?' · '+l.listId:l.action&&l.action!==l.subject?' · '+l.action:''}</small></span>
          <span className={clsx('mail-kind',!duplicates[i]&&l.kind)}>{duplicates[i]?tr('Duplicate'):matchesRule(l,rules)?tr('Auto-archive'):tr(kinds[l.kind])}</span>
        </button>)}
      </div>:<>
        <div className="segments import-tabs">
          <button aria-pressed={mode==='file'} onClick={()=>choose('file')}><FileText size={16}/>{tr('Files')}</button>
          <button aria-pressed={mode==='paste'} onClick={()=>choose('paste')}><Pencil size={16}/>{tr('Paste')}</button>
          {remoteAvailable&&<button aria-pressed={mode==='remote'} onClick={()=>choose('remote')}><Inbox size={16}/>{tr('Mailbox')}</button>}
        </div>
        {mode==='remote'?<div className="paste-inputs remote-inputs" onKeyDown={e=>{
          if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void fetchRemote()}
        }}>
          <Field label={tr('Email address')}><input value={email} type="email" inputMode="email" autoComplete="off" spellCheck={false} placeholder="you@example.com" maxLength={254} disabled={busy} onChange={ev=>setEmail(ev.target.value)}/></Field>
          <p className="mail-server">{provider&&isAddress(email)?known(provider.title)+' · '+provider.host:tr('Personal Gmail, iCloud, QQ and 163 accounts')}</p>
          <Field label={tr('App password')}><input type="password" ref={secret} autoComplete="off" placeholder={tr('App password or authorization code')} maxLength={256} disabled={busy} spellCheck={false}/></Field>
          <p className="import-hint">{tr('Enable IMAP and create an app password with your provider. Never enter your regular account password.')}</p>
        </div>:mode==='paste'?<div className="paste-inputs">
          <Field label={tr('From')}><input value={from} placeholder={tr('Name or email address (optional)')} maxLength={240} onChange={ev=>setFrom(ev.target.value)}/></Field>
          <Field label={tr('Subject')}><input value={subject} placeholder={tr('Subject (optional)')} maxLength={320} onChange={ev=>setSubject(ev.target.value)}/></Field>
          <Field label={tr('Message')}><textarea rows={5} value={text} maxLength={120000} placeholder={tr('Paste a message to preview its action…')} onChange={ev=>setText(ev.target.value)}/></Field>
        </div>:<>
          <input ref={pick} type="file" accept=".eml,.txt" multiple hidden aria-label={tr('Choose mail files')} onChange={ev=>{
            const files=Array.from(ev.target.files||[])
            if(files.length)void parse(files)
            ev.target.value=''
          }}/>
          <button data-kubai-trigger="" className="drop-zone" disabled={busy} onClick={()=>pick.current?.click()}>
            <Tray size={49} color="#4b8cf1" trigger="parent"/>
            <b>{busy?tr('Reading…'):tr('Choose files or drop them here')}</b>
            <span>{tr('.eml or .txt · Up to 8 MB per file')}</span>
          </button>
          <p className="import-hint">{tr('Use Download message or Save as in your mail app to get an .eml file. Import up to 50 files at once.')}</p>
        </>}
      </>}
      {errors.length>0 && <p className="notice danger-text" role="alert">{errors.join('\n')}</p>}
      <div className="hint-row"><ShieldCheck size={17}/><span>{mode==='remote'&&!openPreview?
        tr('Breeze Mail connects from this device and uses the app password once without saving it. Your provider controls its permissions.'):
        ai?tr('AI actions will check imported mail automatically. Attachments and detected sign-in codes stay here.'):
        tr('Only message text, sender details and attachment names are saved locally. Remote images stay blocked.')}</span></div>
    </section>
    <footer className="sheet-foot">
      {openPreview?<><Button tone="quiet" onClick={()=>choose(mode)}><ArrowLeft size={15}/>{tr('Back')}</Button><i/>
        {available>0?<Button tone="main" busy={committing} disabled={!count} onClick={()=>{setCommitting(true);importLetters(selected)}}>{tr('Import {0}',qty(count,'message'))}</Button>:
          <Button tone="main" onClick={()=>switchBox('local')}>{tr('Open local inbox')}</Button>}</>:
        <><i/><Button onClick={closed}>{tr('Cancel')}</Button>{mode==='remote'?<Button tone="main" onClick={fetchRemote} busy={busy}>{busy?tr('Fetching…'):tr('Fetch preview')}{!busy&&<ArrowRight size={15}/>}</Button>:
          mode==='paste'?<Button tone="main" onClick={parsePaste} busy={busy} disabled={!text.trim()}>{tr('Preview')}<ArrowRight size={15}/></Button>:
          <Button tone="main" busy={busy} onClick={()=>pick.current?.click()}><Upload size={16}/>{tr('Choose files')}</Button>}</>}
    </footer>
  </Sheet>
}
