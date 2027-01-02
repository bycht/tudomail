import {tr} from '../i18n.ts'
import {Icon} from '../design/icons.tsx'
import {go} from '../nav.ts'
import {newPen} from '../pen.ts'
import {counts} from '../lists.ts'
import {useInbox} from '../store.ts'
import {useView,view} from '../view.ts'

/** The bar at the bottom of a phone. */
export function Dock(){
  const {place,now}=useView(),n=counts(useInbox(),now)
  return <nav className="tk-dock" aria-label={tr('Main menu')}>
    <button type="button" aria-current={place==='today'?'page':undefined} data-at="over" onClick={()=>go('today')}><Icon name="CheckCircle" size={22} lit/>{tr('Today')}{n.today>0&&<em>{n.today}</em>}</button>
    <button type="button" aria-current={place==='inbox'?'page':undefined} onClick={()=>go('inbox')}><Icon name="Inbox" size={22} lit/>{tr('Inbox')}{n.inbox>0&&<em>{n.inbox}</em>}</button>
    <button className="tk-dock-pen" type="button" aria-label={tr('Write')} onClick={()=>newPen()}><Icon name="PencilSquare" size={22}/></button>
    <button type="button" aria-current={place==='papers'?'page':undefined} onClick={()=>go('papers')}><Icon name="BookOpen" size={22} lit/>{tr('Subscriptions')}</button>
    <button type="button" onClick={()=>view({find:{query:'',hit:0}})}><Icon name="MagnifyingGlass" size={22}/>{tr('Search')}</button></nav>
}
