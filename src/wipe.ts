import {tr} from './i18n.ts'
import {inbox,pref,useData} from './store.ts'
import {view} from './view.ts'
import {figure} from './cards/words.ts'
import {toast} from './toast.ts'
import {refreshMail,useMail} from './sync.ts'
import {forgetKept} from './safe.ts'

/** Everything that was received, written or learned goes. Mailboxes stay connected and fill up again. */
export function wipe(){
  const {letters,drafts}=inbox(),demo=useData.getState().box==='demo',n=demo?1584:letters.length
  const amount=n===1?tr('1 email'):tr('{0} emails',figure(n)),kept=(demo?1:drafts.length)
  view({ask:{title:tr('Clear the mail on this computer?'),text:kept?tr('{0}, {1} and all rules are deleted and cannot be found again. The mail on the server stays.',amount,kept===1?tr('1 draft'):tr('{0} drafts',kept)):
    tr('{0} and all rules are deleted and cannot be found again. The mail on the server stays.',amount),yes:tr('Clear'),go:()=>{
    if(demo){toast(tr('The sample is not cleared'),{icon:'Envelope'});return}
    pref({local:{letters:[],drafts:[]},casts:{}})
    forgetKept()
    toast(tr('Cleared'),{icon:'Trash'})
    if(useMail.getState().accounts.length)void refreshMail()
  }}})
}
