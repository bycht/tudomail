import {mailWebUrl,originalLink} from '../mailActions.ts'
import {safeUrl,type Letter} from '../model.ts'
import type {CardSpec} from './spec.ts'

/** Where the button of a card leads. The address always comes from the email itself. */
export function linkFor(l:Letter,spec:CardSpec):string|undefined{
  const numbered=spec.link?originalLink(l,spec.link):undefined
  return numbered||mailWebUrl(l.link)||safeUrl(l.link)
}
