import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {routeSubscriptions} from '../store.ts'
import {toast} from '../toast.ts'
import {quitSubscription} from '../quit.ts'
import type {CardState} from './state.ts'
import type {Ctx} from './bodies.tsx'

// Results that are more than finishing a card.
export function applySample(_:string,keep:(patch:Partial<CardState>)=>void,finish:Ctx['finish']){
  keep({phase:'busy',busy:tr('Submitting')})
  setTimeout(()=>finish(tr('applied, answer within 3 days'),'Applied'),1100)
}
/** Future issues skip the briefing and go straight to Done. */
export function routeAway(l:Letter,finish:Ctx['finish']){
  routeSubscriptions([l],'done')
  finish(tr('goes straight to Done from now on'),'Kept')
}
export function unsubscribeFrom(l:Letter,finish:Ctx['finish']){
  void quitSubscription(l).then(result=>{
    if(result==='ok')finish(tr('asked to unsubscribe'))
    else if(result==='web')toast(tr('Finish on the page that opened'),{icon:'ArrowTopRightOnSquare',action:{label:tr('I unsubscribed'),onClick:()=>finish(tr('unsubscribed'))}})
    else toast.error(tr('The request did not go out'))
  })
}
