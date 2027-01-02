import {language,translate,type Language} from './i18n.ts'
import type {Inbox,Letter} from './model.ts'
import {demoAddress,sampleDraft,sampleSet} from './seed.ts'

export function senderLabel(l:Letter,lang=language()){
  return l.fallbackSender&&l.from==='Pasted message'?translate(lang,'Pasted message'):l.from
}
// Only built-in samples get localized copy. A field the reader changed, and everything
// they wrote, stays as it is. The source inbox is never modified.
export function localizedInbox(box:Inbox,demo:boolean,lang:Language):Inbox{
  if(lang==='en')return box
  if(!demo)return {...box,letters:box.letters.map(l=>{
    const from=senderLabel(l,lang)
    return from===l.from?l:{...l,from}
  })}
  const english=new Map(sampleSet('en').map(l=>[l.id,l])),local=new Map(sampleSet(lang).map(l=>[l.id,l]))
  const letters=box.letters.map(l=>{
    const base=english.get(l.id),words=local.get(l.id)
    if(!base||!words)return l.address===demoAddress&&l.subject==='(No subject)'?{...l,subject:translate(lang,'(No subject)')}:l
    const copy:Letter={...l}
    for(const key of Object.keys({...base,...words}) as (keyof Letter)[])
      if(l[key]===base[key])Object.assign(copy,{[key]:words[key]})
    return copy
  })
  const draft=sampleDraft('en')
  return {...box,letters,drafts:box.drafts.map(d=>d.id===draft.id&&d.text===draft.text&&d.subject===draft.subject?{...sampleDraft(lang),time:d.time}:d)}
}
