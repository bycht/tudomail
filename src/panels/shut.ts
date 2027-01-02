import {look,view} from '../view.ts'
import {closeOver} from '../stage.ts'
import {all,isLeaving} from './leaving.ts'

// What Escape and the cross do. The topmost thing goes first.
export const shutAsk=()=>closeOver('ask',()=>view({ask:undefined}))
export const shutFind=()=>closeOver('find',()=>view({find:undefined}))
export const shutPopup=()=>view({popup:undefined})
const handlers=new Map<string,()=>void>()
/** A panel that has something to save or cancel registers its own way out. */
export function onShut(name:string,run:()=>void){
  handlers.set(name,run)
  return ()=>{if(handlers.get(name)===run)handlers.delete(name)}
}
export const shut=(name:string)=>handlers.get(name)?.()
export function shutTop(){
  const s=look()
  if(s.popup){shutPopup();return true}
  if(isLeaving())return true
  if(s.ask){void shutAsk();return true}
  const top=all().at(-1)
  if(top){shut(top);return true}
  if(s.pen){shut('pen');return true}
  return false
}
