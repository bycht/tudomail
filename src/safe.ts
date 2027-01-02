import type {Draft,Inbox,Letter} from './model.ts'

// The few things nobody can send again: what was written, decided and drawn by the reader.
// A small copy is kept apart from the mail, in case the large file breaks.
const key='tako:safe'
const marked=['folder','previous','result','finished','how','star','pinned','later','putOff','read','note','added','back','cast','sure','live'] as const
type Mark=Partial<Pick<Letter,typeof marked[number]>>
export type Kept={at:number,count:number,drafts:Draft[],contacts?:Inbox['contacts'],rules?:Inbox['rules'],inboxRules?:Inbox['inboxRules'],marks:Record<string,Mark>,prefs:Record<string,unknown>}

export function whatToKeep(local:Inbox,prefs:Record<string,unknown>,at:number):Kept{
  const marks:Kept['marks']={}
  for(const l of local.letters){
    if(l.folder==='sent'||!l.remote)continue
    const mark:Mark=Object.fromEntries(marked.map(k=>[k,l[k]]).filter(([k,v])=>v!==undefined&&!(k==='folder'&&v==='inbox')&&!(k==='read'&&!v)))
    if(Object.keys(mark).some(k=>k!=='read'))marks[l.id]=mark
  }
  return {at,count:local.letters.length,drafts:local.drafts.map(({files:_,...d})=>d),contacts:local.contacts,rules:local.rules,inboxRules:local.inboxRules,marks,prefs}
}
/** Puts the reader's own decisions back on mail that was received again. */
export function remark(letters:Letter[],marks:Kept['marks']){
  let n=0
  const next=letters.map(l=>{
    const mark=marks[l.id]
    if(!mark||l.result||l.folder!=='inbox')return l
    n++
    return {...l,...mark}
  })
  return n?next:letters
}
export const ownThings=({contacts,rules,inboxRules,marks}:Kept)=>(rules?.length||0)+(inboxRules?.length||0)+Object.keys(contacts?.groups||{}).length+Object.keys(contacts?.members||{}).length+Object.keys(contacts?.names||{}).length+Object.values(marks).filter(m=>m.note).length
export function readKept():Kept|undefined{
  try{
    const kept=JSON.parse(localStorage.getItem(key)||'null') as Kept|null
    return kept&&typeof kept.count==='number'&&Array.isArray(kept.drafts)?kept:undefined
  }catch{return}
}
export function writeKept(kept:Kept){
  try{localStorage.setItem(key,JSON.stringify(kept))}
  catch{
    // Pictures take the most room and are the easiest to choose again.
    try{localStorage.setItem(key,JSON.stringify({...kept,contacts:undefined}))}catch{/* No room, the mail itself is still saved. */}
  }
}
export const forgetKept=()=>{try{localStorage.removeItem(key)}catch{/* private mode */}}
