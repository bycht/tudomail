import {useState} from 'react'
import {formatTime,tr} from '../i18n.ts'
import type {Conversation} from '../contacts.ts'
import {setContactProfile} from '../contacts.ts'
import {Icon} from '../design/icons.tsx'
import {Badge,Btn,Ib} from '../ui/parts.tsx'
import {Face,talkWho} from '../ui/Face.tsx'
import {inbox,saveContacts,useInbox} from '../store.ts'
import {useView,view} from '../view.ts'
import {change} from '../stage.ts'
import {partName,tasksOn} from '../board.ts'
import {open} from '../nav.ts'
import {moreMenu} from '../menus.ts'
import {copyAndSay} from '../links.ts'
import {writeTo} from '../pen.ts'

/** Who this is, every address they write from, and what is still open between you. */
export function PersonCard({talk}:{talk:Conversation}){
  const box=useInbox(),{now,panel}=useView(),edit=panel?.kind==='name'&&panel.key===talk.key,who=talkWho(talk),[typed,type]=useState(talk.name)
  const tasks=tasksOn(box.letters,now).filter(t=>talk.letters.some(l=>l.id===t.id))
  const first=talk.letters[0],given=talk.profile.name&&talk.profile.name!==talk.defaultName?talk.defaultName:''
  const shut=()=>view({panel:undefined})
  const save=()=>{
    const name=typed.trim()
    if(!name)return
    change(()=>{saveContacts(setContactProfile(inbox().contacts,talk,undefined,{...talk.profile,name:name===talk.defaultName?undefined:name}));shut()})
  }
  return <><section className="tk-card tk-folk" aria-label={tr('Contact')}><Ib icon="XMark" className="tk-folk-x" label={tr('Close the contact')} tip={false} onClick={()=>view({person:false,panel:undefined})}/>
    <button className="tk-folk-av" type="button" aria-label={tr('Change picture')} data-tip={tr('Change picture')} onClick={()=>view({panel:{kind:'face',key:talk.key,name:talk.name}})}><Face who={who} size={72}/><i><Icon name="PencilSquare" size={14}/></i></button>
    {edit?<div className="tk-line" style={{width:'100%'}}><label className="tk-field is-focus" style={{flex:1}}><input type="text" autoFocus value={typed} onChange={e=>type(e.target.value)} onFocus={e=>e.target.select()} aria-label={tr('Name')} maxLength={80}
        onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing){e.preventDefault();save()}else if(e.key==='Escape'){e.stopPropagation();shut()}}}/></label><Btn tone="on" disabled={!typed.trim()} onClick={save}>{tr('Save')}</Btn></div>:
      <><div className="tk-folk-name"><b>{talk.name}</b><Ib icon="PencilSquare" size={14} label={tr('Rename')} onClick={()=>{type(talk.name);view({panel:{kind:'name',key:talk.key}})}}/></div>
        {given&&<p className="tk-sub">{tr('Their emails say {0}',given)}</p>}</>}
    <ul className="tk-folk-list">{talk.members.map(m=>{
      const n=talk.letters.filter(l=>(l.folder==='sent'||l.previous==='sent'?l.to||'':l.address).toLowerCase().includes(m.address)).length
      const say=talk.members.length>1&&m.from&&m.from!==talk.name?tr('{0}, {1}',partName(m.from,talk.name),countOf(n)):countOf(n)
      return <li key={m.id}><button type="button" aria-label={tr('Copy {0}',m.address)} onClick={()=>void copyAndSay(m.address,tr('Copied the address'))}><span>{m.address}</span><small>{say}</small><Icon name="Square2Stack" size={14}/></button></li>
    })}</ul>
    <footer className="tk-foot"><Btn icon="PencilSquare" onClick={()=>writeTo(talk.primary.address)}>{tr('Write')}</Btn><span className="tk-sub">{tr('Since {0}',since(first.time,now))}</span><Ib icon="EllipsisHorizontal" label={tr('More about them')} tip={false} style={{margin:'0 -8px 0 auto'}} onClick={e=>moreMenu(e.currentTarget,'@'+talk.key)}/></footer></section>
    {!!tasks.length&&<section className="tk-card tk-pasts"><b>{tr('Still to do')}</b>{tasks.map(t=><button key={t.id} type="button" onClick={()=>open(t.id)}><Badge kind={t.kind} cast={t.cast} free/><span>{t.title}</span><time>{t.when}</time></button>)}</section>}</>
}
const countOf=(n:number)=>n===1?tr('1 email'):tr('{0} emails',n)
const since=(t:number,now:number)=>formatTime(t,new Date(t).getFullYear()===new Date(now).getFullYear()?{month:'short',day:'numeric'}:{year:'numeric',month:'short'})
