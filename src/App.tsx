import {useEffect,useLayoutEffect,useRef} from 'react'
import clsx from 'clsx'
import {tr} from './i18n.ts'
import {useData,useInbox,useStorage} from './store.ts'
import {useView,view} from './view.ts'
import {size,useStage} from './stage.ts'
import {setCalm,wakeOnHover} from './design/motion.ts'
import {configureToast} from './toast.ts'
import {holdTimes} from './prefs.ts'
import {now} from './clock.ts'
import {useDark} from './theme.ts'
import {useHotkeys} from './hotkeys.ts'
import {useFileDrop} from './fileDrop.ts'
import {sendDue} from './schedulePost.ts'
import {Side,placeLooks} from './shell/Side.tsx'
import {Dock} from './shell/Dock.tsx'
import {Rescue} from './shell/Rescue.tsx'
import {Hello} from './views/Hello.tsx'
import {Today} from './views/Today.tsx'
import {List} from './views/List.tsx'
import {Papers} from './views/Papers.tsx'
import {Reader} from './reader/Reader.tsx'
import {Aside,useAside} from './reader/Aside.tsx'
import {Bulk} from './views/Bulk.tsx'
import {Panels} from './panels/Panels.tsx'
import {Menu} from './ui/Menu.tsx'
import {Toasts} from './ui/Toasts.tsx'
import {Tip} from './ui/Tip.tsx'
import './design/index.css'

export function App(){
  const s=useView(),{motion,lang}=useData(),width=useStage(x=>x.width),dark=useDark(),box=useInbox()
  const root=useRef<HTMLDivElement>(null),phone=width==='phone',open=s.open,aside=useAside()
  const beside=!!open&&aside&&width==='wide',dock=!!open&&aside&&width!=='wide'
  const hurt=useStorage(x=>!!x.broken||x.again!==undefined)
  const floor=!open&&(s.picked.length>0||s.chosen.length>0&&s.place==='papers')
  useHotkeys(root)
  useFileDrop(root)
  useLayoutEffect(()=>{
    configureToast({undo:()=>tr('Undo'),hold:()=>holdTimes[useData.getState().hold]})
    setCalm(!motion)
  },[motion,lang])
  useEffect(()=>wakeOnHover(),[])
  useEffect(()=>{
    const fit=()=>{const next=size();if(useStage.getState().width!==next)useStage.setState({width:next})}
    addEventListener('resize',fit)
    return ()=>removeEventListener('resize',fit)
  },[])
  // The clock: every second while a code is running out, otherwise now and then.
  const racing=!open&&s.place==='today'||!!open
  const code=racing&&box.letters.some(l=>l.kind==='otp'&&l.folder==='inbox'&&!l.result&&!!l.expires&&l.expires>s.now)
  useEffect(()=>{
    const tick=()=>{if(!document.hidden||!code)view({now:now()});sendDue()}
    const timer=setInterval(tick,code?1000:10_000)
    addEventListener('focus',tick)
    return ()=>{clearInterval(timer);removeEventListener('focus',tick)}
  },[code])
  useEffect(()=>{
    const theme=dark?'dark':'light'
    document.documentElement.style.colorScheme=theme
    document.querySelector('meta[name=theme-color]')?.setAttribute('content',getComputedStyle(root.current!).backgroundColor)
    window.breeze?.theme(theme,lang)
  },[dark,lang])
  useEffect(()=>{document.title=s.welcome?'Tako Mail':'Tako Mail · '+tr(placeLooks[s.place].name)},[s.place,s.welcome,lang])
  const Main=s.welcome?Hello:open&&!phone?Reader:s.place==='today'?Today:s.place==='papers'?Papers:List
  return <div ref={root} tabIndex={-1} className={clsx('tk tk-app',(open&&!phone||width==='mid'||width==='narrow')&&'is-open',beside&&'has-aside',s.side&&'is-side',floor&&'has-floor',dock&&'has-dock')}
    data-theme={dark?'dark':'light'} data-w={width} data-win={window.breeze?'on':undefined}>{window.breeze&&<div className="tk-grab" aria-hidden="true"/>}
    <Side/><div className="tk-sheet" aria-hidden="true"/>
    {phone&&s.side&&<button className="tk-back" type="button" aria-label={tr('Close the sidebar')} onClick={()=>view({side:undefined})}/>}
    <Main/>{phone&&open&&<Reader/>}
    {beside&&<Aside/>}
    {phone&&!s.welcome&&!floor&&!open&&<Dock/>}
    {floor&&<Bulk/>}
    <Panels/><Menu/>{hurt&&<Rescue/>}<Toasts/><Tip/>
  </div>
}
