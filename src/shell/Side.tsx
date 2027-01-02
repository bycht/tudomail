import {tr,type Message} from '../i18n.ts'
import type {IconName} from '../design/icons.tsx'
import {Icon} from '../design/icons.tsx'
import {Count,useGlide} from '../ui/parts.tsx'
import {Face} from '../ui/Face.tsx'
import {Lockup} from '../brand/Octopus.tsx'
import {go} from '../nav.ts'
import {newPen} from '../pen.ts'
import {counts} from '../lists.ts'
import {useData,useInbox,useOwnName,useProfileName} from '../store.ts'
import {useView,view,type Place} from '../view.ts'
import {useStage} from '../stage.ts'

export const placeLooks:Record<Place,{name:Message,icon:IconName}>={
  today:{name:'Today',icon:'CheckCircle'},inbox:{name:'Inbox',icon:'Inbox'},papers:{name:'Subscriptions',icon:'BookOpen'},
  later:{name:'Later',icon:'Clock'},star:{name:'Starred',icon:'Star'},done:{name:'Done',icon:'ClipboardDocumentCheck'},
  sent:{name:'Sent',icon:'PaperAirplane'},drafts:{name:'Drafts',icon:'DocumentText'},trash:{name:'Trash',icon:'Trash'},
}
export const capped=(n:number,top=999)=>n>top?top+'+':n
export const mac=/Mac|iP(?:hone|ad)/.test(typeof navigator==='undefined'?'':navigator.platform)
export const modifier=mac?'⌘':'Ctrl'
export function Side(){
  const {place,open,welcome,now}=useView(),box=useInbox(),width=useStage(s=>s.width)
  const profile=useProfileName(),own=useOwnName(),name=welcome?own:profile,face=useData(s=>s.face),n=counts(box,now)
  const rail=width!=='wide'||!!open,ref=useGlide<HTMLElement>(place,rail,welcome)
  const shown:Partial<Record<Place,number|string>>={today:capped(n.today,99),inbox:capped(n.inbox),papers:capped(n.papers),later:capped(n.later),drafts:capped(n.drafts)}
  return <aside className="tk-side" aria-label={tr('Sidebar')}>
    <button className="tk-brand" type="button" aria-label={tr('Tako Mail, back to Today')} onClick={()=>go('today')}><Lockup/></button>
    <button className="tk-btn is-pri" type="button" aria-label={tr('Write')} data-tip={rail?tr('Write'):undefined} data-key="C" onClick={()=>newPen()}><Icon name="PencilSquare" size={22}/><span>{tr('Write')}</span></button>
    <button className="tk-field" type="button" aria-label={tr('Search')} data-tip={rail?tr('Search'):undefined} data-key="/" onClick={()=>view({find:{query:'',hit:0},side:undefined})}>
      <Icon name="MagnifyingGlass" size={22}/><span className="tk-fade">{tr('Search')}</span><kbd className="tk-kbd tk-fade">{modifier} K</kbd></button>
    <nav className="tk-nav" aria-label={tr('Main menu')} data-glide="" ref={ref}>{(Object.keys(placeLooks) as Place[]).map(key=>
      <button key={key} type="button" data-nav={key} aria-current={place===key&&!welcome?'page':undefined} data-tip={rail?tr(placeLooks[key].name):undefined} onClick={()=>go(key)}>
        <Icon name={placeLooks[key].icon} size={22} lit/><span className="tk-fade">{tr(placeLooks[key].name)}</span><Count as="small" className="tk-fade" n={welcome?0:shown[key]}/></button>)}</nav>
    <div className="tk-me"><button className="tk-me-face" type="button" aria-label={tr('Change my picture')} data-tip={tr('Change picture')} onClick={()=>view({panel:{kind:'face',key:'me',name:name||tr('Me')}})}>
      <Face who={{name:name||tr('Me'),me:true,avatar:face}} size={32}/></button><span className="tk-fade">{name||tr('Me')}</span>
      <button className="tk-ib" type="button" aria-label={tr('Settings')} data-tip={tr('Settings')} data-key={modifier+' ,'} onClick={()=>view({settings:'look',side:undefined})}><Icon name="Cog6Tooth" size={22} lit/></button></div>
  </aside>
}
