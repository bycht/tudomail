import clsx from 'clsx'
import { Bin, BoxIcon, DraftIcon, Gear, ImportIcon, Plane, Tray, Shine, GoldStar, SquarePen, PanelLeftClose, PanelLeftOpen, Search, ChevronsUpDown, MenuIcon, Settings, Inbox, Star, Sparkles, More } from './icons.ts'
import { sections, makeDraft, tasksFor } from './model.ts'
import type { Section } from './model.ts'
import { useData, useInbox, useDemo, useView, go, pref, show } from './store.ts'
import { IconButton, Tip } from './ui.tsx'

const nav = [
  ['today',Shine,'#3882ff'],['all',Tray,'#6392cf'],['starred',GoldStar,'#ffb62e'],
  ['drafts',DraftIcon,'#9f84e9'],['sent',Plane,'#4f9afe'],['archive',BoxIcon,'#68a596'],['trash',Bin,'#8a9bb3'],
] as const
const mobile = [['today',Sparkles,'行动'],['all',Inbox,'收件箱'],['write',SquarePen,'写信'],['starred',Star,'星标'],['more',More,'更多']] as const
export function compose() { show({type:'compose',draft:makeDraft()}) }
export const mod = /Mac|iPhone|iPad/.test(navigator.platform)?'⌘':'Ctrl'
export function Sidebar({drawer=false}:{drawer?:boolean}) {
  const current=useView(s=>s.section), now=useView(s=>s.now)
  const folded=useData(s=>s.folded)&&!drawer
  const demo=useDemo()
  const name=useData(s=>s.name)
  const account=useInbox()
  const counts:Partial<Record<Section,number>> = {
    today:tasksFor(account.letters,now,'pending','smart').length,
    all:account.letters.filter(l=>l.folder==='inbox'&&!l.read).length,drafts:account.drafts.length
  }
  const tip=(t:string)=>folded?t:''
  return <aside className={clsx('rail',folded&&'folded',drawer&&'drawer-rail')} aria-label="邮箱侧栏">
    <div className="identity">
      <Tip text={tip('展开侧栏')} side="right">
        <button type="button" data-kubai-trigger="" aria-label={folded?'展开侧栏':'信风首页'} className="logo" onClick={()=>folded?pref({folded:false}):go()}>
          <Plane className="brand-mark" size={40} color="#2879ff" trigger="parent"/>
          {folded ? <PanelLeftOpen className="show-fold" size={20}/> : <span>信风</span>}
        </button>
      </Tip>
      {!drawer&&!folded&&<IconButton label="收起侧栏" className="rail-collapse" onClick={()=>pref({folded:true})}><PanelLeftClose trigger="parent" size={18} strokeWidth={1.65}/></IconButton>}
    </div>
    <div className="rail-inner">
      <Tip text={tip('写邮件')} side="right">
        <button className="write-mail" type="button" data-kubai-trigger="" onClick={compose} aria-label="写邮件">
          <SquarePen size={19} trigger="parent" strokeWidth={1.9}/><span>写邮件</span>
        </button>
      </Tip>
      <nav className="rails" aria-label="邮件导航">
        <Tip text={tip('搜索邮件')} side="right">
          <button className="link-row search-launch" data-kubai-trigger="" aria-label={'搜索邮件 '+mod+' K'} aria-keyshortcuts="Control+k Meta+k" onClick={()=>show({type:'search'})}>
            <Search size={20} strokeWidth={1.8} trigger="parent"/><span>搜索邮件</span><kbd aria-hidden="true">{mod} K</kbd>
          </button>
        </Tip>
        {nav.map(([key,Icon,color])=><Tip text={tip(sections[key])} side="right" key={key}>
          <button type="button" className={clsx('link-row',current===key&&'active',key==='drafts'&&'split-row')} data-kubai-trigger=""
            aria-current={current===key?'page':undefined} aria-label={sections[key]+(counts[key]?' '+counts[key]+(key==='all'?' 封未读':' 项'):'')} onClick={()=>go(key)}>
            <Icon className="rail-icon" trigger="parent" size={22} color={current===key&&key!=='starred'?'#2675ff':color}/>
            <span>{sections[key]}</span>
            {!!counts[key] && <small aria-hidden="true">{counts[key]}</small>}
          </button>
        </Tip>)}
      </nav>
    </div>
    <div className="rail-bottom">
      <Tip text={tip('导入邮件')} side="right"><button className="link-row" data-kubai-trigger="" aria-label="导入邮件" onClick={()=>show({type:'import'})}>
        <ImportIcon size={21} className="rail-icon" color="#678fe3" trigger="parent"/><span>导入邮件</span></button></Tip>
      <Tip text={tip('设置')} side="right"><button className="link-row" data-kubai-trigger="" aria-label="设置" onClick={()=> show({type:'settings'})}>
        <Gear size={21} className="rail-icon" color="#8492a9" trigger="parent"/><span>设置</span></button></Tip>
      <Tip text={tip('切换邮箱')} side="right"><button type="button" className="account-btn" data-kubai-trigger="" aria-label={'切换邮箱 · '+name+' '+(demo?'示例邮箱':'本机邮箱')} onClick={()=>show({type:'account'})}>
        <i className="account-img"/><span><b>{name}</b><small>{demo?'示例邮箱':'本机邮箱'}</small></span>
        <ChevronsUpDown size={15} trigger="parent"/>
      </button></Tip>
    </div>
  </aside>
}
export function MobileNav(){
  const current=useView(s=>s.section)
  return <nav aria-label="底部导航" className="bottom-bar">
    {mobile.map(([type,Icon,label])=><button key={type} data-kubai-trigger="" className={clsx(current===type&&'active',type==='write'&&'quick-write')}
      aria-current={current===type?'page':undefined} onClick={()=>type==='more'?show({type:'navigation'}):type==='write'?compose():go(type)} aria-label={label}>
      <Icon size={21} trigger="parent" strokeWidth={1.8} variant={current===type?'solid-tint':'outline'}/><span>{label}</span>
    </button>)}
  </nav>
}
export function MobileTop(){
  return <div className="mobile-top">
    <IconButton label="打开侧栏" onClick={()=>show({type:'navigation'})}><MenuIcon size={21}/></IconButton>
    <button onClick={()=>show({type:'account'})} className="mobile-wordmark"><Plane color="#2675fe" size={25}/>信风</button>
    <IconButton label="搜索邮件" onClick={()=>show({type:'search'})}><Search size={20}/></IconButton>
    <IconButton label="设置" onClick={()=>show({type:'settings'})}><Settings size={20}/></IconButton>
  </div>
}
