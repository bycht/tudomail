import { workspace } from './locale/workspace.ts'
import { mail } from './locale/mail.ts'
import { actions } from './locale/actions.ts'
import { assistant } from './locale/assistant.ts'
import { client } from './locale/client.ts'
import { imports } from './locale/imports.ts'
import { mailTools } from './locale/mailTools.ts'
import { translation } from './locale/translation.ts'
import { readTranslation } from './locale/readTranslation.ts'
import { replyTranslation } from './locale/replyTranslation.ts'

export const languages = [
  {id:'en',name:'English'},
  {id:'zh-CN',name:'简体中文'},
  {id:'ja',name:'日本語'},
] as const
export type Language = typeof languages[number]['id']
export function validLanguage(value:unknown):Language {
  return languages.find(l=>l.id===value)?.id ?? 'en'
}

const messages = {...workspace,...mail,...actions,...assistant,...imports,...client,...mailTools,...translation,...readTranslation,...replyTranslation}
export type Message = keyof typeof messages
type Value = string|number
let current:Language='en'
export function language(){return current}
export function setLanguage(next:Language){
  current=validLanguage(next)
  if(typeof document!=='undefined')document.documentElement.lang=current
}

export function translate(lang:Language,key:Message,...args:Value[]) {
  const format=lang==='en'?key:messages[key][lang==='ja'?1:0]
  // Replace only the placeholders from the trusted template, never from a name or an email.
  return args.length ? format.replace(/\{(\d+)\}/g,(_,i)=>String(args[i])) : format
}
export function tr(key:Message,...args:Value[]){return translate(current,key,...args)}

// Only known server errors and legacy UI labels pass through this boundary.
export function known(text:string){
  return Object.hasOwn(messages,text)?tr(text as Message):text
}
type Unit='message'|'action'|'draft'|'result'|'subscription'|'duplicate'|'list'|'email'|'unsubscribe request'|'update'
export function qty(n:number,unit:Unit) {
  if(current==='en'&&n===1)return '1 '+unit
  return tr(`{0} ${unit}s`,n)
}

const formatters=new Map<string,Intl.DateTimeFormat>()
export function formatTime(time:number,options:Intl.DateTimeFormatOptions,lang=language()){
  const key=lang+JSON.stringify(options)
  let formatter=formatters.get(key)
  if(!formatter){
    formatter=new Intl.DateTimeFormat(lang==='ja'?'ja-JP':lang==='zh-CN'?'zh-CN':'en-US',options)
    formatters.set(key,formatter)
  }
  return formatter.format(time)
}
