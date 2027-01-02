import {useEffect,useState} from 'react'
import {tr} from '../i18n.ts'
import {Btn,Mark,Spin} from '../ui/parts.tsx'
import {Icon} from '../design/icons.tsx'
import {Octopus} from '../brand/Octopus.tsx'
import {reopen,startOver,useData,useStorage} from '../store.ts'
import {useMail} from '../sync.ts'
import {copyAndSay} from '../links.ts'
import {figure} from '../cards/words.ts'
import {toast} from '../toast.ts'
import {ownThings,readKept} from '../safe.ts'

/** The mail on this computer can't be read. What was kept apart is shown, the rest is received again. */
export function Rescue(){
  const {broken,again}=useStorage(),[kept]=useState(readKept),[boxes,count]=useState(0),[busy,work]=useState(false)
  const known=useMail(s=>s.accounts.length),got=useData(s=>s.local.letters.length),total=again??kept?.count??0
  useEffect(()=>{void window.breeze?.mail.list().then(r=>{if(r.data)count(r.data.length)}).catch(()=>{})},[broken])
  const n=known||boxes,drafts=kept?.drafts.length||0,own=kept?ownThings(kept):0,going=again!==undefined
  const enter=()=>useStorage.setState({again:undefined})
  useEffect(()=>{if(going&&total>0&&got>=total)enter()},[going,got,total])
  const line=(label:string,sub:string,mark:'ok'|'wait'|'busy')=><li>{mark==='busy'?<Spin/>:mark==='ok'?<Mark ok/>:<Mark off><Icon name="ArrowPath" size={12}/></Mark>}<span>{label}</span><small>{sub}</small></li>
  const title=going?tr('Receiving it all again'):tr('The mail on this computer can’t be opened')
  return <section className="tk-rescue" role="alertdialog" aria-label={title}><Octopus className="tk-rescue-octo"/><h1>{title}</h1><p>{going?tr('The latest comes first. What is due today is back in a few minutes.'):tr('The file with your mail is damaged. Everything is still in your mailbox, it only has to be received again.')}</p>
    {going&&total>0&&<div className="tk-prog" role="progressbar" aria-label={tr('How much has arrived')}><i style={{width:Math.min(100,Math.max(2,got/total*100))+'%'}}/></div>}
    <ul>{line(tr('Mailboxes and passwords'),going?tr('{0} mailboxes',n):tr('{0} mailboxes, all there',n),'ok')}{line(tr('Drafts'),going?drafts===1?tr('1 draft'):tr('{0} drafts',drafts):tr('{0} drafts, recovered',drafts),'ok')}
      {line(tr('Notes, pictures, rules'),going?tr('{0} things',own):tr('{0} things, recovered',own),'ok')}{line(tr('Emails'),going?total?tr('{0} of {1} emails',figure(got),figure(total)):tr('{0} emails',figure(got)):tr('{0} emails, to be received again',figure(total)),going?'busy':'wait')}</ul>
    <div className="tk-line">{going?<Btn size="l" onClick={enter}>{tr('Look inside already')}</Btn>:<><Btn size="l" tone="pri" disabled={busy} onClick={()=>{work(true);void startOver().finally(()=>work(false))}}>{tr('Receive again')}</Btn>
      <Btn size="l" disabled={busy} onClick={()=>{work(true);void reopen().then(ok=>{if(!ok)toast.error(tr('It still can’t be opened'))}).finally(()=>work(false))}}>{tr('Try to open it again')}</Btn></>}</div>
    {!going&&<button className="tk-err" type="button" onClick={()=>void copyAndSay(broken||'',tr('Copied, just send it to us'))}>{tr('Copy the error')}</button>}</section>
}
