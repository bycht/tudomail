import {create} from 'zustand'
import type {Letter} from '../model.ts'
import {updateLetters,useData} from '../store.ts'

// How an open letter is shown. Forgotten when the app closes.
type Shown={plain?:boolean,raw?:boolean,quoted?:boolean,
  /** The sample plays a translation being made. */
  busy?:boolean,
  /** One letter was translated on request although translation is off. */
  once?:'busy'|'done'|'bad'}
export const useShown=create<Record<string,Shown>>(()=>({}))
export const patchShown=(id:string,next:Shown)=>useShown.setState(s=>({[id]:{...s[id],...next}}))
export const plainShown=(id:string)=>!!useShown.getState()[id]?.plain
export const flipPlain=(id:string)=>patchShown(id,{plain:!plainShown(id)})
export const flipRaw=(id:string)=>patchShown(id,{raw:!useShown.getState()[id]?.raw})
export const flipQuoted=(id:string)=>patchShown(id,{quoted:!useShown.getState()[id]?.quoted})
/** Forget the stored translation. The open letter asks for a new one. */
export function translateAgain(l:Letter){
  patchShown(l.id,{raw:false})
  if(useData.getState().box==='demo'){
    patchShown(l.id,{busy:true})
    setTimeout(()=>patchShown(l.id,{busy:false}),1400)
  }else if(l.translation)updateLetters([l.id],{translation:{...l.translation,pairs:[]}})
}
