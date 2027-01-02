import {useState} from 'react'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {Icon} from '../design/icons.tsx'
import {Btn,Count,Ib} from '../ui/parts.tsx'
import {updateLetters} from '../store.ts'
import {useView,view} from '../view.ts'
import {change} from '../stage.ts'
import {openMenu} from '../menus.ts'
import {copyAndSay,download,safeName} from '../links.ts'
import {toast} from '../toast.ts'

// A few lines of the reader's own about a letter, as text or as a list to tick off.
type Saved=NonNullable<Letter['note']>
export function NoteCard({l}:{l:Letter}){
  const writing=useView(s=>s.note===l.id),n=l.note,[text,set]=useState(n?.text??starter(l))
  const put=(next:Saved|undefined,how='side')=>change(()=>{updateLetters([l.id],{note:next});view({note:undefined})},how)
  const lines=n?.text.split('\n').filter(s=>s.trim())||[],did=n?.did||[],edit=writing||!n
  const more=(el:Element)=>openMenu(el,[{label:tr('Edit'),icon:'PencilSquare',go:()=>{set(n!.text);view({note:l.id})}},{label:tr('Copy'),icon:'Square2Stack',go:()=>void copyAndSay(n!.text,tr('Copied the note'))},
    {label:tr('Save as a text file'),icon:'ArrowDownTray',go:()=>{
      const save=window.breeze?.saveText
      if(save)void save(n!.text).then(ok=>{if(ok)toast(tr('Saved to Downloads'),{icon:'ArrowDownTray'})})
      else{download(safeName(l.subject)+'.txt',n!.text,'text/plain');toast(tr('Saved to Downloads'),{icon:'ArrowDownTray'})}
    }},{rule:true},{label:tr('Delete the note'),icon:'Trash',bad:true,go:()=>{const was=n;put(undefined);toast(tr('The note is deleted'),{icon:'Trash',undo:()=>put(was,'side:back')})}}],{width:184,name:tr('Note')})
  return <section className="tk-card tk-memo" data-f="memo"><header className="tk-line"><Icon name="PencilSquare"/><b>{n?.list&&!edit?tr('List'):tr('Note')}</b>{n?.list&&!edit&&<Count as="span" n={lines.length-did.length}/>}<span className="tk-grow"/>
    {edit?<Ib icon="XMark" label={tr('Close')} tip={false} onClick={()=>view({note:undefined})}/>:<Ib icon="EllipsisHorizontal" label={tr('More about the note')} tip={false} onClick={e=>more(e.currentTarget)}/>}</header>
    {edit?<><label className="tk-field is-note"><textarea rows={5} autoFocus value={text} onChange={e=>set(e.target.value)} aria-label={tr('Note')} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();view({note:undefined})}}}/></label>
      <footer className="tk-foot" style={{marginTop:12}}><Btn tone="on" disabled={!text.trim()} onClick={()=>{put({text:text.trim(),list:n?.list});toast(tr('The note is saved'),{icon:'PencilSquare'})}}>{tr('Save')}</Btn><span className="tk-sub">{tr('Only on this computer')}</span></footer></>:
    n!.list?<ul className="tk-todo" style={{margin:'6px -8px -4px'}}>{lines.map((line,i)=><li key={i}><button type="button" aria-pressed={did.includes(i)} onClick={()=>put({...n!,did:did.includes(i)?did.filter(x=>x!==i):[...did,i]},'')}><i><Icon name="Check" size={12}/></i><span>{line}</span></button></li>)}</ul>:
      <div className="tk-memo-in">{lines.map((line,i)=><p key={i}>{line}</p>)}</div>}
    {!edit&&<footer className="tk-foot" style={{marginTop:12}}><Btn onClick={()=>put({...n!,list:!n!.list},'')}>{n!.list?tr('Back to a note'):tr('Make it a list')}</Btn></footer>}
  </section>
}
/** Starts with what the card already knows: rows of a form, a list or a bill. */
function starter(l:Letter){
  const rows=l.plan?.spec?.rows
  return rows?.length?rows.map(r=>[r.label,r.value??(r.amount!==undefined?String(r.amount):r.at||'')].filter(Boolean).join(' ')).join('\n'):''
}
