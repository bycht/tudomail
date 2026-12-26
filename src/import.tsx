import { tr, known, qty } from './i18n.ts'
import { useState, useRef, useEffect } from 'react'
import clsx from 'clsx'
import { useData, show, switchBox, dismiss, importLetters, useView } from './store.ts'
import { importKinds, kinds, isAddress, matchesRule, type Letter } from './model.ts'
import { senderLabel } from './samples.ts'
import { importDirection, parties } from './contacts.ts'
import { addressList } from './recipients.ts'
import { mailProvider, recentLimit } from './providers.ts'
import { Avatar, Sheet, Button, Field, SelectBox } from './ui.tsx'
import { Tray, ImportIcon, ArrowLeft, FileText, Pencil, Inbox, ArrowRight } from './icons.ts'

type Mode='file'|'paste'|'remote'
const remoteAvailable=!!window.breeze || location.protocol==='http:' && location.hostname==='127.0.0.1' &&
  document.documentElement.dataset.localMail==='enabled'

export function ImportDialog({files}:{files?:File[]}) {
  const [mode,setMode]=useState<Mode>('file')
  const [from,setFrom]=useState('')
  const [subject,setSubject]=useState('')
  const [text,setText]=useState('')
  const [email,setEmail]=useState('')
  const secret=useRef<HTMLInputElement>(null)
  const [letters,setLetters]=useState<Letter[]>([])
  const [own,setOwn]=useState('')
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
    setOwn('')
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
        incoming.push(await parseFile(file,!!window.breeze?.mail.unsubscribe))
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
        await parseRaw(text,undefined,undefined,!!window.breeze?.mail.unsubscribe):analyze({from:name===addr?'':name,address:addr,subject,text})
      if(token===last.current)preview([message])
    }catch(error){if(token===last.current)preview([],[error instanceof Error?known(error.message):tr('Couldn’t read this message')])}
  }
  async function fetchRemote() {
    if (busy || !remoteAvailable || !secret.current) return
    if (!provider || !isAddress(email)) {setErrors([tr(window.breeze?.mail&&isAddress(email)?'Add an IMAP account for this address.':'Enter a Gmail, iCloud, QQ or 163 address.')]);return}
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
  const imported=mode!=='remote'&&letters.some(l=>l.to||l.cc)
  const previewList=imported?letters.map(l=>importDirection(l,own)):letters
  const kindsByRow=importKinds(existing,previewList)
  const duplicates=kindsByRow.map(kind=>kind==='duplicate')
  const available=duplicates.filter(v=>!v).length
  const restoring=kindsByRow.some((kind,i)=>kind==='format'&&!excluded.has(i))
  const selected=previewList.filter((_,i)=>!duplicates[i]&&!excluded.has(i))
  const invalidOwn=imported&&!!own.trim()&&(!addressList(own).length||addressList(own).some(a=>
    !isAddress(a)||!previewList.some(l=>l.folder==='sent'&&l.address.toLowerCase()===a.toLowerCase())))
  const count=selected.length
  const closed=()=>{stop();dismiss()}
  const subtitle=openPreview&&!available?tr('Already imported'):undefined
  return <Sheet title={openPreview?tr('Review messages'):tr('Import mail')} headingIcon={<ImportIcon size={34} color="#4586ee"/>}
      subtitle={subtitle} className="import-dialog" lock={committing} onClose={closed}>
    <section className="sheet-scroll" key={openPreview?'preview':'form'}>
      {openPreview?<div className="import-results">
        {imported&&<details className="sent-import" open={!!own||undefined}>
          <summary>{tr('Identify my sent mail')}</summary>
          <Field label={tr('My sending addresses in these files')}><input type="text" value={own} autoComplete="off"
            placeholder="me@example.com" maxLength={1024} onChange={e=>setOwn(e.target.value)}/></Field>
          <small>{tr(invalidOwn?'Enter a From address found in these files.':'Messages from these addresses go to Sent. Separate addresses with commas.')}</small>
        </details>}
        {available>1&&<button role="checkbox" aria-checked={count===available||(count?'mixed':false)} className="select-all" onClick={()=>exclude(new Set(count===available?letters.map((_,i)=>i):[]))}>
          <SelectBox active={count===available} mixed={count>0&&count<available}/>{tr('Select all')}<span>{tr('{0} of {1} selected',count,available)}</span></button>}
        {previewList.map((l,i)=><button key={i} className="import-line" role="checkbox" aria-checked={!duplicates[i]&&!excluded.has(i)}
            disabled={duplicates[i]} onClick={()=>{const next=new Set(excluded);if(next.has(i))next.delete(i);else next.add(i);exclude(next)}}>
          <SelectBox active={!duplicates[i]&&!excluded.has(i)}/><Avatar localOnly l={l.folder==='sent'?{from:parties(l)[0]||l.from,address:parties(l)[0]}:l} size={33}/>
          <span className="import-copy"><b>{l.subject}</b><small>{l.folder==='sent'?tr('To {0}',l.to||l.cc||''):senderLabel(l)}{l.listId?' · '+l.listId:l.action&&l.action!==l.subject?' · '+l.action:''}</small></span>
          <span className={clsx('mail-kind',kindsByRow[i]==='new'&&l.kind)}>{duplicates[i]?tr('Duplicate'):kindsByRow[i]==='format'?tr('Restore formatting'):l.folder==='sent'?tr('Sent'):matchesRule(l,rules)?tr('Auto-archive'):tr(kinds[l.kind])}</span>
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
          {provider&&isAddress(email)&&<span className="mail-server">{known(provider.title)}</span>}
          <Field label={tr('App password or authorization code')}><input type="password" ref={secret} autoComplete="off" placeholder="••••••••••••" maxLength={256} disabled={busy} spellCheck={false}/></Field>
        </div>:mode==='paste'?<div className="paste-inputs">
          <Field label={tr('From')}><input value={from} placeholder={tr('Name or email address (optional)')} maxLength={240} onChange={ev=>setFrom(ev.target.value)}/></Field>
          <Field label={tr('Subject')}><input value={subject} placeholder={tr('Subject (optional)')} maxLength={320} onChange={ev=>setSubject(ev.target.value)}/></Field>
          <Field label={tr('Message')}><textarea rows={5} value={text} maxLength={120000} placeholder={tr('Message')} onChange={ev=>setText(ev.target.value)}/></Field>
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
        </>}
      </>}
      {errors.length>0 && <p className="notice danger-text" role="alert">{errors.join('\n')}</p>}
    </section>
    {(openPreview||mode!=='file')&&<footer className="sheet-foot">
      {openPreview?<><Button tone="quiet" onClick={()=>choose(mode)}><ArrowLeft size={15}/>{tr('Back')}</Button><i/>
        {available>0?<Button tone="main" busy={committing} disabled={!count||invalidOwn} onClick={()=>{setCommitting(true);importLetters(selected)}}>{tr(restoring?'Confirm {0}':'Import {0}',qty(count,'message'))}</Button>:
          <Button tone="main" onClick={()=>switchBox('local')}>{tr('Open local inbox')}</Button>}</>:
        mode==='remote'?<>
          {window.breeze?.mail&&<Button tone="quiet" onClick={()=>show({type:'mailSetup'})}>{tr('Add account')}</Button>}<i/>
          <Button tone="main" onClick={fetchRemote} disabled={!email.trim()} busy={busy}>{busy?tr('Fetching…'):tr('Preview latest {0}',recentLimit)}{!busy&&<ArrowRight size={15}/>}</Button></>:
          <><i/><Button onClick={closed}>{tr('Cancel')}</Button><Button tone="main" onClick={parsePaste} busy={busy} disabled={!text.trim()}>{tr('Preview')}<ArrowRight size={15}/></Button></>}
    </footer>}
  </Sheet>
}
