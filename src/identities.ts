import type { MailAccount } from './mailAccounts.ts'
import type { Letter } from './model.ts'

// These are local mailbox labels. The From name used over SMTP is separate.
export const colors=[
  ['Blue','#3679ef'],['Teal','#008d80'],['Violet','#8553dc'],['Orange','#d46a19'],
  ['Rose','#d14874'],['Indigo','#525acb'],['Green','#568431'],['Cyan','#1285ac'],
] as const
export type MailboxLabels=Record<string,{tone:number,label:string}>

export function toneColor(tone:number){
  return colors[tone]?.[1]??`hsl(${Math.round(tone*137.508)%360} 62% 45%)`
}

// Persist the assignment by mailbox ID. Changing the default sender reorders
// accounts and must never silently change the colour of a saved mailbox.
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
export function identityFor(account:MailAccount,labels:MailboxLabels){
  const saved=labels[account.id]
  return {color:toneColor(saved?.tone??0),name:saved?.label||account.email,email:account.email,id:account.id}
}
export function mailboxIdentities(accounts:MailAccount[],labels:MailboxLabels,mail:Pick<Letter,'accountId'|'mailboxId'|'copies'>){
  const ids=new Set([mail.mailboxId||mail.accountId,...mail.copies?.map(c=>c.accountId)||[]])
  return Array.from(ids,account=>ownerOf(accounts,account)).filter((a):a is MailAccount=>!!a)
    .map(a=>identityFor(a,labels))
}
