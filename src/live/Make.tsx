import {useEffect,useRef,useState} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Ib,Mark} from '../ui/parts.tsx'
import {Octopus} from '../brand/Octopus.tsx'
import {inbox,updateLetters,useAI,useData,useDemo} from '../store.ts'
import {useView,view} from '../view.ts'
import {change} from '../stage.ts'
import {openMenu} from '../menus.ts'
import {replyTo} from '../pen.ts'
import {copyAndSay,copyText} from '../links.ts'
import {toast} from '../toast.ts'
import {designView} from '../assistant.ts'
import {aiTrouble} from '../aiState.ts'
import {canDesign,visibleView} from '../actionPolicy.ts'
import {excerpt,viewGoal,type MailExcerpt} from '../prepared.ts'
import {cardSpec} from '../cards/older.ts'
import {money} from '../cards/words.ts'
import {momentOf} from '../cards/spec.ts'
import {sampleTool} from '../demo/tools.ts'
import {runView} from './run.ts'
import {inspectView,startView,type ChangeSet,type Snapshot} from './session.ts'
import {sourceLimit,viewSource,type LiveView,type ViewEvent} from './program.ts'
import type {ViewOutput} from './markup.ts'
import {Scene} from './Scene.tsx'

// A small tool made for one email: say what it should do, try it, keep it or change it.
type Step='ask'|'busy'|'done'|'failed'|'nokey'|'tune'|'code'|'kept'
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms))
const shortened=(goal='')=>{
  const first=goal.split('\n')[0].trim()
  return first.length>(/[\u3040-\u9fff]/.test(first)?10:24)?first.slice(0,/[\u3040-\u9fff]/.test(first)?9:22)+'…':first||tr('Tool')
}
export function Make({l}:{l:Letter}){
  const demo=useDemo(),{account,busy:connecting}=useAI(),asked=useView(s=>s.tool),saved=visibleView(l,demo),able=demo||!!account.provider&&!connecting
  const [step,go]=useState<Step>(saved?'kept':able?'ask':'nokey'),[text,type]=useState(''),[candidate,offer]=useState<LiveView>(),[at,setAt]=useState(0),[problem,warn]=useState(''),[code,setCode]=useState(''),[wrong,setWrong]=useState('')
  const task=useRef<AbortController>(undefined),tool=candidate??saved,plan=account.provider==='chatgpt'
  useEffect(()=>()=>task.current?.abort(),[])
  useEffect(()=>{if(step==='nokey'&&able)go('ask')},[able])
  useEffect(()=>{if(asked==='ask'&&step==='kept'){type('');go(able?'ask':'nokey')}},[asked])
  const shut=()=>{task.current?.abort();offer(undefined);if(saved){go('kept');view({tool:undefined})}else change(()=>view({tool:undefined}))}
  const start=async(request:string,base?:LiveView)=>{
    const goal=(base?.goal&&step==='tune'?base.goal+'\n':'')+request.trim()
    if(!request.trim()||task.current&&!task.current.signal.aborted&&step==='busy')return
    setWrong('')
    if(!demo&&(!viewGoal(goal)||!canDesign(l,goal))){setWrong(tr('Leave out contact details, links and passwords'));return}
    if(!demo&&!excerpt(l)){warn(tr('This email can’t be given to AI'));go('failed');return}
    const controller=task.current=new AbortController(),gone=()=>controller.signal.aborted
    warn('')
    setAt(1)
    go('busy')
    // Asking is a deliberate choice, so mail from before the connection may be read for it.
    const since=account.since??0
    if(!demo&&(l.history||(l.arrived||0)<since))updateLetters([l.id],{history:undefined,arrived:Date.now(),reviewed:l.reviewed??'manual'})
    let issue:MailExcerpt['retryView'],failure=''
    for(let pass=0;pass<(demo?1:2);pass++){
      if(demo)await pause(1100)
      const current=inbox().letters.find(x=>x.id===l.id)??l
      const result=demo?{live:sampleTool(l,request)}:await designView(current,goal,controller.signal,pass?issue??true:undefined).catch(()=>({error:'offline' as const}))
      if(gone())return
      if('error' in result&&result.error!=='invalid'){failure=aiTrouble(useAI.getState().account)?.text??tr('AI did not answer. Try again in a moment');break}
      const made='live' in result?result.live:undefined
      if(!made){if(demo){failure=tr('The sample can only make what is suggested. With your own mail, say anything you like.');break}continue}
      setAt(2)
      if(demo)await pause(900)
      const good=await inspectView(made,runView,gone,kind=>{issue=kind}).catch(()=>undefined)
      if(gone())return
      if(good){offer(made);go('done');return}
      setAt(1)
    }
    warn(failure||tr('Tried twice, the numbers never matched the email.'))
    go('failed')
  }
  const keep=()=>{
    if(!candidate)return
    const undo=updateLetters([l.id],{live:candidate})
    offer(undefined)
    go('kept')
    view({tool:undefined})
    toast(tr('It stays with this email now'),{icon:'CheckCircle',undo:()=>{undo();view({tool:undefined})}})
  }
  const remember=(state?:string)=>{
    if(candidate)offer({...candidate,state})
    else if(saved)updateLetters([l.id],x=>x.live?.source===saved.source?{...x,live:{...saved,state}}:x)
  }
  const drop=()=>{
    if(!saved||candidate){offer(undefined);shut();return}
    const undo=updateLetters([l.id],{live:undefined})
    view({tool:undefined})
    toast(tr('Taken off this email'),{icon:'Trash',undo})
  }
  const menu=(el:Element)=>openMenu(el,[{label:tr('Change the tool'),icon:'PencilSquare',go:()=>{type('');go('tune')}},{label:tr('See how it works'),icon:'CodeBracket',go:()=>{setCode(tool!.source);setWrong('');go('code')}},
    {label:tr('Back to the first numbers'),icon:'ArrowPath',go:()=>remember()},{rule:true},{label:tr('Take it off'),icon:'Trash',bad:true,go:drop}],{width:176,name:tr('Tool')})
  const run=async()=>{
    const source=viewSource(code),good=source&&await inspectView({source},runView,()=>false).catch(()=>undefined)
    if(!source||!good){setWrong(tr('It does not run like this. What you had is still there'));return}
    if(candidate){offer({...candidate,source,state:undefined});go('done')}
    else if(saved){updateLetters([l.id],{live:{...saved,source,state:undefined}});go('kept')}
  }
  const spec=cardSpec(l),due=momentOf(spec?.due??spec?.start)
  const wishes=[spec?.amount?tr('Split {0} between people',money(spec.amount,spec.unit)):demo?'':tr('Compare the options'),tr('Make a checklist'),due?tr('Count the days left'):''].filter(Boolean)
  const head=(title:string,more?:boolean,close:()=>void=shut)=><header><Octopus/><b>{title}</b>{more?<Ib icon="EllipsisHorizontal" label={tr('More about the tool')} tip={false} onClick={e=>menu(e.currentTarget)}/>:<Ib icon="XMark" label={tr('Close')} tip={false} onClick={close}/>}</header>
  const box=(hint:string)=><label className={clsx('tk-field',wrong&&'is-bad')} style={{height:64,alignItems:'flex-start',padding:'10px 12px'}}><textarea rows={2} value={text} maxLength={400} placeholder={hint} aria-label={hint} autoFocus onChange={e=>{type(e.target.value);setWrong('')}}
    onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void start(text,tool)}}}/></label>
  const chips=(list:string[])=><div className="tk-wish">{list.map(w=><button key={w} type="button" onClick={()=>type(w)}>{w}</button>)}</div>
  const bad=wrong&&<p className="tk-help is-bad" style={{margin:0}}><Icon name="ExclamationTriangle" size={14}/>{wrong}</p>
  const running=tool&&<Running key={tool.source} l={l} tool={tool} remember={remember}/>
  const steps=[tr('Email read'),tr('Write the maths'),tr('Try it out')]
  return <section className="tk-make" data-make="">
    {step==='ask'&&<>{head(tr('Make a tool'))}{box(tr('Say what you want, one line will do'))}{bad}{chips(wishes)}<footer><Btn tone="pri" disabled={!text.trim()} onClick={()=>void start(text)}>{tr('Make it')}</Btn><span className="tk-sub">{demo||plan?tr('Uses the ChatGPT plan you connected'):tr('Uses your API key, paid by use')}</span></footer></>}
    {step==='busy'&&<><header><Octopus className="tk-float"/><b>{tr('Making it')}</b><Btn tone="quiet" size="s" onClick={()=>{task.current?.abort();go(tool?candidate?'done':'kept':'ask')}}>{tr('Stop')}</Btn></header>
      <ul className="tk-tasks">{steps.map((label,i)=><li key={label} className={i>at?'is-off':undefined}>{i<at?<Mark ok/>:i>at?<Mark off>{i+1}</Mark>:<span className="tk-spin" style={{margin:'0 2px'}}/>}<span>{label}</span></li>)}</ul></>}
    {step==='done'&&tool&&<>{head(shortened(tool.goal),true)}{running}<footer><Btn tone="pri" onClick={keep}>{tr('Use this one')}</Btn><Btn tone="quiet" onClick={()=>{type('');go('tune')}}>{tr('Change the tool')}</Btn></footer></>}
    {step==='kept'&&saved&&<>{head(shortened(saved.goal),true)}{running}</>}
    {step==='tune'&&tool&&<>{head(shortened(tool.goal),false,()=>go(candidate?'done':'kept'))}{running}{box(tr('What should be different'))}{bad}{chips([tr('Round the numbers'),tr('Put it in a table'),tr('Add a reply with the result')])}
      <footer><Btn tone="pri" disabled={!text.trim()||!able} onClick={()=>void start(text,tool)}>{tr('Change')}</Btn><Btn tone="quiet" onClick={()=>go(candidate?'done':'kept')}>{tr('Keep it as it is')}</Btn></footer></>}
    {step==='code'&&tool&&<>{head(shortened(tool.goal),false,()=>go(candidate?'done':'kept'))}<label className="tk-algo"><textarea rows={6} value={code} spellCheck={false} maxLength={sourceLimit} aria-label={tr('How it works')} onChange={e=>{setCode(e.target.value);setWrong('')}}/></label>
      {bad||<p className="tk-help">{tr('It runs on this computer only, without a connection')}</p>}<footer><Btn tone="pri" disabled={!code.trim()} onClick={()=>void run()}>{tr('Run it')}</Btn><Btn tone="quiet" onClick={()=>{setCode(tool.source);setWrong('')}}>{tr('Undo the edits')}</Btn></footer></>}
    {step==='failed'&&<>{head(tr('Nothing came of it'))}<p className="tk-dim">{problem}</p><footer><Btn onClick={()=>go(tool?'tune':'ask')}>{tr('Say it differently')}</Btn><Btn tone="quiet" disabled={!text.trim()} onClick={()=>void start(text,tool)}>{tr('Try once more')}</Btn></footer></>}
    {step==='nokey'&&<>{head(tr('No AI yet'))}<p className="tk-dim">{tr('Tools are made with your own ChatGPT plan. Connect it and you can start.')}</p><footer><Btn tone="pri" onClick={()=>{view({tool:undefined,settings:'ai'})}}>{tr('Connect an AI')}</Btn></footer></>}
  </section>
}
/** The tool itself. What is typed shows at once, the result follows from the sandbox. */
function Running({l,tool,remember}:{l:Letter,tool:LiveView,remember:(state?:string)=>void}){
  const [snapshot,render]=useState<Snapshot|null>(),[invalid,reject]=useState(false),[values,reflect]=useState<ChangeSet>(()=>new Map()),[rev,restart]=useState(0)
  const session=useRef<ReturnType<typeof startView>>(null),current=useRef(remember),{source,state}=tool,kept=useRef(state)
  current.current=remember
  // The same email can be open twice. Edits made elsewhere reload without taking the field away from the reader.
  useEffect(()=>{if(state!==kept.current){kept.current=state;restart(n=>n+1)}},[state])
  useEffect(()=>{
    reject(false)
    reflect(new Map())
    const made=session.current=startView({source,state:kept.current},runView,(frame,edited)=>{
      // A bad edit goes back to the last numbers that worked.
      if(frame||!edited)render(frame||null)
      reject(edited&&!frame)
      reflect(new Map())
      if(frame&&edited){kept.current=frame.state;current.current(frame.state)}
    })
    return ()=>made.dispose()
  },[source,rev])
  const edit=(event:ViewEvent)=>{
    if(event.type==='input')reflect(old=>new Map(old).set(event.name,event.value))
    session.current?.edit(event)
  }
  if(snapshot===undefined)return <div className="tk-bone" style={{height:72,borderRadius:12}} aria-busy="true"/>
  if(!snapshot)return <p className="tk-help is-bad" style={{margin:0}}><Icon name="ExclamationTriangle" size={14}/><span style={{flex:1}}>{tr('This tool no longer runs')}</span><button className="tk-link" type="button" onClick={()=>restart(n=>n+1)}>{tr('Try again')}</button></p>
  return <><Scene tree={snapshot.tree} values={values} edit={edit}/>
    {invalid&&<p className="tk-help is-bad" style={{margin:0}}><Icon name="ExclamationTriangle" size={14}/><span style={{flex:1}}>{tr('That could not be worked out. The last numbers are still here')}</span><button className="tk-link" type="button" onClick={()=>restart(n=>n+1)}>{tr('Try again')}</button></p>}
    {!!snapshot.tree.outputs.length&&<div className="tk-line" style={{gap:8,flexWrap:'wrap'}}>{snapshot.tree.outputs.map((o,i)=><Btn key={i} icon={o.kind==='reply'?'ArrowUturnLeft':o.kind==='copy'?'Square2Stack':'ArrowDownTray'} disabled={invalid} onClick={()=>use(l,o)}>{named(o)}</Btn>)}</div>}</>
}
// A label never promises more than the button does: nothing is sent, booked or paid here.
const named=({kind,label}:ViewOutput)=>!label||/发送|已提交|下单|付款|予約済|送信|^(?:send|pay|purchase|book)\b/i.test(label)||useData.getState().lang!=='en'&&/^[a-z ]+$/i.test(label)?
  kind==='reply'?tr('Write a reply with it'):kind==='copy'?tr('Copy'):tr('Save as text'):label
function use(l:Letter,{kind,text}:ViewOutput){
  if(kind==='copy'){void copyAndSay(text,tr('The result is copied'));return}
  if(kind==='save'){
    if(window.breeze?.saveText)void window.breeze.saveText(text).then(ok=>{if(ok)toast(tr('Saved'),{icon:'Check'})}).catch(()=>{})
    else void copyAndSay(text,tr('The result is copied'))
    return
  }
  const draft=inbox().drafts.find(d=>d.parent===l.id)
  if(!draft?.text.trim()){replyTo(l,text);return}
  // What was written already is never replaced.
  void copyText(text)
  replyTo(l)
  toast(tr('There was a draft already. The result is copied, paste it where you like'),{icon:'Square2Stack'})
}
