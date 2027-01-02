import {create} from 'zustand'
import {tr} from './i18n.ts'
import {now} from './clock.ts'
import {inbox,pref,updateLetters,useAI,useData} from './store.ts'
import {prepareAgain} from './assistant.ts'
import {change} from './stage.ts'
import {toast} from './toast.ts'
import {kindName} from './cards/kinds.ts'
import {complete,type CardKind} from './cards/spec.ts'
import {cardSpec} from './cards/older.ts'
import {sourceKey} from './model.ts'
import {dropCard} from './cards/state.ts'

/** The reader says what an email is really about. The card is made again, and mail from the same sender is read that way. */
export const useRecast=create<{id?:string,kind?:CardKind}>(()=>({}))
export function recast(id:string,kind:CardKind){
  const l=inbox().letters.find(x=>x.id===id)
  if(!l)return
  const {box,casts}=useData.getState(),{account}=useAI.getState()
  const asked=box==='local'&&!!account.provider&&!account.error&&!l.code&&l.folder==='inbox'&&!l.result
  dropCard(id)
  if(box==='local')pref({casts:{...casts,[sourceKey(l)]:kind}})
  const say=()=>toast(tr('Now a card for “{0}”. Mail like this will be read that way',kindName(kind)),{icon:'Sparkles'})
  if(asked){
    change(()=>{updateLetters([id],{cast:kind,sure:true});prepareAgain(id)},'board')
    say()
    return
  }
  change(()=>useRecast.setState({id,kind}))
  setTimeout(()=>{
    change(()=>{
      updateLetters([id],x=>{
        // Keep the facts when the new kind can use them. Otherwise the card quotes the email.
        const spec=cardSpec(x),next=spec&&{...spec,kind}
        return {...x,cast:kind,sure:true,result:undefined,finished:undefined,added:x.added??now(),
          ...(next&&complete(next)&&x.plan?{plan:{...x.plan,doubt:undefined,spec:next}}:{plan:x.plan&&{...x.plan,doubt:undefined,spec:{kind:'note' as const}}})}
      })
      useRecast.setState({id:undefined,kind:undefined})
    },'board')
    say()
  },1500)
}
