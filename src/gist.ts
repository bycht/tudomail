import type {Letter} from './model.ts'
import {summaryOf} from './brief.ts'
import {plainPreview} from './plainLinks.ts'

/** What a letter says beyond its subject, as far as this computer can tell without the assistant. */
export function ownGist(l:Letter){
  const text=l.summary||l.code?'':plainPreview(summaryOf(l)),subject=l.subject.trim()
  return text===subject||text.length<4?'':text
}
