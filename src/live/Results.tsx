import {useState} from 'react'
import {toast} from 'sonner'
import {tr,language} from '../i18n.ts'
import {makeDraft,type Letter} from '../model.ts'
import {inbox,saveDraft,show,useInbox} from '../store.ts'
import {Button,CopyButton} from '../ui.tsx'
import {Copy,Download,Reply} from '../icons.ts'
import type {ViewOutput} from './markup.ts'

async function save(text:string){
  if(window.breeze){
    const ok=await window.breeze.saveText?.(text).catch(()=>false)
    if(ok)toast.success(tr('Text saved'))
    else if(ok===undefined)toast.error(tr('Couldn’t save the text. You can copy it instead.'))
  }else{
    const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'}))
    const link=document.createElement('a')
    link.download='Tudo Mail.txt'
    link.href=url
    link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),5000)
  }
}

export function Results({letter,items,preview,disabled}:{letter:Letter,items:ViewOutput[],preview:boolean,disabled:boolean}){
  const [open,pick]=useState(-1)
  const existing=useInbox().drafts.find(d=>d.parent===letter.id)
  const item=items[open]
  const drafting=item?.kind==='reply'
  const canDraft=letter.folder==='inbox'&&!letter.result
  const review=(i:number)=>{
    const output=items[i]
    if(!preview&&canDraft&&output.kind==='reply'&&!inbox().drafts.some(d=>d.parent===letter.id)){
      const draft={...makeDraft(letter),text:output.text}
      saveDraft(draft)
      show({type:'compose',draft})
      return
    }
    pick(i===open?-1:i)
  }
  if(!items.length)return null
  return <div className="live-results">
    <div className="live-actions">
      {items.map(({kind,label},i)=>{
        const Icon=kind==='reply'?Reply:kind==='copy'?Copy:Download
        const destination=tr(kind==='reply'?'Open draft':kind==='copy'?'Copy':'Save as text')
        return <Button key={i} disabled={disabled} tone={i?'line':'main'} onClick={()=>review(i)} title={destination}>
          <Icon size={16} trigger="parent"/><span>{(language()!=='en'&&/^[a-z ]+$/i.test(label))||
            /发送|已提交|下单|付款|予約済|送信|^(?:send|pay|purchase|book)\b/i.test(label)?destination:label||destination}</span>
        </Button>
      })}
    </div>
    {item&&!disabled&&<div className="live-document">
      <small>{tr(drafting&&existing?'Your existing draft was kept. Copy this suggestion or continue editing your draft.':'Check the text before using it.')}</small>
      <pre aria-label={tr('Generated content')}>{item.text}</pre>
      {!preview&&<div className="live-actions">
        {drafting&&existing&&<Button onClick={()=>show({type:'compose',draft:existing})}>{tr('Open draft')}</Button>}
        {item.kind==='save'&&<Button tone="soft" onClick={()=>void save(item.text)}><Download size={15}/>{tr('Save as text')}</Button>}
        <CopyButton value={item.text} quiet/>
      </div>}
    </div>}
  </div>
}
