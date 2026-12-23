import { useState, useRef, useEffect } from 'react'
import clsx from 'clsx'
import { useData, switchBox, dismiss, importLetters, useView } from './store.ts'
import { kinds, isAddress, matchesRule, type Letter } from './model.ts'
import { mailProvider, recentLimit } from './providers.ts'
import { Avatar, Sheet, Button, Field, SelectBox } from './ui.tsx'
import { Tray, ImportIcon, ShieldCheck, Upload, ArrowLeft, FileText, Pencil, Inbox, ArrowRight } from './icons.ts'

type Mode='file'|'paste'|'remote'
const remoteAvailable=location.protocol==='http:' && location.hostname==='127.0.0.1' &&
  document.documentElement.dataset.localMail==='enabled'

export function ImportDialog({files}:{files?:File[]}) {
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
    remote.current?.abort()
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
      setErrors(['每批最多 50 封，总大小不超过 40 MB。请分批导入。'])
      return
    }
    setBusy(true)
    const incoming: Letter[]=[], problems: string[]=[]
    for(const file of files){
      if(token!==last.current)return
      try {
        const {parseFile}=await import('./parse.ts')
        incoming.push(await parseFile(file))
      } catch(err){problems.push(file.name+' · '+ (err instanceof Error?err.message:'读取失败'))}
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
    }catch(error){if(token===last.current)preview([],[error instanceof Error?error.message:'未能识别邮件'])}
  }
  async function fetchRemote() {
    if (busy || !remoteAvailable || !secret.current) return
    if (!provider || !isAddress(email)) {setErrors(['请填写 QQ、163、Gmail 或 iCloud 邮箱地址。']);return}
    const code=secret.current.value.trim()
    if (!code) {secret.current.focus();setErrors(['请输入客户端授权码或应用专用密码。']);return}
    secret.current.value=''
    const token=++last.current
    const controller=new AbortController()
    remote.current=controller
    setBusy(true);setErrors([])
    try{
      const res=await fetch('/api/preview',{
        method:'POST', headers:{'Content-Type':'application/json','X-Breeze-Local':'preview'},
        cache:'no-store',mode:'same-origin',credentials:'omit',referrerPolicy:'no-referrer',
        redirect:'error', signal:controller.signal,body:JSON.stringify({email,code})
      })
      const data=await res.json()
      if (last.current!==token) return
      if (!res.ok || !Array.isArray(data.letters)) {preview([],[data.error||'未能取信，请稍后重试。']);return}
      preview(data.letters, data.skipped?[`有 ${data.skipped} 封邮件过大、已移走或无法解析，已跳过。`]:
        !data.letters.length?['收件箱里还没有邮件。']:[])
    } catch {
      if(token===last.current)preview([],['未能连接本机服务。请检查信风是否正在运行，或选择本机文件导入。'])
    }
  }
  const known = new Set(existing.map(l=>l.id))
  const duplicates=letters.map(l=>{if(known.has(l.id))return true;known.add(l.id);return false})
  const available=duplicates.filter(v=>!v).length
  const selected=letters.filter((_,i)=>!duplicates[i]&&!excluded.has(i))
  const count=selected.length
  const closed=()=>{stop();dismiss()}
  const subtitle=openPreview?available?`选中 ${count} 封，确认后保存在本机邮箱。`:'这些邮件已在本机邮箱里。':
    mode==='remote'?`只读获取收件箱最近 ${recentLimit} 封，不改变原邮箱的已读状态。`:'先预览，再导入本机邮箱。示例邮件会单独保留。'
  return <Sheet title={openPreview?'检查导入结果':'导入邮件'} headingIcon={<ImportIcon size={34} color="#4586ee"/>}
      subtitle={subtitle} className="import-dialog" lock={committing} onClose={closed}>
    <section className="sheet-scroll" key={openPreview?'preview':'form'}>
      {openPreview?<div className="import-results">
        {available>1&&<button role="checkbox" aria-checked={count===available||(count?'mixed':false)} className="select-all" onClick={()=>exclude(new Set(count===available?letters.map((_,i)=>i):[]))}>
          <SelectBox active={count===available} mixed={count>0&&count<available}/>全选<span>已选 {count} / {available}</span></button>}
        {letters.map((l,i)=><button key={i} className="import-line" role="checkbox" aria-checked={!duplicates[i]&&!excluded.has(i)}
            disabled={duplicates[i]} onClick={()=>{const next=new Set(excluded);if(next.has(i))next.delete(i);else next.add(i);exclude(next)}}>
          <SelectBox active={!duplicates[i]&&!excluded.has(i)}/><Avatar l={l} size={33}/>
          <span className="import-copy"><b>{l.subject}</b><small>{l.from}{l.listId?' · '+l.listId:l.action&&l.action!==l.subject?' · '+l.action:''}</small></span>
          <span className={clsx('mail-kind',!duplicates[i]&&l.kind)}>{duplicates[i]?'重复':matchesRule(l,rules)?'自动归档':kinds[l.kind]}</span>
        </button>)}
      </div>:<>
        <div className="segments import-tabs">
          <button aria-pressed={mode==='file'} onClick={()=>choose('file')}><FileText size={16}/>本机文件</button>
          <button aria-pressed={mode==='paste'} onClick={()=>choose('paste')}><Pencil size={16}/>粘贴正文</button>
          {remoteAvailable&&<button aria-pressed={mode==='remote'} onClick={()=>choose('remote')}><Inbox size={16}/>从邮箱取信</button>}
        </div>
        {mode==='remote'?<div className="paste-inputs remote-inputs" onKeyDown={e=>{
          if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();void fetchRemote()}
        }}>
          <Field label="邮箱地址"><input value={email} type="email" inputMode="email" autoComplete="off" spellCheck={false} placeholder="输入邮箱地址" maxLength={254} disabled={busy} onChange={ev=>setEmail(ev.target.value)}/></Field>
          <p className="mail-server">{provider&&isAddress(email)?provider.title+' · '+provider.host:'支持 QQ、163、Gmail 和 iCloud 的个人邮箱'}</p>
          <Field label="客户端授权码"><input type="password" ref={secret} autoComplete="off" placeholder="授权码或应用专用密码" maxLength={256} disabled={busy} spellCheck={false}/></Field>
          <p className="import-hint">请先在邮箱服务商处启用 IMAP，生成专用授权码。请勿输入账号登录密码。</p>
        </div>:mode==='paste'?<div className="paste-inputs">
          <Field label="发件人"><input value={from} placeholder="姓名或邮箱地址（可选）" maxLength={240} onChange={ev=>setFrom(ev.target.value)}/></Field>
          <Field label="邮件主题"><input value={subject} placeholder="填写主题（可选）" maxLength={320} onChange={ev=>setSubject(ev.target.value)}/></Field>
          <Field label="邮件正文"><textarea rows={5} value={text} maxLength={120000} placeholder="粘贴一封邮件，预览信风提取的行动…" onChange={ev=>setText(ev.target.value)}/></Field>
        </div>:<>
          <input ref={pick} type="file" accept=".eml,.txt" multiple hidden aria-label="选择本地邮件" onChange={ev=>{
            const files=Array.from(ev.target.files||[])
            if(files.length)void parse(files)
            ev.target.value=''
          }}/>
          <button data-kubai-trigger="" className="drop-zone" disabled={busy} onClick={()=>pick.current?.click()}>
            <Tray size={49} color="#4b8cf1" trigger="parent"/>
            <b>{busy?'正在读取…':'点击选择或拖入邮件文件'}</b>
            <span>支持 .eml 和 .txt，单个文件最大 8 MB</span>
          </button>
          <p className="import-hint">在原邮箱里打开一封邮件，选择「下载邮件」或「另存为」即可获得 .eml 文件。每次可导入 50 封。</p>
        </>}
      </>}
      {errors.length>0 && <p className="notice danger-text" role="alert">{errors.join('\n')}</p>}
      <div className="hint-row"><ShieldCheck size={17}/><span>{mode==='remote'&&!openPreview?
        '信风通过此电脑上的本机服务连接邮箱，授权码只用于本次取信，不保存。授权码本身的权限由邮箱服务商决定。':
        '正文、发件信息和附件名称保存在当前浏览器。信风不下载远程图片，不保存附件内容。请在个人设备上使用。'}</span></div>
    </section>
    <footer className="sheet-foot">
      {openPreview?<><Button tone="quiet" onClick={()=>choose(mode)}><ArrowLeft size={15}/>返回</Button><i/>
        {available>0?<Button tone="main" busy={committing} disabled={!count} onClick={()=>{setCommitting(true);importLetters(selected)}}>导入 {count} 封邮件</Button>:
          <Button tone="main" onClick={()=>switchBox('local')}>查看本机邮箱</Button>}</>:
        <><i/><Button onClick={closed}>取消</Button>{mode==='remote'?<Button tone="main" onClick={fetchRemote} busy={busy}>{busy?'取信中…':'取信并预览'}{!busy&&<ArrowRight size={15}/>}</Button>:
          mode==='paste'?<Button tone="main" onClick={parsePaste} busy={busy} disabled={!text.trim()}>预览结果<ArrowRight size={15}/></Button>:
          <Button tone="main" busy={busy} onClick={()=>pick.current?.click()}><Upload size={16}/>选择文件</Button>}</>}
    </footer>
  </Sheet>
}
