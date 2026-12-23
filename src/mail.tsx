import { useEffect, useRef, useState } from 'react'
import clsx from 'clsx'
import { toast } from 'sonner'
import { sections, kinds, folderItems, matchMail, getPhase, timeLabel, dateLabel, clock, makeDraft } from './model.ts'
import type { Draft, Letter, Kind, Section } from './model.ts'
import { view, go, openLetter, updateLetters, useDemo, useInbox, useView, dropDraft, saveDraft, show, move, restore, dismiss, removeForever, finish } from './store.ts'
import { Avatar, Button, Empty, IconButton, Options, Sheet } from './ui.tsx'
import type { Choice } from './ui.tsx'
import { StarButton, ActionButtons } from './actions.tsx'
import { MobileTop, compose } from './sidebar.tsx'
import { ArrowDown, ArrowUp, Archive, Trash, Reply, CornerDownLeft, Clock, Paperclip, MailOpen, MailUnread, Check, CheckCheck, Search, Inbox, OpenMail, ImportIcon, SquarePen, Undo, X, Tray, GoldStar, DraftIcon, Plane, BoxIcon, Bin, More, Star, ChevronRight, FindIcon, ShieldCheck, Sliders, CircleCheck } from './icons.ts'

function toggleRead(l:Letter){
  updateLetters([l.id],{read:!l.read},l.read?'已标为未读':'已标为已读')
}
function RowMenu({l}:{l:Letter}){
  const items:Choice[]=[
    {name:l.read?'标为未读':'标为已读',icon:l.read?<MailUnread size={16}/>:<MailOpen size={16}/>,run:()=>toggleRead(l)},
    {name:l.star?'取消星标':'添加星标',icon:<Star size={16}/>,run:()=>updateLetters([l.id],{star:!l.star})}
  ]
  if(l.folder==='inbox') items.push({name:'归档',icon:<Archive size={16}/>,run:()=>move([l.id],'archive')})
  if(l.folder==='archive') items.push({name:'移回收件箱',icon:<Inbox size={16}/>,run:()=>move([l.id],'inbox')})
  if(l.folder!=='trash')items.push({name:'移到回收站',icon:<Trash size={16}/>,run:()=>move([l.id],'trash'),danger:true,divider:true})
  else items.push({name:'还原邮件',icon:<Undo size={16}/>,run:()=>move([l.id],'restore')})
  return <Options items={items} label={'管理邮件 · '+l.subject} trigger={<button className="icon-btn" data-kubai-trigger=""><More size={17} trigger="parent"/></button>}/>
}
function FolderIcon({section}:{section:Section}){
  const Illustration={today:OpenMail, all:Tray,starred:GoldStar,drafts:DraftIcon,sent:Plane,archive:BoxIcon,trash:Bin}[section]
  return <Illustration size={37} color={{today:'#4081f2', all:'#3681f3',starred:'#ffb12d',drafts:'#9672e0',sent:'#488df5',archive:'#43ad8e',trash:'#8699b2'}[section]}/>
}

function DraftLine({d}:{d:Draft}) {
  const now=useView(s=>s.now)
  return <li className="mail-row draft-line">
    <button className="mail-hit" onClick={()=>show({type:'compose',draft:d})}>
      <span className="draft-avatar"><SquarePen size={17} trigger="parent"/></span>
      <span className="row-body"><span className="row-author"><b>{d.to||'未填写收件人'}</b></span>
        <span className="subject-line">{d.subject||'（无主题）'}</span><span className="preview-line">{d.text||'空白草稿'}</span>
      </span>
      <time>{timeLabel(d.time,now)}</time>
    </button>
    <div className="row-option"><IconButton label="删除草稿" onClick={()=>{dropDraft(d.id);toast('草稿已删除',{action:{label:'撤销',onClick:()=>saveDraft(d)}})}}><Trash size={16} trigger="parent"/></IconButton></div>
  </li>
}
function LetterLine({l}:{l:Letter}){
  const now=useView(s=>s.now)
  const phase=getPhase(l,now)
  const sent=l.folder==='sent'||l.previous==='sent'
  const person=sent?'发给 '+l.to:l.from
  return <li className={clsx('mail-row',!l.read&&'unread')}>
    <button className="mail-hit" onClick={()=>openLetter(l)}>
      <Avatar l={sent?{from:l.to||'我'}:l} size={39}/>
      <span className="row-body">
        <span className="row-author"><b>{person}</b>
          {l.kind!=='read'&&<em className={'mail-kind '+(phase==='done'?'complete':l.kind)}>
            {phase==='done'?l.result:phase==='later'?'稍后':l.result || kinds[l.kind]}</em>}
          {!!l.files?.length&&<Paperclip size={14}/>}
        </span>
        <span className="subject-line">{l.subject}</span>
        <span className="preview-line">{l.text||'（无正文）'}</span>
      </span>
      <time>{timeLabel(l.time,now)}</time>
    </button>
    <div className="row-option"><StarButton l={l}/><RowMenu l={l}/></div>
  </li>
}

const blank:Record<Section,[string,string]> = {
  all:['收件箱空空的','导入邮件后，原文会保留在这里。'],
  today:['今日事，今日毕',''],sent:['还没有发件记录','示例邮箱的发件记录会留在这里。'],
  drafts:['草稿箱是空的','写到一半的邮件会自动保存到这里。'],starred:['还没有星标邮件','点亮邮件旁边的星星，方便下次查找。'],
  trash:['回收站是空的','移到这里的邮件可以还原。'],archive:['还没有归档的邮件','归档可以让收件箱保持整洁。'],
}
export function Mailbox(){
  const section=useView(s=>s.section)
  const {letters,drafts}=useInbox()
  const demo=useDemo()
  const [filter,setFilter]=useState<'all'|'unread'|'action'|'attachment'>('all')
  const [query,setQuery]=useState('')
  const [limit,setLimit]=useState(40)
  const [purge,setPurge]=useState(false)
  const now=useView(s=>s.now)
  const isDraft=section==='drafts'
  const all=folderItems(letters,section)
  const hasUnread=all.some(m=>!m.read)
  const source=all.filter(l=>matchMail(l,query))
    .filter(l=>filter==='all'|| (filter==='unread'?!l.read:filter==='action'?l.kind!=='read'&&getPhase(l,now)!=='done':!!l.files?.length))
  const filtered=drafts.filter(d=>[d.to,d.subject,d.text].some(v=>v.toLowerCase().includes(query.trim().toLowerCase())))
  const filterItems=([['all','全部邮件'],['unread','仅看未读'],['action','有待办'],['attachment','带附件']] as const)
  const hasFilter=!!query||filter!=='all'
  const length=isDraft?filtered.length:source.length
  const localSent=!demo&&section==='sent'
  return <div className="mail-page">
    <MobileTop/>
    <div className="core">
      <header className="folder-title">
        <FolderIcon section={section}/>
        <h1>{sections[section]}</h1><span>{length}</span><i/>
        {section==='trash'&&all.length>0?
          <Button className="clear-trash" tone="red" onClick={()=>setPurge(true)}><Trash size={15}/>清空回收站</Button>:
          section==='drafts'?<Button tone="main" onClick={compose}><SquarePen size={15}/>写邮件</Button>:
            section==='all'&&hasUnread?<Button tone="quiet" onClick={()=>updateLetters(all.filter(l=>!l.read).map(l=>l.id),{read:true},'已将收件箱全部标为已读')}><CheckCheck size={16}/>全部已读</Button>:null}
      </header>
      {purge&&<div className="confirm-trash"><p>将永久移除回收站内的 {all.length} 封邮件，无法撤销。</p>
        <Button onClick={()=>setPurge(false)}>取消</Button><Button tone="danger" onClick={()=>{removeForever(all.map(l=>l.id));setPurge(false)}}>确认清空</Button></div>}
      {!localSent&&<div className="mail-tools">
        <label className="quick-find"><Search size={18} strokeWidth={1.8}/><input type="text" aria-label={'搜索'+sections[section]} value={query} placeholder={'搜索'+sections[section]} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setQuery('')}}/>
          {query&&<IconButton label="清除搜索" onClick={()=>setQuery('')}><X size={16}/></IconButton>}</label>
        {!isDraft&&<Options label={'筛选邮件 · '+filterItems.find(([id])=>filter===id)?.[1]} items={filterItems.map(([id,name])=>({name,checked:filter===id,run:()=>setFilter(id)}))}
          trigger={<button data-kubai-trigger="" className="btn line"><Sliders size={16} trigger="parent"/>{filterItems.find(([id])=>filter===id)?.[1]}</button>}/>}
      </div>}
      {length?<><ul className="mail-list">{isDraft?filtered.slice(0,limit).map(d=><DraftLine key={d.id} d={d}/>):source.slice(0,limit).map(l=><LetterLine key={l.id} l={l}/>)}</ul>
        {limit<length&&<Button className="show-more" onClick={()=>setLimit(limit+40)}>加载更多</Button>}</>:
        <Empty icon={section==='all'&&!hasFilter?<ImportIcon size={57} color="#548ef5"/>:<OpenMail size={57} color="#548ef5"/>}
          title={hasFilter?'没有符合条件的邮件':localSent?'发件记录由邮件客户端保存':blank[section][0]}
          text={hasFilter?'可以换一个关键词或清除筛选。':localSent?'信风会为你保留本机草稿，实际发送请在邮件客户端完成。':blank[section][1]}>
          {hasFilter?<Button onClick={()=>{setFilter('all');setQuery('')}}>清除筛选</Button>:
            section==='all'?<Button tone="main" onClick={()=>show({type:'import'})}>导入邮件</Button>:
              localSent?<Button onClick={()=>go('drafts')}>查看草稿</Button>:null}
        </Empty>}
    </div>
  </div>
}

export function MailReader({letter:l}:{letter:Letter}){
  const {letters,drafts}=useInbox()
  const now=useView(s=>s.now)
  const demo=useDemo()
  const [confirmDel,setConfirmDel]=useState(false)
  const replied=letters.filter(m=>m.reference===l.id && m.folder==='sent')
  const original=letters.find(m=>m.id===l.reference)
  const sent=l.folder==='sent'||l.previous==='sent'
  const phase=getPhase(l,now)
  const action=l.kind!=='read'&&l.folder==='inbox'
  const parent=()=>show({type:'compose',draft:drafts.find(d=>d.parent===l.id)||makeDraft(l)})
  const moveOut=()=>{move([l.id],l.folder==='archive'?'inbox':'archive');dismiss()}
  const mark=()=>{toggleRead(l); if(l.read) dismiss()}
  const choices: Choice[]=[
    {name:l.read?'标为未读':'标为已读',icon:l.read?<MailUnread size={16}/>:<MailOpen size={16}/>,run:mark},
  ]
  if(!sent&&l.folder!=='trash'){
    choices.push({name:'回复发件人',icon:<Reply size={16}/>,run:parent})
    if(action&&phase!=='done')choices.push({name:'标为已完成',icon:<Check size={16}/>,run:()=>{finish([l.id],'已处理');dismiss()}})
    if(action&&phase!=='pending')choices.push({name:'移回待处理',icon:<Undo size={16}/>,run:()=>{restore([l.id]);dismiss()}})
  }
  if(l.folder!=='trash')choices.push({name:'移到回收站',icon:<Trash size={16}/>,run:()=>{move([l.id],'trash');dismiss()},divider:true,danger:true})
  const kindChoices=(['read','reply','offer','newsletter'] as Kind[]).map(key=>({
    name:kinds[key],checked:l.kind===key,run:()=>{
      if(l.kind===key)return
      updateLetters([l.id],{kind:key,action:l.subject,link:undefined,extra:undefined,expires:undefined,code:undefined,later:undefined,result:undefined,finished:undefined},'已更改邮件类型')
    }
  }))
  return <Sheet title={sent?'发件详情':'邮件原文'} kind="drawer" className="reader" actions={<div className="reader-actions">
    <StarButton l={l}/>
    {action&&phase!=='done'&&<IconButton label="稍后提醒" onClick={()=>show({type:'snooze',ids:[l.id]})}><Clock size={18} trigger="parent"/></IconButton>}
    {!sent&&l.folder!=='trash'&&<IconButton label={l.folder==='archive'?'移回收件箱':'归档'} onClick={moveOut}>{l.folder==='archive'?<Inbox size={18}/>:<Archive size={18} trigger="parent"/>}</IconButton>}
    <Options label="邮件操作" items={choices}/>
  </div>}>
    <section className="sheet-scroll">
      <h2 className="mail-title">{l.subject}</h2>
      <div className="reader-from">
        <Avatar l={l} size={43}/><div><b>{l.from}</b><span>{l.address}</span></div>
        <time>{dateLabel(l.time)} {clock(l.time)}</time>
      </div>
      {sent&&<p className="recipient">收件人　{l.to}</p>}
      {l.replyTo&&l.replyTo!==l.address&&<div className="hint-row">回复地址与发件地址不同。回复至 {l.replyTo}</div>}
      {!demo&&l.folder==='inbox'&&<div className="reader-safety">
        <ShieldCheck size={15}/>本机文本预览
        <Options label={'更改邮件类型 · '+kinds[l.kind]} items={kindChoices} trigger={<button>{kinds[l.kind]}<ChevronRight size={14}/></button>}/>
      </div>}
      <div className="mail-text">{l.text||'（无正文）'}</div>
      {l.files?.map((file,i)=><p className="file-name" key={i}><Paperclip size={16}/>{file}<small>只保留文件名</small></p>)}
      {original&&<button className="related" onClick={()=>openLetter(original)}><Reply size={15}/>查看来信 · {original.subject}</button>}
      {replied.map(reply=><div className="mail-previous" key={reply.id}><p>我的回复 · {timeLabel(reply.time,now)}</p><div>{reply.text}</div></div>)}
    </section>
    {l.folder==='trash'?<footer className="sheet-foot">
      {confirmDel?<><span>彻底删除这封邮件？</span><i/><Button onClick={()=>setConfirmDel(false)}>取消</Button><Button tone="danger" onClick={()=>{removeForever([l.id]);dismiss()}}>删除</Button></>:
        <><Button tone="red" onClick={()=>setConfirmDel(true)}>彻底删除</Button><i/><Button onClick={()=>{move([l.id],'restore');dismiss()}}><Undo size={15}/>还原</Button></>}
    </footer>:!sent&&<footer className="sheet-foot reader-foot">
      {action&&phase==='done'?<><span className="result-badge"><CircleCheck size={15}/>{l.result}</span><i/>{l.kind==='otp'?<ActionButtons l={l} location="letter"/>:<Button onClick={parent}><Reply size={16}/>回复</Button>}</>:
        action?<ActionButtons l={l} location="letter"/>:<Button tone="main" onClick={parent}><Reply size={16}/>回复</Button>}
    </footer>}
  </Sheet>
}

export function Lookup({initial='',index=0}:{initial?:string,index?:number}){
  const {letters}=useInbox()
  const [input,setInput]=useState(initial)
  const [pick,setPick]=useState(index)
  const drill=(l:Letter)=>{
    view({overlay:{type:'search',query:input,index:pick}})
    openLetter(l)
  }
  const now=useView(s=>s.now)
  const list=useRef<HTMLDivElement>(null)
  const results=letters.filter(l=>l.folder!=='trash'&&matchMail(l,input)).sort((a,b)=>b.time-a.time).slice(0,input?80:6)
  useEffect(()=>{list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest'})},[pick])
  return <Sheet title="搜索邮件" kind="spotlight" autofocus>
    <label className="spot-input"><Search size={21} strokeWidth={1.7}/><input autoComplete="off" data-focus="" role="combobox" aria-label="搜索关键词" aria-controls="search-list" aria-autocomplete="list" aria-expanded="true" aria-activedescendant={results[pick]?'pick-'+pick:undefined}
      placeholder="搜索发件人、主题或正文" value={input} onChange={ev=>{setInput(ev.target.value);setPick(0)}} onKeyDown={ev=>{
        if(ev.nativeEvent.isComposing || !results.length) return
        if(ev.key==='Enter'){ev.preventDefault();drill(results[pick]||results[0])}
        if(ev.key==='ArrowDown'||ev.key==='ArrowUp'){ev.preventDefault();setPick((pick+(ev.key==='ArrowDown'?1:-1)+results.length)%results.length)}
      }}/>{input&&<IconButton label="清空搜索" onClick={()=>{setInput('');setPick(0)}}><X size={16}/></IconButton>}
    </label>
    <div aria-live="polite" className="lookup-meta">{input?`匹配 ${results.length} 封邮件${results.length===80?'（仅显示前 80 封）':''}`:'最近的邮件'}</div>
    <div className="lookup-results" ref={list} role="listbox" id="search-list" aria-label="匹配的邮件">
      {results.map((l,i)=><button key={l.id} role="option" aria-selected={i===pick} id={'pick-'+i} tabIndex={-1}
        onPointerMove={()=>{if(i!==pick)setPick(i)}} onClick={()=>drill(l)}>
        <Avatar l={l} size={32}/><span><b>{l.subject}</b><small>{l.from} · {timeLabel(l.time,now)}</small></span>
        {i===pick&&<CornerDownLeft size={17}/>}
      </button>)}
      {!results.length&&<Empty title="没有找到邮件" icon={<FindIcon size={44} color="#6286b8"/>} text="试试发件人姓名、邮箱或更短的关键词。"/>}
    </div>
    <footer className="lookup-foot"><kbd><ArrowUp size={12}/><ArrowDown size={12}/></kbd>选择<kbd>Enter</kbd>打开<kbd>Esc</kbd>关闭</footer>
  </Sheet>
}
