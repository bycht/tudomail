import { complete, inBriefing, safeUrl, sourceKey, type Inbox, type Letter, type UnsubscribeStatus } from './model.ts'
import type { MailAccount, MailClient, UnsubscribeRequest } from './mailAccounts.ts'

export function unsubscribeUrl(l:Letter){
  return safeUrl(l.unsubscribe?.url||(inBriefing(l)?l.link:undefined))
}

// Old synced letters only kept the link. The main process re-reads the UID
// and verifies the exact URL and both signed headers before doing any POST.
export function unsubscribeRequest(l:Letter,accounts:MailAccount[]):UnsubscribeRequest|undefined{
  const url=unsubscribeUrl(l)
  if(!url||l.unsubscribe?.oneClick===false||l.result==='Unsubscribe requested'||
    l.unsubscribeStatus&&l.unsubscribeStatus!=='failed')return
  if(l.remote){
    const source=[{...l.remote,accountId:l.accountId},...l.copies||[]]
      .find(s=>!s.limited&&accounts.some(a=>a.id===s.accountId&&!a.paused))
    if(source?.accountId)return {url,remote:{accountId:source.accountId,validity:source.validity,uid:source.uid}}
  }else if(l.unsubscribe?.oneClick&&l.unsubscribe.source)return {url,raw:l.unsubscribe.source}
}

export function subscriptionGroups(letters:Letter[],accounts:MailAccount[],desktop:boolean){
  const groups=new Map<string,Letter[]>()
  for(const letter of letters){
    const key=sourceKey(letter)
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(letter)
  }
  return Array.from(groups,([key,messages])=>{
    messages.sort((a,b)=>b.time-a.time)
    // The briefing also contains archived issues. An old, unused link must
    // never cause a repeat submission after a newer request or uncertain result.
    const receipt=messages.findIndex(l=>l.unsubscribeStatus==='submitted'||l.unsubscribeStatus==='unknown'||l.result==='Unsubscribe requested')
    const candidates=receipt<0?messages:messages.slice(0,receipt)
    const canSend=(l:Letter)=>desktop&&unsubscribeRequest(l,accounts)
    const letter=candidates.find(l=>l.unsubscribe?.oneClick&&canSend(l))||
      candidates.find(canSend)||candidates.find(unsubscribeUrl)||messages[0]
    return {key,messages,letter,url:unsubscribeUrl(letter),request:desktop?unsubscribeRequest(letter,accounts):undefined}
  })
}
export type SubscriptionGroup=ReturnType<typeof subscriptionGroups>[number]

// Keep the external receipt even if the user reopens the local task.
// Only a newsletter task can be completed by unsubscribing.
export function recordUnsubscribe(inbox:Inbox,group:SubscriptionGroup,status:UnsubscribeStatus,time:number):Inbox{
  const ids=new Set(group.messages.map(l=>l.id))
  return {...inbox,letters:inbox.letters.map(l=>{
    if(!ids.has(l.id)||sourceKey(l)!==group.key)return l
    const submitted=status==='submitted'
    return {...l,unsubscribeStatus:status,
      ...(submitted&&l.unsubscribe?.source?{unsubscribe:{...l.unsubscribe,source:undefined}}:{}),
      ...(submitted&&l.kind==='newsletter'?complete('Unsubscribe requested',time):{})}
  })}
}

export async function submitUnsubscribes(groups:SubscriptionGroup[],send:MailClient['unsubscribe'],
  record:(group:SubscriptionGroup,status:UnsubscribeStatus,time:number)=>void,stop?:AbortSignal){
  const time=Date.now()
  for(const group of groups){
    if(stop?.aborted)break
    if(!group.request)continue
    let status:UnsubscribeStatus
    try{
      const result=await send(group.request)
      if(result.error==='unavailable')return 'unavailable'
      status=result.data??(result.error==='uncertain'?'unknown':'failed')
    }catch{status='unknown'}
    record(group,status,time)
  }
}
