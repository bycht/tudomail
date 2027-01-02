import type {Letter} from '../model.ts'
import {change} from '../stage.ts'
import {view} from '../view.ts'

/** Answering from the page finishes the letter but leaves it open. */
export function settleAnswer(l:Letter,finish:()=>()=>void){
  let undo=()=>{}
  change(()=>{undo=finish();view({menu:undefined})},'side')
  return l.folder==='trash'?()=>{}:()=>change(undo,'side:back')
}
