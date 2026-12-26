import type {Draft,Letter} from './model.ts'
import {isAddress} from './recipients.ts'
import {languages,type Language} from './i18n.ts'
import {localizedInbox} from './samples.ts'

const normalize=(address?:string)=>address?.trim().toLowerCase()
const sent=(letter:Letter)=>letter.folder==='sent'||letter.previous==='sent'

// When following up on a sent message, its author is the mailbox owner.
// Prefer its actual parent, then a matching incoming message for this address.
export function replySource(parent:Letter|undefined,letters:Letter[]){
  if(!parent||!sent(parent))return parent
  const to=normalize(parent.to)
  if(!to||!isAddress(to)||parent.cc||parent.bcc)return
  const account=parent.mailboxId||parent.accountId
  let latest:Letter|undefined,related:Letter|undefined
  for(const l of letters){
    if(sent(l)||l.folder==='trash'||l.time>parent.time||normalize(l.address)!==to)continue
    if(account&&l.accountId&&l.accountId!==account&&!l.copies?.some(copy=>copy.accountId===account))continue
    if(l.id===parent.reference)return l
    if(l.messageId&&parent.threadRefs?.includes(l.messageId)&&(!related||related.time<l.time))related=l
    if(!latest||latest.time<l.time)latest=l
  }
  return related||latest
}

export function directReply(draft:Draft,source:Letter|undefined){
  return !!source&&!draft.cc?.trim()&&!draft.bcc?.trim()&&isAddress(draft.to)&&
    (!source.replyTo||normalize(source.replyTo)===normalize(source.address))&&
    normalize(draft.to)===normalize(source.address)
}
export function replyDestination(draft:Draft,source:Letter|undefined,language:string|undefined,preference:string){
  const direct=directReply(draft,source)
  const follow=direct&&language&&language!=='und'?language:undefined
  const mode=draft.replyLanguage||preference
  // Recipient edits invalidate a prior override in the editor. Explicitly
  // choosing a language here applies to this draft and survives reopening.
  const target=mode==='auto'?follow:mode==='raw'||direct||draft.replyLanguage?mode:undefined
  return {mode,follow,target,direct}
}

// Only the demo has a known translation for a built-in reply. Never infer a
// user's language or replace their writing based on matching a suggestion.
export function demoReply(original:Letter,text:string,target:string){
  const output=languages.find(l=>l.id===target)
  if(!output||original.id!=='jia'||!original.suggestions?.length)return
  const choices=(lang:Language)=>localizedInbox({letters:[original],drafts:[]},true,lang).letters[0].suggestions
  for(const {id} of languages){
    const index=choices(id)?.indexOf(text)??-1
    if(index<0)continue
    const value=choices(output.id)?.[index]
    if(value)return {text:value,source:id}
  }
}

// A result belongs to exactly one request. This synchronous check is shared
// by the preview and every way to send, including the keyboard shortcut.
export type ReplyRequest={text:string,target:string}
export type ReplyResult={request:ReplyRequest,value?:{text:string,source:string},error?:string}
export function replyOutput(request:ReplyRequest,result:ReplyResult|undefined){
  if(result?.request!==request)return 'pending'
  const value=result.value
  if(!value?.source||!value.text.trim()||value.text.length>65000)return 'error'
  if(value.source===request.target)return {text:request.text,source:value.source}
  if(value.text.trim()===request.text.trim())return 'error'
  return value
}

export function replyIssue(error:string|undefined,demo:boolean){
  if(error==='sensitive')return 'Sensitive content detected. Edit your reply or choose Use my exact wording.'
  if(demo)return 'This demo translates Mia’s built-in reply suggestions only.'
  if(error&&['disabled','offline','login','limit','unavailable','connection'].includes(error))
    return 'AI translation is unavailable. Check your connection and AI settings.'
  if(error==='invalid'||error==='unsupported'||error==='und')
    return 'AI couldn’t translate this text reliably. Edit it or choose Use my exact wording.'
  return 'Couldn’t translate this reply. Your draft is unchanged.'
}
