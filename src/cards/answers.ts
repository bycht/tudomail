import type {Letter} from '../model.ts'
import type {Answer} from './spec.ts'

// Replies that were suggested with an older card.
export function answerOptions(l:Letter):Answer[]|undefined{
  const draft=l.plan?.draft
  if(draft)return [{label:'',text:draft}]
  return l.suggestions?.length?l.suggestions.slice(0,3).map(text=>({label:text.length>14?'':text,text})):undefined
}
