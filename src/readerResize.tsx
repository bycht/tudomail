import {useLayoutEffect,useRef} from 'react'
import {tr} from './i18n.ts'
import {pref,useData} from './store.ts'

// Only the floating reader has a movable left edge. Let CSS own the bounds
// and the responsive default. Persist once when the pointer is released.
export function ReaderResize(){
  const grip=useRef<HTMLDivElement>(null)
  const drag=useRef<{id:number,x:number,width:number}|undefined>(undefined)
  const saved=useData(s=>s.readerWidth)
  function setWidth(value?:number){
    const pane=grip.current!.parentElement!
    if(value===undefined)pane.style.removeProperty('--reader-width')
    else pane.style.setProperty('--reader-width',value+'px')
    return pane.offsetWidth
  }
  useLayoutEffect(()=>{
    const handle=grip.current!
    const pane=handle.parentElement!
    setWidth(saved)
    const update=()=>{
      handle.setAttribute('aria-valuenow',String(pane.offsetWidth))
      handle.setAttribute('aria-valuemax',String(Math.round(window.innerWidth*.94)))
    }
    update()
    const observer=new ResizeObserver(update)
    observer.observe(pane)
    window.addEventListener('resize',update)
    return ()=>{observer.disconnect();window.removeEventListener('resize',update)}
  },[saved])
  function reset(){
    setWidth()
    pref({readerWidth:undefined})
  }
  return <div ref={grip} className="reader-resize" role="separator" tabIndex={0}
    aria-label={tr('Reading pane width')} aria-orientation="vertical" aria-valuemin={540}
    title={tr('Drag to resize, double-click to reset')}
    onDoubleClick={reset}
    onPointerDown={e=>{
      if(e.button!==0||!e.isPrimary)return
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.current={id:e.pointerId,x:e.clientX,width:e.currentTarget.parentElement!.offsetWidth}
    }}
    onPointerMove={e=>{
      const start=drag.current
      if(start?.id===e.pointerId)setWidth(start.width+start.x-e.clientX)
    }}
    onPointerUp={e=>{
      const start=drag.current
      if(start?.id!==e.pointerId)return
      drag.current=undefined
      if(start.x===e.clientX)setWidth(saved)
      else pref({readerWidth:setWidth(start.width+start.x-e.clientX)})
    }}
    onLostPointerCapture={()=>{if(drag.current){drag.current=undefined;setWidth(saved)}}}
    onKeyDown={e=>{
      if(e.key==='Enter'){e.preventDefault();reset();return}
      const width=e.currentTarget.parentElement!.offsetWidth
      const step:Record<string,number>={ArrowLeft:width+32,ArrowRight:width-32,Home:540,End:window.innerWidth}
      if(!Object.hasOwn(step,e.key))return
      e.preventDefault()
      e.stopPropagation()
      pref({readerWidth:setWidth(step[e.key])})
    }}
  />
}
