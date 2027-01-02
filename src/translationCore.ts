import {language,tr} from './i18n.ts'
import type {Letter} from './model.ts'
import {translationLiteral,translationSensitive} from './translationApi.ts'
import {bodyDictionary} from './bodyTranslation.ts'

// UI locale, reading preference and the outgoing language are independent.
export const translationLanguages:readonly string[]=['zh-CN','en','ja','zh-TW','ko','fr','de','es','it','pt','ru','ar','hi','id','th','vi','nl','pl','tr','uk']
export type TranslationPreferences={enabled:boolean,reading:string,reply:string,cloud:boolean}
export function translationPreferences(v?:Partial<TranslationPreferences>):TranslationPreferences{
  const valid=(s?:string)=>s==='raw'||!!s&&translationLanguages.includes(s)
  const {reading,reply}=v||{}
  return {enabled:v?.enabled===true,reading:reading&&valid(reading)?reading:'',
    reply:reply&&valid(reply)?reply:'auto',cloud:v?.enabled===true&&v.cloud===true}
}
export function languageLabel(code:string){
  const lang=language()
  if(code==='zh-CN')return {'zh-CN':'简体中文',en:'Simplified Chinese',ja:'簡体字中国語'}[lang]
  if(code==='zh-TW')return {'zh-CN':'繁体中文',en:'Traditional Chinese',ja:'繁体字中国語'}[lang]
  try{return new Intl.DisplayNames([lang],{type:'language'}).of(code)||code}catch{return code}
}
/** The name of a language as something written: 英文 rather than 英语. */
export function writtenLabel(code?:string){
  const lang=language()
  if(!code)return tr('another language')
  if(lang==='en'||code.startsWith('zh')&&lang==='ja')return code==='zh-CN'?lang==='en'?'Chinese':'中国語':languageLabel(code)
  return code==='zh-CN'?'中文':lang==='zh-CN'?languageLabel(code).replace(/语$/,'文'):languageLabel(code)
}
// A rough look at the script, enough to tell whether something is written in another language.
export function foreignTo(text:string,target?:string):string|undefined{
  const n=(re:RegExp)=>text.match(re)?.length||0
  const kana=n(/[\u3040-\u30ff]/g),han=n(/\p{Script=Han}/gu),hangul=n(/\p{Script=Hangul}/gu),latin=n(/\p{Script=Latin}/gu)
  const own=kana>4&&kana*8>han?'ja':hangul>4&&hangul>latin/4?'ko':han>4&&han*6>latin?'zh-CN':latin>12?'en':undefined
  return own&&own!==target?.replace('zh-TW','zh-CN')?own:undefined
}
export function normalizeLanguage(code?:string){
  if(!code||!/^[a-z]{2,3}(?:-[a-z]{2,4})?$/i.test(code)||/^(und|mul|zxx|raw|auto)$/i.test(code))return
  if(/^zh(-|$)/i.test(code))return /-(tw|hk|mo|hant)$/i.test(code)?'zh-TW':'zh-CN'
  const lang=code.toLowerCase().split('-')[0]
  if(lang.length===2)return lang
}
export type SavedTranslation={target:string,source?:string,pairs:[string,string][]}
export function sensitiveLetter(l:Letter){
  return l.kind==='otp'||!!l.code||translationSensitive(l.subject+'\n'+l.text)
}
// Reproject from the current letter even after a slow translation. Only
// renderable strings are copied. Identifiers, URLs and actions stay canonical.
export function projectLetter(l:Letter,render:(s:string)=>string,body?:string):Letter{
  const plan=l.plan
  const optional=(s?:string)=>s?render(s):s
  const template=(s:string)=>s?render(s):s
  return {...l,text:body??render(l.text),subject:render(l.subject),summary:optional(l.summary),
    action:optional(l.action),extra:optional(l.extra),highlight:optional(l.highlight),
    suggestions:l.suggestions?.map(template),
    plan:plan&&{...plan,title:render(plan.title),lead:optional(plan.lead),detail:render(plan.detail),
      draft:template(plan.draft),blocks:plan.blocks.map(b=>b.type==='copy'?b:{...b,label:render(b.label),
        items:b.items.map(i=>({...i,value:render(i.value),reply:template(i.reply)}))})}}
}
export function readingPlan(l:Letter,target:string,fields?:string[]){
  const stored=l.translation?.target===target?l.translation:undefined
  const pairs=new Map<string,string>(stored?.pairs)
  const source=normalizeLanguage(l.translation?.source)
  const mine=l.authored?.language===target?l.authored.text:undefined
  const missing=new Set<string>()
  const letter=projectLetter(l,s=>{
    if(pairs.has(s))return pairs.get(s)!
    if(!s.trim())return s
    missing.add(s)
    return s
  },mine)
  if(fields?.length&&!mine){
    const words=bodyDictionary(stored)
    for(const field of fields)if(!words.has(field))missing.add(field)
  }
  return {letter,missing:[...missing],source,
    translated:letter.text!==l.text||letter.subject!==l.subject||!!stored?.pairs.some(([a,b])=>a!==b)}
}

// Never split surrogate pairs or silently truncate long bodies. Keep the
// original inter-paragraph whitespace when a batch boundary is needed.
export function pieces(s:string,max=11000){
  const out:string[]=[]
  while(s.length>max){
    const prefix=s.slice(0,max)
    let cut=Math.max(prefix.lastIndexOf('\n'),prefix.lastIndexOf('。'),prefix.lastIndexOf('. '))+1
    if(cut<max/2){
      const space=prefix.lastIndexOf(' ')
      cut=space>=max/2?space+1:max-Number(/[\ud800-\udbff]$/.test(prefix))
    }
    for(const match of s.matchAll(translationLiteral)){
      if(match.index>=cut)break
      if(match.index+match[0].length>cut){cut=match.index;break}
    }
    if(!cut)throw Error('oversize')
    out.push(s.slice(0,cut));s=s.slice(cut)
  }
  out.push(s)
  return out
}
export async function translateParts(texts:string[],translate:(batch:string[])=>Promise<{texts:string[],source:string}>){
  const outputs=texts.map(()=>'')
  const parts:{i:number,text:string,before:string,after:string}[]=[]
  texts.forEach((s,i)=>{for(const piece of pieces(s)){
    const text=piece.trim(),before=piece.slice(0,piece.length-piece.trimStart().length)
    parts.push({i,text,before,after:piece.slice(before.length+text.length)})
  }})
  let source:string|undefined
  for(let j=0;j<parts.length;){
    let length=0
    const batch:typeof parts=[]
    while(j<parts.length&&batch.length<64&&length+parts[j].text.length<=11500){
      const entry=parts[j++];length+=entry.text.length;batch.push(entry)
    }
    const nonempty=batch.filter(p=>p.text)
    const result=nonempty.length?await translate(nonempty.map(p=>p.text)):{texts:[],source:''}
    if(result.texts.length!==nonempty.length||result.texts.some(s=>typeof s!=='string'||!s.trim()))throw Error('invalid')
    if(nonempty.length)source??=normalizeLanguage(result.source)||'und'
    let n=0
    for(const p of batch)outputs[p.i]+=p.before+(p.text?result.texts[n++].trim():'')+p.after
  }
  return {texts:outputs,source}
}
