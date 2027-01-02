import {language,tr} from '../i18n.ts'

// Numbers as they read next to text. Whole amounts have no decimals.
const symbols=/^[¥￥$€£]$/
export function figure(n:number){
  return new Intl.NumberFormat(language()==='en'?'en-US':language(),{minimumFractionDigits:Number.isInteger(n)?0:2,maximumFractionDigits:2}).format(n)
}
export function money(n:number,unit=''){
  return symbols.test(unit)?unit+figure(n):figure(n)+(unit?language()==='ja'||/^[\u3400-\u9fff]{2,}/.test(unit)?unit:' '+unit:'')
}
/** A space between Chinese and Latin text or digits, none between two CJK words. English texts bring their own space after the name. */
export function spaced(name:string){
  if(language()==='en')return ' '+name
  return (/^[\x20-\x7e]/.test(name)?' ':'')+name+(/[\x20-\x7e]$/.test(name)?' ':'')
}
export const spacedEnd=(name:string)=>spaced(name).trimEnd()
/** A list of names with the separator of the language. */
export const listed=(items:string[])=>items.join(language()==='en'?', ':'、')
/** 3 h 20 min. */
export function span(ms:number){
  const minutes=Math.max(1,Math.floor(ms/60_000)),h=Math.floor(minutes/60),m=minutes%60
  return h?m?tr('{0} h {1} min',h,m):tr('{0} h',h):tr('{0} min',m)
}
