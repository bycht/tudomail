import type {Letter} from './model.ts'
import type {MailProblem} from './mailAccounts.ts'
import type {Charset} from './charset.ts'
import {canSave,updateLetters,useData} from './store.ts'
import {useMail} from './sync.ts'

// One message read from the mailbox once more: its words had not arrived, its charset was
// wrong, or its layout was left out because it is so large.
export function sourceOf(l:Letter){
  const {accounts}=useMail.getState()
  return l.remote&&[{accountId:l.accountId,...l.remote},...(l.copies||[])].find(s=>accounts.some(a=>a.id===s.accountId&&!a.paused))
}
export const unread=(l:Letter)=>!!l.remote?.limited&&!l.text
const content=['from','address','replyTo','subject','text','bodyHtml','files','fileSizes','inlineFiles','trouble','large','kind','code','expires','action','extra','plan','link',
  'listId','unsubscribe','invitation','replyTargets','threadRefs','messageId'] as const
export async function reread(l:Letter,how:{charset?:Charset,roomy?:boolean}={}):Promise<MailProblem|undefined>{
  const read=window.breeze?.mail.readAgain,source=sourceOf(l)
  if(!read||!source)return 'unavailable'
  const {uid,validity,sent,accountId}=source
  const {data,error}=await read({accountId:accountId!,uid,validity,sent,...how}).catch(()=>({error:'offline' as const,data:undefined}))
  if(!data)return error
  if(useData.getState().box!=='local')return 'unavailable'
  updateLetters([l.id],x=>{
    if(how.roomy)return {...x,bodyHtml:data.bodyHtml,trouble:data.bodyHtml?undefined:x.trouble}
    const next:Letter={...x,...Object.fromEntries(content.map(k=>[k,data[k]])),summary:undefined,reviewed:undefined,translation:undefined,tools:undefined}
    if(next.remote)next.remote={...next.remote,limited:undefined}
    for(const key of Object.keys(next) as (keyof Letter)[])if(next[key]===undefined)delete next[key]
    return next
  })
}

/** Messages that came without their words are completed one by one, newest first. */
export function completeMail(){
  const tried=new Set<string>()
  let busy=false
  const next=async()=>{
    if(busy||!navigator.onLine||!canSave()||useData.getState().box!=='local'||!window.breeze?.mail.readAgain)return
    const l=useData.getState().local.letters.find(x=>unread(x)&&!x.history&&x.folder==='inbox'&&!tried.has(x.id)&&sourceOf(x))
    if(!l)return
    busy=true
    tried.add(l.id)
    await reread(l)
    busy=false
    void next()
  }
  useData.subscribe((s,p)=>{if(s.local.letters!==p.local.letters)void next()})
  addEventListener('online',()=>{tried.clear();void next()})
  void next()
}
