import {create} from 'zustand'
import {tr} from './i18n.ts'
import type {Letter} from './model.ts'
import {sourceKey} from './model.ts'
import {inbox,pref,updateLetters,useData} from './store.ts'
import {recordUnsubscribe,submitUnsubscribes,subscriptionGroups,type SubscriptionGroup} from './unsubscribe.ts'
import {useMail} from './sync.ts'
import {now} from './clock.ts'
import {visit} from './links.ts'
import {listed,spaced} from './cards/words.ts'
import {view} from './view.ts'

// Unsubscribing goes out one by one. A request without an answer is never repeated by itself.
export type QuitResult='ok'|'web'|'bad'|'unsure'
type Round={keys:string[],got:Record<string,QuitResult>}
export const useQuit=create<{round?:Round}>(()=>({}))
let stop:AbortController|undefined
const groupOf=(key:string)=>{
  const {letters}=inbox()
  return subscriptionGroups(letters.filter(l=>sourceKey(l)===key&&l.folder!=='trash'),useMail.getState().accounts,!!window.breeze?.mail)[0]
}
const resultOf=(l:Letter|undefined):QuitResult=>l?.unsubscribeStatus==='submitted'?'ok':l?.unsubscribeStatus==='unknown'?'unsure':l?.unsubscribeStatus==='manual'?'web':'bad'
async function submit(group:SubscriptionGroup,signal:AbortSignal):Promise<QuitResult>{
  const record=(g:SubscriptionGroup,status:NonNullable<Letter['unsubscribeStatus']>,time:number)=>{
    const {box,[useData.getState().box]:current}=useData.getState()
    pref({[box]:recordUnsubscribe(current,g,status,time)})
  }
  if(useData.getState().box==='demo'){
    // The sample shows every outcome once.
    await new Promise(resolve=>setTimeout(resolve,1100))
    const {id}=group.letter,status=id==='substack'?'manual':id==='medium'?'failed':'submitted'
    if(!signal.aborted)record(group,status,now())
    return id==='substack'?'web':id==='medium'?'bad':'ok'
  }
  const mail=window.breeze?.mail
  if(!group.request||!mail){
    if(group.url)record(group,'manual',now())
    return group.url?'web':'bad'
  }
  await submitUnsubscribes([group],mail.unsubscribe,record,signal)
  return resultOf(inbox().letters.find(l=>l.id===group.letter.id))
}
export async function quitMany(keys:string[]){
  stop?.abort()
  const controller=stop=new AbortController(),{signal}=controller
  view({chosen:[]})
  useQuit.setState({round:{keys,got:{}}})
  for(const key of keys){
    if(signal.aborted)return
    const group=groupOf(key),result=group?await submit(group,signal).catch(()=>'unsure' as const):'bad'
    if(signal.aborted)return
    useQuit.setState(({round})=>round?{round:{...round,got:{...round.got,[key]:result}}}:{})
  }
}
export function stopQuitting(){stop?.abort();useQuit.setState({round:undefined})}
/** From a card: one request, or the page of the sender. */
export async function quitSubscription(l:Letter):Promise<QuitResult>{
  const group=groupOf(sourceKey(l))
  if(!group)return 'bad'
  const result=await submit(group,new AbortController().signal).catch(()=>'unsure' as const)
  if(result==='web'&&group.url)await visit(group.url)
  return result
}
export function openQuitPage(key:string){
  const url=groupOf(key)?.url
  if(url&&useData.getState().box==='local')void visit(url)
}
export function confirmQuit(key:string){
  updateLetters(inbox().letters.filter(l=>sourceKey(l)===key).map(l=>l.id),{unsubscribeStatus:'submitted'})
  useQuit.setState(({round})=>round?{round:{...round,got:{...round.got,[key]:'ok'}}}:{})
}
export const hasQuit=(letters:Letter[])=>letters.some(l=>l.unsubscribeStatus==='submitted')
export function askQuit(keys:string[],names:string[],go:()=>void){
  view({menu:undefined,ask:{title:keys.length===1?tr('Unsubscribe from{0}?',spaced(names[0]).trimEnd()):tr('Unsubscribe from these {0}?',keys.length),
    text:tr('A request goes to{0}. You won’t get new issues, what you have stays in Done. When it stops is up to them.',spaced(listed(names))),yes:tr('Unsubscribe'),go}})
}
