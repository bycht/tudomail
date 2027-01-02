import {tr} from './i18n.ts'
import {toast} from './toast.ts'
import {calendarFile,type CalendarItem} from './calendarFile.ts'

// Everything that leaves the app: the browser, the clipboard and files.
export async function copyText(text:string){
  try{
    if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(text);return true}
  }catch{/* fall back on file URLs */}
  const input=document.createElement('textarea'),last=document.activeElement
  input.value=text
  input.style.cssText='position:fixed;left:-9999px;top:0;opacity:0'
  document.body.append(input)
  input.select()
  let ok=false
  try{ok=document.execCommand('copy')}catch{/* the text stays selected */}
  input.remove()
  if(last instanceof HTMLElement)last.focus({preventScroll:true})
  return ok
}
export async function copyAndSay(text:string,say:string){
  if(await copyText(text))toast(say,{icon:'Square2Stack'})
  else toast.error(tr('Couldn’t copy. Select it and press Ctrl C'))
}
/** quiet leaves it to the caller to say that no browser opened. */
export async function visit(url:string,quiet=false){
  if(!window.breeze){
    window.open(url,'_blank','noopener,noreferrer')
    return true
  }
  const ok=await window.breeze.openMailLink(url).catch(()=>false)
  if(!ok&&!quiet){
    await copyText(url)
    toast.error(tr('Couldn’t open a browser. The address is copied'))
  }
  return ok
}
export const hostOf=(url:string)=>{try{return new URL(url).host.replace(/^www\./,'')}catch{return url}}
export function download(name:string,data:BlobPart,type:string){
  const url=URL.createObjectURL(new Blob([data],{type}))
  const a=document.createElement('a')
  a.href=url
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(url),10_000)
}
export const safeName=(name:string)=>name.replace(/[\\/:*?"<>|\u0000-\u001f]+/g,' ').trim().slice(0,80)||'Tako Mail'
/** Straight into the calendar of the system. In a browser a file is the closest to that. */
export async function addToCalendar(items:CalendarItem[]){
  return window.breeze?.openCalendar?window.breeze.openCalendar(items).catch(()=>false):saveCalendar(items)
}
/** One calendar file with everything in it. False when the reader cancelled. */
export async function saveCalendar(items:CalendarItem[]){
  if(window.breeze?.saveCalendar)return window.breeze.saveCalendar(items).catch(()=>false)
  const text=calendarFile(items)
  if(!text)return false
  download(safeName(items[0].title)+'.ics',text,'text/calendar')
  return true
}
