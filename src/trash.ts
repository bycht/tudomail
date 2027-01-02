import {tr} from './i18n.ts'
import {inbox,removeForever} from './store.ts'
import {change} from './stage.ts'
import {look,view} from './view.ts'
import {toast} from './toast.ts'
import {quote} from './done.ts'
import {now} from './clock.ts'
import type {Letter} from './model.ts'

const kept=30*86400_000
export const daysToGo=(l:Letter,t:number)=>Math.max(1,Math.ceil(((l.trashed??t)+kept-t)/86400_000))
export function emptyTrash(){
  view({ask:{title:tr('Empty the trash?'),text:tr('The mail in it is deleted for good and cannot be found again.'),yes:tr('Empty'),
    go:()=>change(()=>removeForever(inbox().letters.filter(l=>l.folder==='trash').map(l=>l.id)),'rows')}})
}
export function deleteForever(l:Letter){
  view({ask:{title:tr('Delete this one for good?'),text:tr('{0} cannot be found again after that.',quote(l.subject)),yes:tr('Delete'),go:()=>{
    change(()=>{removeForever([l.id]);if(look().open===l.id)view({open:undefined,old:undefined})},'home:'+l.id)
    toast(tr('Deleted for good'),{icon:'Trash'})
  }}})
}
/** Mail in the trash goes after 30 days. Without a date the time starts now. */
export function purgeTrash(){
  const t=now(),old=inbox().letters.filter(l=>l.folder==='trash'&&l.trashed!==undefined&&t-l.trashed>kept)
  if(old.length)removeForever(old.map(l=>l.id))
}
