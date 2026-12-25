import { tr } from './i18n.ts'
import { Logo } from './brand/Logo.tsx'
import clsx from 'clsx'
import { useMail } from './sync.ts'
import { MailPlus, Bin, BoxIcon, DraftIcon, Gear, ImportIcon, Plane, Tray, Shine, GoldStar, SquarePen, PanelLeftClose, PanelLeftOpen, Search, ChevronsUpDown, MenuIcon, Settings, Inbox, Sparkles, More } from './icons.ts'
import { sections, makeDraft, pendingActions } from './model.ts'
import { Chats, LayersIcon } from './icons.ts'
import type { Section } from './model.ts'
import { useProfileName, useData, useInbox, useFeedLetters, useDemo, useView, go, pref, show } from './store.ts'
import { IconButton, Tip } from './ui.tsx'

const nav = [
  ['today',Shine,'#3882ff'],['all',Tray,'#6392cf'],['chats',Chats,'#27ad86'],['digest',LayersIcon,'#9468e7'],['starred',GoldStar,'#ffb62e'],
  ['drafts',DraftIcon,'#9f84e9'],['sent',Plane,'#4f9afe'],['archive',BoxIcon,'#68a596'],['trash',Bin,'#8a9bb3'],
] as const
const mobile = [['today',Sparkles,'Today'],['all',Inbox,'Inbox'],['write',SquarePen,'Compose'],['chats',Chats,'Chats'],['more',More,'More']] as const
export function compose() { show({type:'compose',draft:makeDraft()}) }
export const mod = /Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl'
export function Sidebar({drawer=false}:{drawer?:boolean}) {
  const current=useView(s=>s.section), now=useView(s=>s.now)
  const folded=useData(s=>s.folded)&&!drawer
  const demo=useDemo()
  const name=useProfileName()
  const account=useInbox()
  const {accounts,status,error}=useMail()
  const add=!!window.breeze?.mail&&!accounts.length&&!error
  const attention=!!error||accounts.some(a=>!a.paused&&status[a.id]?.error)
  const label=demo?tr('Demo inbox'):window.breeze?.mail?tr('Unified inbox'):tr('Local inbox')
  const manage=window.breeze?.mail?tr('Mail accounts'):tr('Switch inbox')
  const summary=attention?tr('Check connection'):label
  const feed=useFeedLetters()
  const counts:Partial<Record<Section,number>> = {
    today:pendingActions(feed,now,'smart').length,
    all:account.letters.filter(l=>l.folder==='inbox'&&!l.read).length,drafts:account.drafts.length
  }
  const tip=(t:string)=>folded?t:''
  return <aside className={clsx('rail',folded&&'folded',drawer&&'drawer-rail')} aria-label={tr('Mailbox sidebar')}>
    <div className="identity">
      <Tip text={tip(tr('Expand sidebar'))} side="right">
        <button type="button" data-kubai-trigger="" aria-label={folded?tr('Expand sidebar'):tr('Tudo Mail home')} className="logo" onClick={()=>folded?pref({folded:false}):go()}>
          <Logo/>
          {folded ? <PanelLeftOpen className="show-fold" size={20}/> : <span>Tudo Mail</span>}
        </button>
      </Tip>
      {!drawer&&!folded&&<IconButton label={tr('Collapse sidebar')} className="rail-collapse" onClick={()=>pref({folded:true})}><PanelLeftClose trigger="parent" size={18} strokeWidth={1.65}/></IconButton>}
    </div>
    <div className="rail-inner">
      <Tip text={tip(tr('Compose'))} side="right">
        <button className="write-mail" type="button" data-kubai-trigger="" onClick={compose} aria-label={tr('Compose')}>
          <SquarePen size={19} trigger="parent" strokeWidth={1.9}/><span>{tr('Compose')}</span>
        </button>
      </Tip>
      <nav className="rails" aria-label={tr('Mail folders')}>
        <Tip text={tip(tr('Search mail'))} side="right">
          <button className="link-row search-launch" data-kubai-trigger="" aria-label={tr('Search mail')+' '+mod+' K'} aria-keyshortcuts="Control+k Meta+k" onClick={()=>show({type:'search'})}>
            <Search size={20} strokeWidth={1.8} trigger="parent"/><span>{tr('Search mail')}</span><kbd aria-hidden="true">{mod} K</kbd>
          </button>
        </Tip>
        {nav.map(([key,Icon,color])=><Tip text={tip(tr(sections[key]))} side="right" key={key}>
          <button type="button" className={clsx('link-row',current===key&&'active',key==='drafts'&&'split-row')} data-kubai-trigger=""
            aria-current={current===key?'page':undefined} aria-label={tr(sections[key])+(counts[key]?' '+(key==='all'?tr('{0} unread',counts[key]!):counts[key]):'')} onClick={()=>go(key)}>
            <Icon className="rail-icon" trigger="parent" size={22} color={current===key&&key!=='starred'?'#2675ff':color}/>
            <span>{tr(sections[key])}</span>
            {!!counts[key] && <small aria-hidden="true">{counts[key]}</small>}
          </button>
        </Tip>)}
      </nav>
    </div>
    <div className="rail-bottom">
      {add?<Tip text={tip(tr('Add account'))} side="right"><button className="link-row" data-kubai-trigger="" aria-label={tr('Add account')} onClick={()=>show({type:'mailSetup'})}>
        <MailPlus size={21} className="rail-icon" color="#5289f7" trigger="parent"/><span>{tr('Add account')}</span></button></Tip>:
      <Tip text={tip(tr('Import mail'))} side="right"><button className="link-row" data-kubai-trigger="" aria-label={tr('Import mail')} onClick={()=>show({type:'import'})}>
        <ImportIcon size={21} className="rail-icon" color="#678fe3" trigger="parent"/><span>{tr('Import mail')}</span></button></Tip>}
      <Tip text={tip(tr('Settings'))} side="right"><button className="link-row" data-kubai-trigger="" aria-label={tr('Settings')} onClick={()=> show({type:'settings'})}>
        <Gear size={21} className="rail-icon" color="#8492a9" trigger="parent"/><span>{tr('Settings')}</span></button></Tip>
      <Tip text={tip(manage)} side="right"><button type="button" className="account-btn" data-kubai-trigger="" aria-label={manage+' · '+(name||label)+(name||attention?' '+summary:'')} onClick={()=>show({type:'account'})}>
        <i className="account-img" data-initial={name?[...name.trim()][0]?.toUpperCase():undefined} aria-hidden="true">{!name&&<Inbox size={18}/>}</i><span><b>{name||label}</b>{(name||attention)&&<small className={attention?'danger-text':''}>{summary}</small>}</span>
        <ChevronsUpDown size={15} trigger="parent"/>
      </button></Tip>
    </div>
  </aside>
}
export function MobileNav(){
  const current=useView(s=>s.section)
  return <nav aria-label={tr('Main navigation')} className="bottom-bar">
    {mobile.map(([type,Icon,label])=><button key={type} data-kubai-trigger="" className={clsx(current===type&&'active',type==='write'&&'quick-write')}
      aria-current={current===type?'page':undefined} onClick={()=>type==='more'?show({type:'navigation'}):type==='write'?compose():go(type)} aria-label={tr(label)}>
      <Icon size={21} trigger="parent" strokeWidth={1.8} variant={current===type?'solid-tint':'outline'}/><span>{tr(label)}</span>
    </button>)}
  </nav>
}
export function MobileTop(){
  return <div className="mobile-top">
    <IconButton label={tr('Open sidebar')} onClick={()=>show({type:'navigation'})}><MenuIcon size={21}/></IconButton>
    <button type="button" data-kubai-trigger="" onClick={()=>show({type:'account'})} className="mobile-wordmark"><Logo compact/>Tudo Mail</button>
    <IconButton label={tr('Search mail')} onClick={()=>show({type:'search'})}><Search size={20}/></IconButton>
    <IconButton label={tr('Settings')} onClick={()=>show({type:'settings'})}><Settings size={20}/></IconButton>
  </div>
}
