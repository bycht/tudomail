import {create} from 'zustand'
import clsx from 'clsx'
import {useEffect,useRef} from 'react'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {useData} from '../store.ts'
import {mailProblem,useMail} from '../sync.ts'
import {toast} from '../toast.ts'
import {useView} from '../view.ts'
import {webmailOf} from '../mailboxes.ts'
import {visit} from '../links.ts'
import {fileSize} from '../cards/bodies.tsx'

// Attachments stay on the server until they are saved. A tile shows how far that is.
type State={step:'busy'|'ok'|'bad'|'gone',done?:number}
const useClips=create<Record<string,State|undefined>>(()=>({}))
const set=(key:string,state:State|undefined)=>useClips.setState({[key]:state})
const pictures=/\.(?:png|jpe?g|gif|webp|heic|bmp|svg|tiff?)$/i,known=/\.(?:pdf|docx?|xlsx?|pptx?|csv|txt|md|rtf|zip|rar|7z|ics|eml|html?|json|pages|numbers|key|mp[34]|mov|wav|m4a|psd|ai|indd|fig|sketch|odt|ods|epub)$/i
const programs=/\.(?:exe|msi|bat|cmd|com|scr|pif|ps1|vbs?|jse?|wsf|hta|jar|reg|lnk|iso|img|dmg|pkg|appx?|apk|cpl|gadget)$/i
export const isPicture=(name:string)=>pictures.test(name)
export function clipsOf(l:Letter){
  return (l.files||[]).map((name,index)=>({name:name==='Unnamed attachment'?'':name,index,size:l.fileSizes?.[index]})).filter(f=>!l.inlineFiles?.includes(f.index))
}
export function Clips({l}:{l:Letter}){
  const files=clipsOf(l),states=useClips(),demo=useData(s=>s.box==='demo'),accounts=useMail(s=>s.accounts),file=useView(s=>s.file),hit=useRef<HTMLButtonElement>(null)
  const source=l.remote&&[{accountId:l.accountId,...l.remote},...(l.copies||[])].find(item=>accounts.some(a=>a.id===item.accountId&&!a.paused))
  useEffect(()=>{if(file?.id===l.id)hit.current?.scrollIntoView({block:'center'})},[file,l.id])
  const web=source&&webmailOf(accounts.find(a=>a.id===source.accountId)?.imapHost)
  if(!files.length)return null
  const save=async(index:number,key:string)=>{
    const mail=window.breeze?.mail
    if(states[key]?.step==='busy')return
    if(l.large&&web){void visit(web).then(ok=>{if(ok)toast(tr('Opened in the browser'),{icon:'ArrowTopRightOnSquare'})});return}
    if(states[key]?.step==='ok'&&(demo||mail?.reveal)){
      if(demo)toast(tr('Opened in its folder'),{icon:'ArrowDownTray'})
      else if(await mail!.reveal!(key).catch(()=>false))return
      else set(key,undefined)
      if(demo)return
    }
    set(key,{step:'busy',done:demo?.2:undefined})
    if(demo){
      for(const done of [.45,.7,.9]){await new Promise(r=>setTimeout(r,260));set(key,{step:'busy',done})}
      set(key,{step:'ok'})
      toast(tr('Saved to Downloads'),{icon:'ArrowDownTray'})
      return
    }
    const result=await mail!.download({accountId:source!.accountId!,uid:source!.uid,validity:source!.validity,index,sent:source!.sent,key}).catch(()=>({error:'file' as const}))
    if(result.error==='gone')set(key,{step:'gone'})
    else if(result.error){set(key,{step:'bad'});toast.error(mailProblem(result.error))}
    else if('data' in result&&result.data){set(key,{step:'ok'});toast(tr('Saved to Downloads'),{icon:'ArrowDownTray'})}
    else set(key,undefined)
  }
  return <div className="tk-clips">{files.map(({name,index,size})=>{
    const key=l.id+':'+index,state=states[key],lost=state?.step==='gone',gone=!demo&&!source||lost||!!l.large&&!web,risky=programs.test(name),dot=name.lastIndexOf('.'),has=dot>0&&name.length-dot<8
    const icon:IconName=state?.step==='ok'?'Check':state?.step==='bad'?'ExclamationTriangle':l.large?'ArrowTopRightOnSquare':risky?'ShieldExclamation':pictures.test(name)?'Photo':known.test(name)?'DocumentText':'Document'
    const how=size?fileSize(size):has?name.slice(dot+1).toUpperCase():tr('File')
    const say=lost?tr('No longer in the mailbox'):gone?tr('Only the name. The file is in your webmail'):l.large?size?tr('{0}, get it in the webmail',how):tr('Get it in the webmail'):state?.step==='busy'?state.done===undefined?tr('Saving'):tr('{0}%, {1} in total',Math.round(state.done*100),how):
      state?.step==='ok'?tr('Saved, {0}',how):state?.step==='bad'?tr('Not saved. Click to try again'):risky?tr('A program. It is saved, never opened'):name?how:size?tr('Unknown kind of file, {0}',how):tr('Unknown kind of file')
    return <button key={index} type="button" ref={file?.id===l.id&&file.index===index?hit:undefined} disabled={gone} onClick={()=>void save(index,key)}
      className={clsx('tk-clip',gone?'is-none':state?.step==='bad'?'is-bad':risky?'is-warn':file?.id===l.id&&file.index===index&&'is-hit')}>
      <span className="tk-doc">{state?.step==='busy'?state.done===undefined?<span className="tk-spin"/>:<svg className="tk-load" style={{'--p':state.done} as React.CSSProperties} viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="7.5"/><circle cx="10" cy="10" r="7.5" pathLength="1"/></svg>:<Icon name={icon}/>}</span>
      <span><b title={name||undefined}><span>{has?name.slice(0,dot):name||tr('Attachment without a name')}</span>{has?name.slice(dot):''}</b><small>{say}</small></span></button>
  })}</div>
}
