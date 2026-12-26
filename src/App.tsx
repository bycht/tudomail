import { tr } from './i18n.ts'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import { MotionConfig, useReducedMotion } from 'motion/react'
import { Toaster } from 'sonner'
import { useData, useView, useAI, show, view, go, pref, inbox, backToList } from './store.ts'
import { sections, pendingActions } from './model.ts'
import { InboxPage } from './chats.tsx'
import { DigestPage } from './digest.tsx'
import { Sidebar, MobileNav, compose } from './sidebar.tsx'
import { Check, CircleAlert, Info, IconMotion } from './icons.ts'
import { Today } from './today.tsx'
import { OtherViews, Windows } from './windows.tsx'
import './base.css'
import './layout.css'
import './cards.css'
import './panels.css'
import './mail.css'
import './assistant.css'
import './accounts.css'
import './snooze.css'
import './access.css'
import './desktop.css'
import './mailTools.css'
import './reading.css'
import './chats.css'
import './profiles/profiles.css'
import './inbox.css'
import './live/live.css'
import './dark.css'
import { readyReply } from './route.ts'
import {SendNotice} from './ui.tsx'

export function App(){
  const {section,overlay,editing,saved,inboxMode}=useView()
  const [scrolled,setScrolled]=useState(false)
  const {theme,motion,folded,lang}=useData()
  const reduce=useReducedMotion()
  const [dark,setDark]=useState(window.matchMedia('(prefers-color-scheme:dark)').matches)
  const [drag,setDrag]=useState(false)
  const dragLevel=useRef(0)
  const effective=theme==='dark'||(theme==='system'&&dark)?'dark':'light'
  const letters=useData(s=>s[s.box].letters)
  const now=useView(s=>s.now)
  useEffect(()=>{
    // Wake at an issuer's actual deadline between the regular clock ticks.
    let next=Infinity
    for(const l of letters)if(l.folder==='inbox'&&l.kind==='otp'&&!l.result&&l.expires&&l.expires>now)next=Math.min(next,l.expires)
    if(next-now>10_000)return
    const timer=setTimeout(()=>view({now:Date.now()}),Math.max(0,next-Date.now()))
    return ()=>clearTimeout(timer)
  },[now,letters])
  useEffect(()=>{
    const vv=window.visualViewport
    if (!vv) return
    const update=()=>{
      const gap=window.innerHeight-vv.height
      const on=window.innerWidth<=760 && vv.scale===1 && gap>120
      const root=document.documentElement
      root.toggleAttribute('data-keyboard',on)
      root.style.setProperty('--keyboard',on?Math.max(0,gap-vv.offsetTop)+'px':'0px')
      root.style.setProperty('--visible-height',on?vv.height+'px':'100dvh')
    }
    update()
    vv.addEventListener('resize',update)
    vv.addEventListener('scroll',update)
    return ()=>{vv.removeEventListener('resize',update);vv.removeEventListener('scroll',update)}
  },[])
  useEffect(()=>{
    const query=window.matchMedia('(prefers-color-scheme:dark)')
    const update=()=>setDark(query.matches)
    query.addEventListener('change',update)
    return ()=>query.removeEventListener('change',update)
  },[])
  useLayoutEffect(()=>{
    document.documentElement.dataset.theme=effective
    // Hover colors would otherwise fade across themes while text changes instantly.
    // Finish only paint transitions, leaving gestures and layout motion untouched.
    for(const animation of document.getAnimations()){
      if(animation instanceof CSSTransition && /color$|^box-shadow$/.test(animation.transitionProperty)){
        animation.finish()
      }
    }
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',effective==='dark'?'#151517':'#f7f9fc')
  },[effective])
  useEffect(()=>{
    document.title='Tudo Mail · '+tr(sections[section])
    window.breeze?.theme(effective,lang)
    document.documentElement.dataset.motion=motion?'on':'off'
  },[section,effective,motion,lang])
  useEffect(()=>{
    const tick=()=>view({now:Date.now()})
    const timer=setInterval(tick,10_000)
    const key=(e:KeyboardEvent)=>{
      document.documentElement.dataset.input='keyboard'
      if(e.defaultPrevented || e.isComposing || e.altKey)return
      const target=e.target as HTMLElement
      if (target.matches('input,textarea,select,[contenteditable="true"]')||document.querySelector('[role=menu]')) return
      if (useView.getState().overlay) return
      const mod=e.metaKey||e.ctrlKey
      const k=e.key.toLowerCase()
      if ((mod&&k==='k')||(!mod&&k==='/')) {e.preventDefault();show({type:'search'});return}
      if(mod){
        if(k==='n'){e.preventDefault();compose()}
        if(k==='o'){e.preventDefault();show({type:'import'})}
        if(k===','){e.preventDefault();show({type:'settings'})}
        return
      }
      if(k==='c'){e.preventDefault();compose()}
      if(k==='?'){e.preventDefault();show({type:'help'})}
      if(k==='['&&window.innerWidth>940)pref(s=>({folded:!s.folded}))
      if(k==='f'){
        const progress=useAI.getState().progress
        const task=pendingActions(inbox().letters.filter(l=>!progress.has(l.id)||readyReply(l)),Date.now(),useData.getState().sort)[0]
        if(task) { e.preventDefault();view({editing:undefined});show({type:'focus',id:task.id}) }
      }
      if(k==='1')go()
      if(k==='2')go('all')
      if(k==='3')go('starred')
      if(k==='escape'){
        const {section,chat,chatOrigin,fromList}=useView.getState()
        if(section==='all'&&fromList&&!chatOrigin)backToList()
        else if(section==='all'&&chat&&window.innerWidth<=760)
          view({chat:chatOrigin,chatOrigin:undefined,anchor:undefined,...(chatOrigin?{inboxMode:'people' as const}:{})})
        else view({editing:undefined})
      }
    }
    const pointer=()=>document.documentElement.dataset.input='pointer'
    window.addEventListener('keydown',key)
    document.addEventListener('pointerdown',pointer,true)
    window.addEventListener('focus',tick)
    return ()=>{clearInterval(timer);window.removeEventListener('keydown',key);window.removeEventListener('focus',tick);document.removeEventListener('pointerdown',pointer,true)}
  },[])
  useEffect(()=>{
    function enter(ev:DragEvent){
      if(!ev.dataTransfer?.types.includes(tr('Files'))) return
      ev.preventDefault()
      if(!overlay) {dragLevel.current++;setDrag(true)}
    }
    function over(ev:DragEvent){if(ev.dataTransfer?.types.includes(tr('Files')))ev.preventDefault()}
    function leave(){if(--dragLevel.current<=0){dragLevel.current=0;setDrag(false)}}
    function drop(ev:DragEvent){
      if(!ev.dataTransfer?.files.length)return
      ev.preventDefault();setDrag(false);dragLevel.current=0
      if (overlay&&overlay.type!=='import')return
      const files=Array.from(ev.dataTransfer.files)
      show({type:'import',files})
    }
    window.addEventListener('dragenter',enter)
    window.addEventListener('dragover',over)
    window.addEventListener('dragleave',leave)
    window.addEventListener('drop',drop)
    return ()=>{window.removeEventListener('dragenter',enter);window.removeEventListener('dragover',over);window.removeEventListener('dragleave',leave);window.removeEventListener('drop',drop)}
  },[overlay])
  return <MotionConfig reducedMotion={motion?'user':'always'}>
    <IconMotion value={motion&&!reduce}>
    <Tooltip.Provider delay={420} closeDelay={70}>
      <div className="app" data-compact={folded} data-active-editor={!!editing||section==='all'&&inboxMode!=='list'}>
        {window.breeze&&<div className="drag-handle" data-scrolled={scrolled} aria-hidden="true"/>}
        <Sidebar/>
        <main className="workspace" tabIndex={-1} onScroll={e=>setScrolled(e.currentTarget.scrollTop>4)}>
          {!saved&&<p role="alert" className="storage-notice">{tr('Local storage is unavailable. Changes may be lost when you close the app.')}</p>}
          {section==='today'?<Today dark={effective==='dark'}/>:section==='all'?<InboxPage/>:section==='digest'?<DigestPage/>:<OtherViews key={section}/>}
        </main>
        <MobileNav/>
      </div>
      <Windows/>
      {!overlay&&<SendNotice/>}
      {drag&&<div className="file-cover">{tr('Drop to preview messages')}</div>}
      <Toaster containerAriaLabel={tr('Notifications')} position="bottom-center" theme={effective} visibleToasts={2} mobileOffset={{bottom:'calc(78px + env(safe-area-inset-bottom))'}} duration={3800}
        icons={{success:<Check size={18}/>,error:<CircleAlert size={18}/>,info:<Info size={18}/>}}/>
    </Tooltip.Provider>
    </IconMotion>
  </MotionConfig>
}
