import {useState} from 'react'
import {tr} from './i18n.ts'
import {Check,ChevronRight,Inbox} from './icons.ts'
import {colors,identityFor,mailboxIdentities,toneColor} from './identities.ts'
import type {MailAccount} from './mailAccounts.ts'
import type {Letter} from './model.ts'
import {pref,useData} from './store.ts'
import {useMail} from './sync.ts'
import {Button,Field,Options} from './ui.tsx'

export function Dot({color}:{color:string}){
  return <span aria-hidden className="mailbox-dot" style={{backgroundColor:color}}/>
}

export function MailboxLabel({mail,full=false,selected}:{mail:Partial<Pick<Letter,'accountId'|'mailboxId'|'copies'|'folder'|'previous'>>,full?:boolean,selected?:string}){
  const accounts=useMail(s=>s.accounts)
  const labels=useData(s=>s.labels)
  if(!mail.accountId)return null
  const ids=mailboxIdentities(accounts,labels,mail)
  if(!ids.length)return null
  const primary=ids.find(item=>item.id===selected)||ids[0]
  if(!full&&accounts.length<2&&!labels[primary.id]?.label)return null
  if(!full&&selected===primary.id&&ids.length===1)return null
  const sent=!mail.folder||mail.folder==='sent'||mail.previous==='sent'
  const describe=(item:typeof primary)=>item.name===item.email?item.email:item.name+' · '+item.email
  const title=tr(sent?'Sent from':'Received in')+' · '+ids.map(describe).join(', ')
  if(full)return <div className="mailbox-list">
    <span>{tr(sent?'Sent from':'Received in')}</span>
    {ids.map(item=><span className="mailbox-badge" key={item.id}><Dot color={item.color}/><bdi>{describe(item)}</bdi></span>)}
  </div>
  return <span className="mailbox-badge" title={title} aria-label={title} role="img">
    <Dot color={primary.color}/><bdi>{primary.name}</bdi>{ids.length>1&&<span>+{ids.length-1}</span>}
  </span>
}

export function MailboxFilter({active,choose}:{active?:string,choose:(id?:string)=>void}){
  const accounts=useMail(s=>s.accounts)
  const labels=useData(s=>s.labels)
  const options=accounts.map(a=>identityFor(a,labels))
  const current=options.find(a=>a.id===active)
  const name=current?.name||tr('All mailboxes')
  return <Options className="sender-options" label={tr('Filter by mailbox')+' · '+name}
    items={[{name:tr('All mailboxes'),icon:<Inbox size={16}/>,checked:!current,run:()=>choose()},
      ...options.map(a=>({name:a.name===a.email?a.email:a.name+' · '+a.email,
        icon:<Dot color={a.color}/>,checked:a.id===active,run:()=>choose(a.id)}))]}
    trigger={<button type="button" className="btn line mailbox-filter" title={name}>
      {current?<Dot color={current.color}/>:<Inbox size={16}/>}<bdi>{name}</bdi><ChevronRight size={13}/>
    </button>}/>
}

export function LabelEditor({account,back}:{account:MailAccount,back:()=>void}){
  const current=useData(s=>s.labels[account.id])
  const [tone,select]=useState(current?.tone??0)
  const [label,rename]=useState(current?.label||'')
  function save(){
    const value=label.replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()
    pref(s=>({labels:{...s.labels,[account.id]:{tone,label:value}}}))
    back()
  }
  return <section className="label-editor" aria-label={tr('Mailbox label and color')+' · '+account.email}
    onKeyDown={e=>{if(e.key==='Escape'&&!e.nativeEvent.isComposing){e.preventDefault();e.stopPropagation();back()}}}>
      <Field label={tr('Mailbox label')}><input autoFocus value={label} maxLength={24} autoComplete="off"
        placeholder={tr('Work or Personal')} onChange={e=>rename(e.target.value)}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing)save()}}/></Field>
      <p>{tr('Only on this device. Your sender name stays the same.')}</p>
      <div className="tone-title">{tr('Mailbox color')}</div>
      <div className="tone-choices" role="group" aria-label={tr('Mailbox color')}>
        {colors.map(([name,color],i)=><button key={color} type="button" aria-label={tr(name)} title={tr(name)}
          aria-pressed={i===tone} onClick={()=>select(i)}>
          <span style={{backgroundColor:color}}>{tone===i&&<Check size={16} strokeWidth={2.6}/>}</span>
        </button>)}
      </div>
      <div className="label-example">
        <span className="mailbox-badge"><Dot color={toneColor(tone)}/><bdi>{label.trim()||account.email}</bdi></span>
        <Button tone="quiet" onClick={back}>{tr('Cancel')}</Button><Button tone="main" onClick={save}>{tr('Save changes')}</Button>
      </div>
  </section>
}
