import {tr} from './i18n.ts'
import {updateLetters} from './store.ts'
import {change} from './stage.ts'
import {toast} from './toast.ts'

/** Nothing reminds the reader of this message any more. */
export function stopWaiting(id:string){
  let undo=()=>{}
  change(()=>{undo=updateLetters([id],l=>l.followUp?{...l,followUp:{...l.followUp,closed:true}}:l)},'side')
  toast(tr('You won’t be reminded'),{icon:'Bell',undo:()=>change(undo,'side:back')})
}
