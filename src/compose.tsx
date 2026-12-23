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
    if(hasChanges&&touched) toast('已保存到草稿箱')
  }
  function remove(){
    if(hasChanges && !discard) {setDiscard(true);return}
    dropDraft(form.id);end()
    if(hasChanges) toast('已丢弃草稿',{action:{label:'撤销',onClick:()=>saveDraft(form)}})
  }
  function send(){
    if (!isAddress(form.to)) { setWarning('请输入一个完整的收件邮箱地址');return }
    if (!form.text.trim()) {setWarning('邮件正文还没写好');textArea.current?.focus();return}
    if (!demo) {
      const uri=draftUri(form)
      if(!uri || uri.length>8000) {setWarning('正文较长，请复制到邮件客户端。草稿已经保留。');return}
      window.location.href=uri
      setWarning('请在邮件客户端确认发送。信风已保留草稿。')
      return
    }
    if (sending.current) return
    sending.current=true
    if(sendDemo(form)) end()
    else sending.current=false
  }
  const saved=useView(s=>s.saved)
  return <form className={inline?'inline-edit editor':'editor'} onSubmit={ev=>{ev.preventDefault();send()}} onKeyDown={ev=>{
    if(ev.nativeEvent.isComposing) return
    if((ev.ctrlKey||ev.metaKey)&&ev.key==='Enter'){ev.preventDefault();send()}
    if(inline && ev.key==='Escape') {ev.preventDefault();ev.stopPropagation();close()}
  }}>
    {inline?<div className="inline-top"><span>回复 {parent?.from}</span><i/>
      <IconButton label="在新窗口编辑" onClick={()=>{end();show({type:'compose',draft:form})}}><Expand size={15} trigger="parent"/></IconButton>
      <IconButton label="收起回复" onClick={close}><X size={17} trigger="parent"/></IconButton>
    </div>:<>
      <label className="address-line"><span>收件人</span><input data-focus={!form.to?'':undefined} value={form.to} maxLength={260} inputMode="email" autoComplete="off" placeholder="name@example.com" onChange={ev=>edit({to:ev.target.value})}/></label>
      <label className="address-line"><span>主题</span><input maxLength={320} value={form.subject} placeholder="添加主题" onChange={ev=>edit({subject:ev.target.value})}/></label>
    </>}
    <textarea data-focus={!inline&&form.to?'':undefined} ref={textArea} rows={inline?3:8} placeholder={parent?'写下你的回复…':'写下想说的话…'} aria-label={parent?'回复正文':'邮件正文'} value={form.text} maxLength={65000} onChange={ev=>edit({text:ev.target.value})}/>
    {!!parent?.suggestions && <div className="quick-replies"><Sparkles size={15} color="#7797ee" trigger="none"/>
      {parent.suggestions.map((s,i)=><button type="button" key={s} onClick={()=>{
        const current=form.text.trimEnd()
        const preset=parent.suggestions?.some(phrase=>phrase===current)
        edit({text:!current||preset?s:current.endsWith(s)?current:current+'\n'+s})
        textArea.current?.focus()
      }}>{['可以参加','换个时间','这次不便'][i]||s}</button>)}</div>}
    {warning && <p role="status" className="notice">{warning}</p>}
    <div className="edit-controls">
      {discard?<><span>丢弃这份草稿？</span><i/><Button tone="quiet" onClick={()=>setDiscard(false)}>取消</Button><Button tone="danger" onClick={remove}>丢弃</Button></>:<>
        <IconButton label="丢弃草稿" onClick={remove}><Trash size={17} trigger="parent"/></IconButton>
        <span className="edit-save">{hasChanges&&saved?<><Check size={13}/>草稿已保存</>:demo?'仅在示例邮箱内发送':'由邮件客户端确认发送'}</span>
        <i/>
        {!demo && !!form.text && <CopyButton value={form.text} quiet label="复制正文"/>}
        <Button type="submit" tone="main" disabled={!canSend && inline && !form.text.trim()}>
          {demo?<Send size={16} trigger="parent"/>:<ExternalLink size={16} trigger="parent"/>}{demo?'模拟发送':'打开邮件客户端'}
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
  return <Sheet title={parent?'回复 '+parent.from:'写邮件'} className="compose-card" subtitle={demo?'示例邮箱 · 邮件只会保存在本机':'本机邮箱 · 发送前会交给默认邮件客户端'} autofocus headingIcon={<NewLetter color="#327eff" size={34}/>}>
    <Editor draft={draft} parent={parent} end={dismiss}/>
  </Sheet>
}
