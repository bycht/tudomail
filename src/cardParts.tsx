import { tr } from './i18n.ts'
import { Check, ArrowRight } from './icons.ts'
import type { Letter } from './model.ts'
import { updateLetters } from './store.ts'
import { CopyButton } from './ui.tsx'

export function CardParts({l,showChoices}:{l:Letter,showChoices:boolean}) {
  if(!l.plan)return null
  const checked=l.checked||[]
  return <>{l.plan.blocks.map(({type,label,items})=>{
    if(type==='choices'&&!showChoices)return null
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
