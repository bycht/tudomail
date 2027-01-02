import {useLayoutEffect,useRef} from 'react'
import {tr} from '../i18n.ts'
import {Btn,Count,Ib,type Tone} from '../ui/parts.tsx'
import type {IconName} from '../design/icons.tsx'
import {rise} from '../design/motion.ts'
import {useInbox} from '../store.ts'
import {useView,view} from '../view.ts'
import {putBack,tick,toggleRead,trash} from '../done.ts'
import {laterMenu} from '../menus.ts'
import {selectable,selectAll} from '../select.ts'
import {putAway,quitChosen} from './Papers.tsx'

/** What can be done to everything that is selected. */
export function Bulk(){
  const {picked,chosen,place}=useView(),box=useInbox(),ref=useRef<HTMLDivElement>(null),papers=place==='papers',n=papers?chosen.length:picked.length
  useLayoutEffect(()=>{rise(ref.current,40)},[])
  const on=new Set(picked),fresh=box.letters.some(l=>on.has(l.id)&&!l.read),more=!papers&&selectable().some(id=>!on.has(id))
  type Act=[string,IconName,(e:React.MouseEvent<HTMLElement>)=>void,Tone?]
  const acts:Act[]=papers?[[tr('Straight to Done'),'ClipboardDocumentCheck',()=>putAway(chosen)],[tr('Unsubscribe'),'XMark',()=>quitChosen(chosen),'bad']]:
    place==='done'?[[tr('Put back'),'InboxArrowDown',()=>putBack(picked)],[tr('Delete'),'Trash',()=>trash(picked),'bad']]:
    [[tr('Finished'),'Check',()=>tick(picked)],[tr('Later'),'Clock',e=>laterMenu(e.currentTarget,picked)],fresh?[tr('As read'),'EnvelopeOpen',()=>toggleRead(picked)]:[tr('As unread'),'Envelope',()=>toggleRead(picked)],[tr('Delete'),'Trash',()=>trash(picked),'bad']]
  return <div className="tk-floor" data-bulk=""><div className="tk-bulk" role="toolbar" aria-label={tr('Several at once')} ref={ref}><b>{papers?tr('Selected'):tr('Selected')} <Count as="span" className="" n={n}/> {papers?tr('of them'):tr('emails')}</b>
    {more&&<Btn tone="on" size="s" onClick={selectAll}>{tr('Select all')}</Btn>}
    {acts.map(([label,icon,go,tone])=><Btn key={label} icon={icon} tone={tone} onClick={go}>{label}</Btn>)}<i/>
    <Ib icon="XMark" label={tr('Clear selection')} tip={tr('Cancel')} hot="Esc" onClick={()=>view({picked:[],chosen:[]})}/></div></div>
}
