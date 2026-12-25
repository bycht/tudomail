/** A view is authored for one message. Its editable state stays on this device. */
export type LiveView = {source:string, state?:string, goal?:string}
export type ViewEvent = {name:string,value:string|boolean,type:'click'|'input'}
export type ViewFrame = {markup:string,state:string}
export type ViewRequest = {source:string,state?:string,event?:ViewEvent}
export const sourceLimit=12_000
export const stateLimit=24_000
export const markupLimit=36_000
export const fieldName=/^[a-zA-Z][a-zA-Z0-9_-]{0,47}$/
export const validName=(s:string)=>fieldName.test(s)&&!Object.hasOwn(Object.prototype,s)

export function viewSource(value:unknown):string|undefined {
  if(typeof value!=='string'||value.length>sourceLimit)return
  const source=value.trim().replace(/^```(?:javascript|js)?\s*\n([\s\S]*?)\n```$/i,'$1').trim()
  if(!source||!/\breturn\b/.test(source)||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(source))return
  if(/^\s*</.test(source)||/<\/?(?:script|iframe|style|form|object)\b/i.test(source))return
  return source
}

export function validState(data:string) {
  if(typeof data!=='string'||data.length>stateLimit)return false
  try{
    // The string is never spread into host options, HTML props, or the mailbox.
    const obj=JSON.parse(data)
    return !!obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).every(validName)
  }catch{return false}
}
