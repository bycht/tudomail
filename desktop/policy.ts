import {draftUri,safeUrl} from '../src/model.ts'
import type {Outgoing} from './bridge.ts'

export const origin='breeze://app/'
export const policy=[
  "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'none'",
  "script-src 'self'", "style-src 'self' 'unsafe-inline'", "img-src 'self' data:",
  "font-src 'self' data:", "manifest-src 'self'", "connect-src 'self'", "worker-src 'self'"
].join('; ')
// Only the isolated static worker needs WASM. The main document keeps its
// original script policy. A view has no HTTP, nested worker or script imports.
export function assetPolicy(path:string){
  return /^assets\/live\.worker-[a-zA-Z0-9_-]+\.js$/.test(path)
    ?"default-src 'none'; script-src 'wasm-unsafe-eval'; connect-src 'none'; worker-src 'none'":policy
}

export function assetPath(raw:string) {
  let url
  try { url=new URL(raw) } catch {return}
  if (url.protocol!=='breeze:' || url.host!=='app' || url.username || url.password || url.search || url.hash) return
  const path=url.pathname.slice(1) || 'index.html'
  if (/^(?:index\.html|manifest\.webmanifest|mark\.png|touch\.png|notices\.txt)$/.test(path) ||
    /^assets\/[a-zA-Z0-9_.-]+\.(?:css|js|png|woff2|webp|svg)$/.test(path)) return path
}

export function externalUrl(input:unknown) {
  if(typeof input!=='string' || /[\x00-\x20\x7f]/.test(input))return
  return safeUrl(input)
}

export function mailto(input:unknown) {
  if(!input||typeof input!=='object')return
  const {to,subject,text}=input as Outgoing
  if(typeof to!=='string'||typeof subject!=='string'||typeof text!=='string'||
    !text.trim()||to.length>260||subject.length>320||text.length>8000)return
  try {
    const uri=draftUri({id:'',time:0,to,subject,text})
    return uri&&uri.length<=8000?uri:undefined
  } catch {return}
}

export type Bounds={x:number,y:number,width:number,height:number}
export function restoreWindow(saved:unknown,areas:Bounds[]){
  if(!saved || typeof saved!=='object')return
  const {x,y,width,height,maximized}=saved as Bounds & {maximized?:boolean}
  if (![x,y,width,height].every(Number.isSafeInteger) || width<860 || height<600)return
  const monitor=areas.find(a=>x+width/2>=a.x && x+width/2<a.x+a.width && y>=a.y-2 && y+40<a.y+a.height)
  if(!monitor)return
  const w=Math.min(width,monitor.width)
  const h=Math.min(height,monitor.height)
  return {width:w,height:h,x:Math.max(monitor.x,Math.min(x,monitor.x+monitor.width-w)),
    y:Math.max(monitor.y,Math.min(y,monitor.y+monitor.height-h)),maximized:maximized===true}
}
