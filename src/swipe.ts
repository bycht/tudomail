import { useRef, type PointerEvent, type MouseEvent } from 'react'

interface Drag {
  pointer:number
  startX:number
  startY:number
  startTime:number
  target:HTMLElement
  size:number
  moved:boolean
}

// Capture only once horizontal intent is clear. Buttons, text fields, normal
// scrolling and taps on the card's transparent original-mail link keep working.
export function useSwipe(axis:'x'|'y',enabled:boolean,commit:(direction:1|-1)=>void){
  const state=useRef<Drag|null>(null)
  const swallow=useRef(false)
  const horizontal=axis==='x'
  function begin(e:PointerEvent<HTMLElement>){
    swallow.current=false
    if(!enabled||!e.isPrimary||e.button!==0)return
    if(!horizontal&&!matchMedia('(max-width:640px)').matches)return
    if((e.target as Element).closest('button:not(.card-hit),a,input,textarea,select,[role=menuitem]'))return
    const el=horizontal?e.currentTarget:e.currentTarget.closest<HTMLElement>('.sheet')
    if(!el)return
    state.current={pointer:e.pointerId,startX:e.clientX,startY:e.clientY,startTime:e.timeStamp,
      target:el,size:horizontal?el.clientWidth:el.clientHeight,moved:false}
  }
  function track(e:PointerEvent<HTMLElement>){
    const drag=state.current
    if(!drag||drag.pointer!==e.pointerId)return
    const x=e.clientX-drag.startX, y=e.clientY-drag.startY
    const offset=horizontal?x:y
    if(!drag.moved){
      if(Math.max(Math.abs(x),Math.abs(y))<7)return
      if(Math.abs(offset)<=Math.abs(horizontal?y:x)*1.15){state.current=null;return}
      e.currentTarget.setPointerCapture(e.pointerId)
      drag.moved=true
      drag.target.dataset.dragging='true'
    }
    const distance=horizontal?Math.sign(x)*Math.min(115,Math.abs(x)*.68):y<0?-Math.sqrt(-y):y
    drag.target.style.transform=horizontal?`translate3d(${distance}px,0,0)`:`translate3d(0,${distance}px,0)`
  }
  function end(e:PointerEvent<HTMLElement>,cancelled=false){
    const drag=state.current
    if(!drag||drag.pointer!==e.pointerId)return
    state.current=null
    if(!drag.moved)return
    swallow.current=true
    delete drag.target.dataset.dragging
    drag.target.style.removeProperty('transform')
    if(cancelled||!enabled)return
    const d=horizontal?e.clientX-drag.startX:e.clientY-drag.startY
    const absolute=horizontal?Math.abs(d):d
    const fast=absolute>30&&absolute/Math.max(1,e.timeStamp-drag.startTime)>.55
    if(fast || absolute>Math.min(horizontal?80:96,drag.size*.21))commit(d>0?1:-1)
  }
  return {
    onPointerDown:begin,onPointerMove:track,onPointerUp:(e:PointerEvent<HTMLElement>)=>end(e),
    onPointerCancel:(e:PointerEvent<HTMLElement>)=>end(e,true),
    onLostPointerCapture:(e:PointerEvent<HTMLElement>)=>{
      if(e.target===e.currentTarget)end(e,true)
    },
    onClickCapture:(e:MouseEvent<HTMLElement>)=>{
      if(swallow.current&&e.detail>0){swallow.current=false;e.stopPropagation();e.preventDefault()}
    }
  }
}
