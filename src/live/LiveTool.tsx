import {useEffect,useRef,useState,type ReactNode} from 'react'
import {tr} from '../i18n.ts'
import {canDesign,visibleView} from '../actionPolicy.ts'
import {Pencil,RotateCcw,Sparkles,Check} from '../icons.ts'
import {Button,IconButton} from '../ui.tsx'
import {inbox,updateLetters,useAI,useData,useDemo} from '../store.ts'
import type {Letter} from '../model.ts'
import {excerpt,providerNames,viewGoal} from '../prepared.ts'
import type {MailExcerpt} from '../prepared.ts'
import {designView} from '../assistant.ts'
import {runView} from './run.ts'
import {inspectView,startView,type ChangeSet,type Snapshot} from './session.ts'
import {sourceLimit,viewSource,type LiveView,type ViewEvent} from './program.ts'
import {Scene} from './Scene.tsx'
import {Results} from './Results.tsx'
import type {ViewOutput} from './markup.ts'
import {alternate,isReplay} from './examples.ts'

type Props={letter:Letter,cardReply?:(draft:ViewOutput|undefined,disabled:boolean)=>ReactNode}
function RunningView({letter,program,preview,onState,onReady,cardReply}:Props&{
  program:LiveView,preview:boolean,onState:(state:string)=>void,onReady?:(ready:boolean)=>void
}){
  const [snapshot,render]=useState<Snapshot|null>()
  const [invalid,reject]=useState(false)
  const [values,reflect]=useState<ChangeSet>(()=>new Map())
  const [busy,pending]=useState(false)
  const session=useRef<ReturnType<typeof startView>>(null)
  const current=useRef(onState)
  current.current=onState
  const {source,state}=program
  const saved=useRef(state)
  const [rev,restart]=useState(0)
  // The feed and reader can show the same email. Reload edits made by another
  // instance without re-mounting the field that the user is typing into.
  useEffect(()=>{
    if(state!==saved.current){saved.current=state;restart(n=>n+1)}
  },[state])
  useEffect(()=>{
    pending(false)
    reject(false)
    onReady?.(false)
    render(undefined)
    reflect(new Map())
    const instance=session.current=startView({source,state:saved.current},runView,(frame,edited)=>{
      // A bad edit rolls back to the last usable screen. Keep the fields
      // available so the reader can fix it without rebuilding the whole tool.
      if(frame||!edited)render(frame||null)
      reject(edited&&!frame)
      onReady?.(!!frame)
      reflect(new Map())
      pending(false)
      if(frame&&edited){
        saved.current=frame.state
        current.current(frame.state)
      }
    })
    return ()=>instance.dispose()
  },[source,rev,onReady])
  const edit=(event:ViewEvent)=>{
    pending(true)
    onReady?.(false)
    if(event.type==='input')reflect(old=>new Map(old).set(event.name,event.value))
    session.current?.edit(event)
  }
  if(snapshot===undefined)return <div className="live-warming" aria-busy="true"/>
  if(!snapshot)return <p role="status" className="live-error">{tr('Couldn’t run this view. The original email is intact.')}</p>
  return <>
    <Scene tree={snapshot.tree} values={values} edit={edit}/>
    {invalid&&<p role="status" className="live-error">{tr('That change didn’t work. Your last values are still here. Try another value.')}</p>}
    {cardReply?cardReply(snapshot.tree.outputs.find(item=>item.kind==='reply'),busy||invalid):
      <Results letter={letter} items={snapshot.tree.outputs} disabled={busy||invalid} preview={preview}/>}
  </>
}

function Designer({letter,cancel,ready}:Props&{cancel:()=>void,ready:(view:LiveView)=>void}){
  const demo=useDemo()
  const [input,write]=useState(demo?letter.live?.source||'':letter.live?.goal||'')
  const [working,setWorking]=useState(false)
  const [correcting,correct]=useState(false)
  const [error,warn]=useState('')
  const task=useRef<AbortController>(null)
  const {account,designing}=useAI()
  useEffect(()=>()=>task.current?.abort(),[])
  const submit=async()=>{
    if(working||!input.trim())return
    warn('')
    if(!demo&&!viewGoal(input)){warn(tr('Leave out contact details, links and secrets.'));return}
    const controller=task.current=new AbortController()
    const stale=()=>controller.signal.aborted
    setWorking(true)
    correct(false)
    let issue:MailExcerpt['retryView']
    try{
      for(let pass=0;pass<(demo?1:2);pass++){
        if(stale())return
        if(pass){
          if(useAI.getState().account!==account||useData.getState().box!=='local')break
          correct(true)
        }
        const result=demo?undefined:await designView(letter,input,controller.signal,pass?(issue??true):undefined)
        if(stale())return
        const sample=demo&&viewSource(input)
        const view=sample?{source:sample}:result&&'live' in result?result.live:undefined
        if(result&&'error' in result&&result.error!=='invalid'){
          warn(tr('The model is unavailable. Your current view is unchanged.'))
          return
        }
        if(view&&await inspectView(view,runView,stale,kind=>{issue=kind})){
          if(!stale()&&(demo||useAI.getState().account===account))ready(view)
          return
        }
      }
      if(!stale())warn(tr('Couldn’t build a working preview. Try a more specific request.'))
    }catch{
      if(!stale())warn(tr('The model is unavailable. Your current view is unchanged.'))
    }finally{if(!stale())setWorking(false)}
  }
  const label=tr(demo?'Inspect example':'Describe what you want to do with this email.')
  return <div className="live-request">
    <textarea autoFocus value={input} onChange={e=>write(e.target.value)} onKeyDown={e=>{
      if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();void submit()}
      if(e.key==='Escape'){e.stopPropagation();cancel()}
    }} disabled={working} aria-label={label} placeholder={label} spellCheck={false}
      maxLength={demo?sourceLimit:600} rows={demo?9:3} className={demo?'live-code':''}/>
    <small>{demo?tr('Edit locally. This example does not contact a model.'):
      tr('Only the subject, latest message and this request go to {0}. Inputs and drafts stay here. One retry if the preview fails.',account.base|| (account.provider?providerNames[account.provider]:'AI'))}</small>
    {error&&<p role="alert" className="live-error">{error}</p>}
    <div className="live-actions">
      <Button tone="soft" busy={working} disabled={!input.trim()||!!designing} onClick={()=>void submit()}>
        {!working&&<Sparkles size={15}/>}{working?tr(correcting?'Trying a simpler view…':'Preparing a new view…'):tr('Build preview')}
      </Button>
      <Button tone="quiet" onClick={cancel}>{tr('Cancel')}</Button>
    </div>
  </div>
}

export function LiveTool({letter:l,cardReply}:Props){
  const demo=useDemo()
  const [editing,edit]=useState(false)
  const [candidate,propose]=useState<LiveView>()
  const [applicable,allowApply]=useState(false)
  const {account,busy,progress}=useAI()
  const saved=visibleView(l,demo)
  const live=candidate||saved
  const allowed=demo?!!l.live:!!window.breeze?.ai&&!busy&&!!account.provider&&!account.error&&
    l.folder==='inbox'&&!l.result&&!l.code&&l.kind!=='otp'&&!l.history&&!progress.has(l.id)&&
    (!account.since||(l.arrived||0)>=account.since)&&!!excerpt(l)&&canDesign(l)
  if(!live&&!allowed)return null
  const change=(state?:string)=>{
    if(!live)return
    if(candidate){propose({...candidate,state});return}
    if((useData.getState().box==='demo')!==demo)return
    const current=inbox().letters.find(m=>m.id===l.id)
    if(current?.live?.source!==live.source||current.text!==l.text)return
    updateLetters([l.id],{live:{...live,state}},state===undefined?tr('Inputs reset'):undefined)
  }
  const accept=()=>{
    if(!candidate||!allowed||!applicable)return
    const current=inbox().letters.find(m=>m.id===l.id)
    if(!current||current.text!==l.text||current.live?.source!==l.live?.source)return
    const promote=l.kind==='read'
    updateLetters([l.id],{live:candidate,...(promote?{kind:'action' as const,action:l.subject,reviewed:'manual' as const,
      plan:{title:l.subject,action:'complete' as const,blocks:[],detail:'',draft:''}}:{})},tr('Action updated'))
    propose(undefined)
  }
  if(cardReply&&demo&&saved)return <div className="live-tool">
    <RunningView letter={l} program={saved} preview={false} onState={change} cardReply={cardReply}/>
  </div>
  const modification=tr(demo?'Inspect example':saved?'Adjust with AI':'Design an action')
  const variant=demo&&l.live&&!candidate&&!editing&&alternate(l.live.source)
  return <div className={'live-tool'+(candidate?' live-preview':'')+(!live&&!editing?' live-optional':'')}>
    <div className="live-toolbar">
      {live&&<span><Sparkles size={14}/>{tr(candidate?'New view · Try it before applying':demo?isReplay(live.source)?'Offline replay · No model request':'Interactive example':'Local tool · Check the result. No external changes.')}</span>}
      {live?.state&&!editing&&<IconButton label={tr('Reset inputs')} onClick={()=>change()}><RotateCcw size={14}/></IconButton>}
      {variant&&<button className="live-modify live-switch" onClick={()=>propose({source:variant.source})}>{tr(variant.label)}</button>}
      {allowed&&!candidate&&!editing&&<button className="live-modify" onClick={()=>edit(true)}>
        {live?<Pencil size={13}/>:<Sparkles size={15}/>}{modification}</button>}
    </div>
    {editing&&allowed&&<Designer letter={l} cancel={()=>edit(false)} ready={view=>{edit(false);propose(view)}}/>}
    {live&&<RunningView key={String(!!candidate)+live.source} letter={l} program={live} preview={!!candidate}
      onReady={candidate?allowApply:undefined} onState={change}/>}
    {candidate&&<div className="live-actions live-accept">
      <Button tone="main" onClick={accept} disabled={!allowed||!applicable}><Check size={15}/>{tr('Use this version')}</Button>
      <Button tone="quiet" onClick={()=>propose(undefined)}>{tr('Keep current')}</Button>
    </div>}
  </div>
}
