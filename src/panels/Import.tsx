import {useEffect,useMemo,useRef,useState} from 'react'
import clsx from 'clsx'
import {known,tr} from '../i18n.ts'
import {bareSubject,importKinds,isAddress,type Letter} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Seg,Spin} from '../ui/parts.tsx'
import {IdleOctopus} from '../brand/Octopus.tsx'
import {importDirection} from '../contacts.ts'
import {importLetters,pref,useData} from '../store.ts'
import {useView,view} from '../view.ts'
import {closeOver} from '../stage.ts'
import {go,showSample} from '../nav.ts'
import {dateOf} from '../when.ts'
import {spacedEnd} from '../cards/words.ts'
import {pickFiles} from '../outgoing.ts'
import {toast} from '../toast.ts'
import {personOf} from './people.ts'
import {Over} from './Over.tsx'
import {onShut} from './shut.ts'

// Bringing in old mail from files. Everything is read on this computer.
const atOnce=50,total=40*1024*1024
const shut=()=>closeOver('drop',()=>view({drop:undefined}))
export function ImportBox(){
  const drop=useView(s=>s.drop)
  return drop?<Box files={drop}/>:null
}
function Box({files}:{files:File[]}){
  const local=useData(s=>s.local),[tab,show]=useState<'file'|'paste'>('file'),[reading,read]=useState(0),[letters,setLetters]=useState<Letter[]>([]),[skip,setSkip]=useState<number[]>([]),[bads,setBads]=useState<string[]>([]),[mine,setMine]=useState('')
  const [from,setFrom]=useState(''),[subject,setSubject]=useState(''),[text,setText]=useState(''),[busy,setBusy]=useState(false),turn=useRef(0)
  useEffect(()=>onShut('drop',()=>{turn.current++;void shut()}))
  useEffect(()=>()=>{turn.current++},[])
  const parse=async(list:File[])=>{
    if(!list.length)return
    const token=++turn.current
    show('file')
    setBads([])
    if(list.length>atOnce||list.reduce((n,f)=>n+f.size,0)>total){setBads([tr('Too many at once. Take at most 50 emails, 40 MB together')]);return}
    read(list.length)
    const found:Letter[]=[],problems:string[]=[],{parseFile}=await import('../parse.ts')
    for(const file of list){
      if(token!==turn.current)return
      try{found.push(await parseFile(file,!!window.breeze?.mail.unsubscribe))}
      catch(e){problems.push(/\.(?:eml|txt)$/i.test(file.name)?tr('“{0}” can’t be read: {1}',file.name,e instanceof Error?known(e.message).replace(/[.。]$/,''):tr('maybe it is not complete')):tr('“{0}” is not an email',file.name))}
    }
    if(token!==turn.current)return
    read(0)
    setLetters(found)
    setSkip([])
    setBads(problems.slice(0,4))
  }
  useEffect(()=>{void parse(files)},[files])
  const rows=useMemo(()=>letters.map(l=>importDirection(l,mine)),[letters,mine]),kinds=importKinds(local.letters,rows)
  const good=rows.filter((_,i)=>kinds[i]!=='duplicate'&&!skip.includes(i))
  // Files from an old mailbox hold sent mail too. One click says whose address it is.
  const senders=useMemo(()=>{
    const n=new Map<string,number>()
    for(const l of letters)if(l.to||l.cc)n.set(l.address.toLowerCase(),(n.get(l.address.toLowerCase())||0)+1)
    const to=new Set(letters.flatMap(l=>[l.to,l.cc].join(',').toLowerCase().split(',').map(s=>s.trim()))),all=[...n].filter(([a])=>isAddress(a)).sort((a,b)=>b[1]-a[1])
    const both=all.filter(([a])=>to.has(a))
    return (both.length?both:all.length===1&&letters.length>1?all:[]).slice(0,3).map(([a])=>a)
  },[letters])
  const save=(list:Letter[])=>{
    const sample=useData.getState().box==='demo'
    const {added,restored}=importLetters(list),n=added.length+restored
    void shut().then(()=>{
      pref({welcomed:true})
      view({settings:undefined,welcome:false})
      if(sample)showSample(false)
      go('inbox')
      toast(n===1?tr('Imported 1 email into the inbox'):tr('Imported {0} emails into the inbox',n),{icon:'ArrowDownTray'})
    })
  }
  const paste=async()=>{
    if(!text.trim()||busy)return
    const token=++turn.current
    setBusy(true)
    try{
      const {parseRaw,analyze}=await import('../parse.ts')
      const address=from.trim().match(/<([^<>]+)>$/)?.[1]||from.trim(),addr=isAddress(address)?address:'',name=from.replace(/<[^<>]+>$/,'').trim()
      const raw=!from&&!subject&&/^(from|subject|received|delivered-to):/im.test(text)&&/\r?\n\r?\n/.test(text)
      const letter=raw?await parseRaw(text,undefined,undefined,!!window.breeze?.mail.unsubscribe):analyze({from:name===addr?'':name,address:addr,subject,text})
      if(token===turn.current)save([letter])
    }catch(e){if(token===turn.current){setBusy(false);setBads([e instanceof Error?known(e.message):tr('It can’t be read')])}}
  }
  const now=Date.now(),isPaste=tab==='paste',off=isPaste?!text.trim()||busy:!good.length
  return <Over name="drop" shut={tr('Close')} onShut={()=>{turn.current++;void shut()}} z={52}><section className="tk-dialog" role="dialog" aria-label={tr('Import mail')} data-box="" style={{width:480,gap:14}}
    onDragOver={e=>e.preventDefault()} onDrop={e=>{if(e.dataTransfer.files.length){e.preventDefault();e.stopPropagation();void parse([...e.dataTransfer.files])}}}>
    <header className="tk-line"><h2 style={{flex:1,fontSize:16,lineHeight:'20px',fontWeight:700}}>{tr('Import mail')}</h2><Seg small label={tr('Where from')} value={tab} onPick={t=>{turn.current++;show(t);read(0);setLetters([]);setBads([])}} options={[{key:'file',label:tr('Files')},{key:'paste',label:tr('Paste')}]}/></header>
    {!isPaste&&!letters.length&&!reading&&<button className="tk-drop" type="button" onClick={()=>void pickFiles(true,'.eml,.txt,message/rfc822,text/plain').then(parse)}><Icon name="ArrowDownTray" size={22}/><b>{tr('Drop .eml files here, or click to choose')}</b><span>{tr('.eml and .txt, 50 emails at a time, 8 MB each')}</span></button>}
    {!!reading&&<div className="tk-drop" style={{cursor:'default'}}><span className="tk-spin" style={{width:22,height:22}}/><b>{reading===1?tr('Reading 1 file'):tr('Reading {0} files',reading)}</b><span>{tr('All on this computer, nothing is uploaded')}</span></div>}
    {isPaste&&<><div className="tk-line"><label className="tk-field" style={{flex:1}}><input type="text" value={from} placeholder={tr('Who sent it, can stay empty')} onChange={e=>setFrom(e.target.value)} aria-label={tr('Who sent it')}/></label><label className="tk-field" style={{flex:1}}><input type="text" value={subject} placeholder={tr('Subject, can stay empty')} onChange={e=>setSubject(e.target.value)} aria-label={tr('Subject')}/></label></div>
      <label className="tk-field is-note"><textarea rows={7} value={text} placeholder={tr('Paste the email here. The whole source works too, the sender is found by itself')} onChange={e=>setText(e.target.value)} aria-label={tr('The email')}/></label></>}
    {!isPaste&&!!rows.length&&<div className="tk-picks">{rows.map((l,i)=>{
      const dup=kinds[i]==='duplicate',sent=l.folder==='sent',on=!dup&&!skip.includes(i),name=bareSubject(l.subject)||tr('(no subject)')
      return <label key={i} className={clsx('tk-mi',dup&&'is-dim')}><input className="tk-box" type="checkbox" checked={on} disabled={dup} onChange={()=>setSkip(on?[...skip,i]:skip.filter(x=>x!==i))} aria-label={tr('Select {0}',name)}/><span className="tk-drop-row"><b>{name}</b><small>{sent?tr('To{0}',spacedEnd(l.toName||personOf(local,l.to||'')?.name||l.to||'')):l.from}{tr(', ')}{dateOf(l.time,now)}</small></span>
        <span className={clsx('tk-tag',dup?'':sent?'is-main':'is-ok')}>{dup?tr('here already'):sent?tr('Sent'):kinds[i]==='format'?tr('now with layout'):tr('new')}</span></label>
    })}</div>}
    {!!bads.length&&<div className="tk-note is-bad" style={{alignItems:'flex-start',padding:'11px 14px'}}><Icon name="ExclamationTriangle"/><span>{bads.map((b,i)=><span key={i} style={{display:'block'}}>{b}</span>)}</span></div>}
    {!isPaste&&!!rows.length&&!!senders.length&&<div className="tk-label"><span>{tr('Which address is yours')}</span><div className="tk-wish">{senders.map(a=><button key={a} type="button" aria-pressed={mine===a} onClick={()=>setMine(mine===a?'':a)}>{a}</button>)}<button type="button" aria-pressed={!mine} onClick={()=>setMine('')}>{tr('None of them')}</button></div><span className="tk-help">{tr('What it sent goes to Sent')}</span></div>}
    <footer><Btn tone="quiet" onClick={()=>{turn.current++;void shut()}}>{tr('Cancel')}</Btn><Btn tone="pri" disabled={off} onClick={()=>isPaste?void paste():save(good)}>{busy&&<Spin/>}{!isPaste&&good.length?good.length===1?tr('Import 1 email'):tr('Import {0} emails',good.length):tr('Import')}</Btn></footer></section></Over>
}
/** While a file hangs over the window. */
export function DropHint(){
  return useView(s=>s.dragging)?<div className="tk-over" style={{zIndex:53,pointerEvents:'none'}}><span className="tk-scrim"/><div className="tk-drop is-over tk-drop-big"><IdleOctopus size={168}/><b>{tr('Let go to import')}</b><span>{tr('.eml and .txt, 50 emails at a time')}</span></div></div>:null
}
