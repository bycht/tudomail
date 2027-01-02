import {useEffect} from 'react'
import {tr} from '../i18n.ts'
import {Btn,Spin} from '../ui/parts.tsx'
import {inbox} from '../store.ts'
import {useMail} from '../sync.ts'
import {useView,view} from '../view.ts'
import {closeOver} from '../stage.ts'
import {spaced} from '../cards/words.ts'
import {personOf} from './people.ts'
import {Over} from './Over.tsx'
import {onShut} from './shut.ts'

/** The window was closed while mail is on its way. It closes by itself once that is done. */
export function HaltBox(){
  return useView(s=>s.halt)?<Box/>:null
}
function Box(){
  const outbox=useMail(s=>s.outbox),n=outbox.length,to=n===1?inbox().drafts.find(d=>d.id===outbox[0])?.to.split(/[,;]/)[0].trim():undefined
  const stay=()=>void closeOver('halt',()=>view({halt:undefined}))
  useEffect(()=>onShut('halt',stay))
  useEffect(()=>{if(!n){view({halt:undefined});window.breeze?.leave?.()}},[n])
  const title=n>1?tr('{0} emails are still going out',n):tr('One email is still going out')
  return <Over name="halt" shut={tr('Keep it open')} onShut={stay} z={54}><section className="tk-dialog" role="alertdialog" aria-label={title} data-box=""><h2>{title}</h2><p>{to?tr('The one for{0} is leaving, a few seconds will do.',spaced(personOf(inbox(),to)?.name??to.split('@')[0])):tr('A few seconds will do.')}</p>
    <footer><Btn tone="quiet" onClick={stay}>{tr('Keep it open')}</Btn><button className="tk-btn" type="button" data-first="" onClick={()=>window.breeze?.leave?.(true)}><Spin/><span>{tr('Closes when it is done')}</span></button></footer></section></Over>
}
