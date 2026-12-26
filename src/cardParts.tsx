import {useState,type ReactNode} from 'react'
import { tr } from './i18n.ts'
import { Check, ArrowRight } from './icons.ts'
import type { Letter } from './model.ts'
import { updateLetters } from './store.ts'
import { Button, CopyButton } from './ui.tsx'
import { replyChoices,fieldReply } from './prepared.ts'

// Values stay in this form until the user explicitly opens the native editor.
// No model call, network request, or automatic send happens on a keystroke.
export function ReplyFields({labels,display=labels,open,secondary}:{labels:string[],display?:string[],open:(draft:string)=>void,secondary:ReactNode}){
  const [expanded,expand]=useState(false)
  const [values,change]=useState<string[]>(()=>labels.map(()=>''))
  const draft=fieldReply(labels,values)
  if(!expanded)return <div className="today-actions">
    <Button tone="soft" onClick={()=>expand(true)} aria-expanded={false} aria-description={tr('Fill in {0} items',labels.length)}>{tr('Fill in reply')}</Button>
    {secondary}
  </div>
  return <form className="task-fields" aria-label={tr('Fill in reply')} onSubmit={event=>{event.preventDefault();if(draft)open(draft)}}>
    <div>{labels.map((label,i)=><label key={label}><span>{display[i]||label}</span>
      <input autoComplete="off" type="text" maxLength={140} value={values[i]||''}
        onChange={event=>{const text=event.currentTarget.value;change(current=>current.map((v,n)=>i===n?text:v))}} required/>
    </label>)}</div>
    <p>{tr('Only added to a draft after you preview it.')}</p>
    <div className="cta-row"><Button type="submit" tone="main" disabled={!draft}>{tr('Check reply')}</Button>
      <Button type="button" onClick={()=>open('')}>{tr('Other reply')}</Button>
      <Button type="button" tone="quiet" onClick={()=>expand(false)}>{tr('Back')}</Button></div>
  </form>
}

export function CardParts({l,display=l,showChoices}:{l:Letter,display?:Letter,showChoices:boolean}) {
  if(!l.plan)return null
  const checked=l.checked||[]
  return <>{l.plan.blocks.map(block=>{
    const {type}=block
    const {label,items}=type==='copy'?block:display.plan?.blocks.find(b=>b.type===type)||block
    if(type==='fields')return null
    if(type==='choices'&&(!showChoices||!replyChoices(l)))return null
    if(type==='deadline')return <div className="task-part part-deadline" key={type}><span className="part-name">{tr('Due')}</span><b>{items[0].value}</b></div>
    if(type==='comparison'||type==='timeline')return <ol key={type} className={'task-group part-'+type}
      aria-label={tr(type==='comparison'?'Compare details':'Schedule in this email')}>
      {items.map(({value},i)=><li key={i}>{value}</li>)}
    </ol>
    if(type==='checklist')return <div key={type} className="task-checks" role="group" aria-label={tr('Checklist')}>
      {items.map(({value},i)=>
        <button key={i} role="checkbox" aria-checked={checked.includes(i)} onClick={()=>{
          updateLetters([l.id],letter=>{
            const current=letter.checked||[]
            return {...letter,checked:current.includes(i)?current.filter(n=>n!==i):[...current,i]}
          })
        }}>
          <span aria-hidden="true"><Check size={12} strokeWidth={2.5} trigger="none"/></span>
          <span>{value}</span>
        </button>)}
    </div>
    return <div key={type} className={'task-part part-'+type}>
      {label&&<span className="part-name">{type==='copy'?tr('Reference'):type==='choices'?tr('Reply with a choice'):label}</span>}
      {type==='change'?<><del>{items[0].value}</del><ArrowRight size={15} trigger="none"/><strong>{items[1].value}</strong></>:
        items.map((it,i)=><span key={i} className="part-value">{it.value}</span>)}
      {type==='copy'&&<CopyButton value={items[0].value} quiet/>}
    </div>
  })}</>
}
