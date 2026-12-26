import { useMemo, useState } from 'react'
import { tr, qty } from '../i18n.ts'
import { chatIndex } from '../topics.ts'
import { contactMatches, conversations, mergeMany, setContactProfile, splitContact,
  type ContactBook, type ContactProfile, type Conversation, type Member } from '../contacts.ts'
import { dismiss, saveContacts, useInbox } from '../store.ts'
import { Button, IconButton, SelectBox, Sheet } from '../ui.tsx'
import { ArrowLeft, ChevronRight, Plus, Search, X } from '../icons.ts'
import { MemberPortrait, Portrait, memberName } from './Portrait.tsx'
import { AvatarEditor } from './AvatarEditor.tsx'
import { pictureJobs } from './pictureJobs.ts'

const clean=(name='')=>name.replace(/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()

export function ContactDetails({id,memberId}:{id:string,memberId?:string}){
  const {letters,contacts}=useInbox()
  const groups=chatIndex(letters,contacts).people
  const group=groups.find(g=>g.key===id)
  const [target,visit]=useState(memberId)
  const [page,navigate]=useState<'details'|'merge'|'split'>('details')
  const [edits,edit]=useState<Record<string,ContactProfile>>({})
  const [senderDraft,rememberSender]=useState<ContactProfile>()
  const [chosen,choose]=useState<string[]>([])
  const [mergedName,renameMerge]=useState('')
  const [query,search]=useState('')
  const [limit,more]=useState(40)
  const sources=useMemo(()=>groups.filter(g=>chosen.includes(g.key)),[groups,chosen])
  // Use the same chronological membership order as the final conversation, including
  // sent copies shared by more than one of the selected groups.
  const combined=useMemo(()=>{
    if(!group||!sources.length||page!=='merge')return group
    const merged=mergeMany(contacts,group,sources)
    const selected=[...new Set([group,...sources].flatMap(g=>g.letters))]
    return conversations(selected,merged).find(g=>g.key===id)
  },[contacts,group,id,page,sources])
  const options=useMemo(()=>page==='merge'?groups.filter(g=>g.key!==id&&contactMatches(g,query.trim())):[],[groups,id,page,query])
  const member=group?.members.find(m=>m.id===target)
  const merging=page==='merge',splitting=page==='split'
  const back=()=>{
    if(page!=='details'){navigate('details');return}
    if(target){visit(undefined);return}
    dismiss()
  }
  if(!group||target&&!member)return <Sheet title={tr('Conversation details')}><section className="sheet-scroll">{tr('No matches')}</section></Sheet>
  const single=group.members.length===1&&!group.manual
  const key=single?'':target||''
  const original=member?.profile||group.profile
  const draft=edits[key]||original
  const fallback=member?member.from||member.address:group.defaultName
  const label=clean(draft.name)||fallback
  const change=(patch:ContactProfile)=>{
    const next={...draft,...patch}
    if(single&&member)rememberSender(next)
    edit({...edits,[key]:next})
  }
  const members=group.members.map(m=>({...m,profile:edits[single?'':m.id]||m.profile}))
  const preview={...group,members,avatar:edits['']?edits[''].avatar:group.avatar}
  const title=tr(merging?'Merge conversations':splitting?'Separate sender':member?'Sender details':'Conversation details')
  const dirty=Object.entries(edits).some(([k,p])=>{
    const prev=k?group.members.find(m=>m.id===k)?.profile:group.profile
    return clean(p.name)!==clean(prev?.name)||p.avatar!==prev?.avatar
  })
  const heading=page!=='details'||target?<IconButton label={tr('Back')} onClick={back}><ArrowLeft size={19}/></IconButton>:undefined

  function save(){
    if(!group)return
    let next=contacts
    let chat=group.key
    const apply=(book:ContactBook|undefined,g:Conversation,k:string,p:ContactProfile)=>
      setContactProfile(book,g,k||undefined,{...p,name:clean(p.name)||undefined})
    for(const [k,p] of Object.entries(edits)){
      if(k&&group.members.some(m=>m.id===k))next=apply(next,group,k,p)
    }
    if(merging){
      if(!combined||!sources.length||sources.length!==chosen.length)return
      if(senderDraft&&single)next=apply(next,group,group.primary.id,senderDraft)
      next=mergeMany(next,group,sources)
      // Edits made just before merging describe the new group, never the source mailboxes.
      next=apply(next,combined,'',{name:clean(mergedName)||group.name,
        avatar:mergedAvatar})
    }else{
      if(edits[''])next=apply(next,group,'',edits[''])
      if(splitting&&member){
        next=splitContact(next,group,member.id)
        chat=conversations(letters,next).find(g=>g.members.some(m=>m.id===member.id))?.key||chat
      }
    }
    if(next){
      saveContacts(next,chat,group.key)
      for(const p of [...Object.values(edits),senderDraft]){
        if(p?.avatar?.kind==='image')pictureJobs.saved(p.avatar)
      }
    }
    dismiss()
  }

  const merged=combined||group
  const mergedAvatar=single&&preview.avatar===(senderDraft||group.profile).avatar?undefined:preview.avatar
  return <Sheet title={title} className="contact-details" headingIcon={heading}>
    {merging?<section className="sheet-scroll merge-choices">
      <div className="profile-name">
        <Portrait group={{...merged,manual:true,members:merged.members.map(m=>({...m,
          profile:single&&senderDraft&&m.id===group.primary.id?senderDraft:edits[m.id]||m.profile})),avatar:mergedAvatar}} size={52}/>
        <label><span>{tr('Merged name')}</span>
          <input placeholder={group.name} maxLength={48} value={mergedName} onChange={e=>renameMerge(e.target.value)}/>
        </label>
      </div>
      <div className="merge-summary" aria-live="polite">{tr('{0} addresses',merged.addresses.length)} · {qty(merged.letters.length,'message')}</div>
      <p>{tr('Past and future messages will appear together. Replies still go to the original recipients.')}</p>
      <div className="merge-filter">
        <label className="quick-find"><Search size={17}/><input autoFocus placeholder={tr('Find a name or email')} aria-label={tr('Find a name or email')}
          value={query} onChange={e=>{search(e.target.value);more(40)}}/></label>
        {sources.length>0&&<div className="merge-picks">{sources.map(g=><button key={g.key} type="button"
          aria-label={tr('Unselect {0}',g.name)} onClick={()=>choose(chosen.filter(k=>k!==g.key))}><span>{g.name}</span><X size={13}/></button>)}</div>}
      </div>
      {!options.length&&<p>{tr('No matches')}</p>}
      {options.slice(0,limit).map(g=>{
        const checked=chosen.includes(g.key)
        return <button type="button" key={g.key} className="merge-row" aria-pressed={checked}
          onClick={()=>choose(checked?chosen.filter(k=>k!==g.key):[...chosen,g.key])}>
          <Portrait group={g} size={36}/><span className="profile-caption"><b>{g.name}</b><small>{g.addresses.join(' · ')}</small></span>
          <SelectBox active={checked}/>
        </button>
      })}
      {options.length>limit&&<Button className="show-more" onClick={()=>more(limit+40)}>{tr('Load more')}</Button>}
    </section>:splitting&&member?<section className="sheet-scroll">
      <p>{tr('Show {0} in a separate conversation? Their name, picture and messages will stay with them.',member.address)}</p>
    </section>:<section key={key} className="sheet-scroll">
      <div className="profile-name">
        <AvatarEditor group={preview} member={member} label={label} value={draft.avatar}
          onChange={avatar=>change({avatar})}/>
        <label><span>{tr('Nickname')}</span>
          <input maxLength={48} placeholder={fallback} value={draft.name??''} onChange={e=>change({name:e.target.value})}
            onKeyDown={e=>{if(e.key==='Enter'&&!e.nativeEvent.isComposing&&dirty)save()}}/>
          {!!draft.name&&<button type="button" className="clear-alias" aria-label={tr('Clear nickname')} title={tr('Clear nickname')} onClick={()=>change({name:''})}><X size={14}/></button>}
        </label>
      </div>
      {member?<div className="profile-source">
        <b>{member.from||member.address}</b><span>{member.address}</span>
        {!single&&<button type="button" className="profile-link" onClick={()=>visit(undefined)}>{tr('In {0}',group.name)}<ChevronRight size={14}/></button>}
      </div>:<>
        <div className="profile-section">
          <h3>{single?tr('Email address'):tr('{0} addresses',group.addresses.length)}</h3>
          {groups.length>1&&<button type="button" className="profile-link" onClick={()=>{renameMerge(draft.name||'');navigate('merge')}}><Plus size={15}/>{tr('Merge conversations')}</button>}
        </div>
        {members.map((m:Member)=><button className="merge-row" key={m.id} onClick={()=>visit(m.id)}>
          <MemberPortrait member={m} size={35}/>
          <span className="profile-caption"><b>{memberName(m)}</b>{memberName(m)!==m.address&&<small>{m.address}</small>}</span>
          <ChevronRight size={16}/>
        </button>)}
      </>}
    </section>}
    <footer className="sheet-foot">
      {member&&!single&&group.members.length>1&&!splitting&&<Button tone="quiet" onClick={()=>navigate('split')}>{tr('Keep separate')}</Button>}
      <i/>
      {page!=='details'&&<Button onClick={back}>{tr('Cancel')}</Button>}
      <Button tone="main" disabled={merging?!chosen.length||chosen.length!==sources.length:!splitting&&!dirty} onClick={save}>
        {merging?tr('Confirm merge'):tr(splitting?'Keep separate':'Save changes')}
      </Button>
    </footer>
  </Sheet>
}
