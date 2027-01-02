import type { MailAccount } from './mailAccounts.ts'
import type { Letter } from './model.ts'

// These are local mailbox labels. The From name used over SMTP is separate.
export type MailboxLabels=Record<string,{tone:number,label:string}>

// Persist the assignment by mailbox ID. Changing the default sender reorders
// accounts and must never silently change the name of a saved mailbox.
export function assignLabels(accounts:MailAccount[],current:MailboxLabels):MailboxLabels{
  const used=new Set(accounts.map(a=>current[a.id]?.tone))
  let next=0
  let changed=Object.keys(current).length!==accounts.length
  const result:MailboxLabels={}
  for(const {id} of accounts){
    if(current[id])result[id]=current[id]
    else {
      while(used.has(next))next++
      result[id]={tone:next++,label:''}
      changed=true
    }
  }
  return changed?result:current
}

export function ownerOf(accounts:MailAccount[],id?:string){
  return accounts.find(a=>a.id===id||a.aliases?.some(alias=>alias.id===id))
}
export function deliveredTo(l:Letter,id:string){
  return l.accountId===id||l.mailboxId===id||!!l.copies?.some(c=>c.accountId===id)
}
