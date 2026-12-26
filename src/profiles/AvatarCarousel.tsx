// Adapted from stablyai/orca @ 74da4904af1e04cdeaad44a70a9176225fd363ba
// Copyright (c) 2026 Lovecast Inc. MIT, see ../orca/LICENSE.txt.
// BotPictureCarousel.tsx, with the app's icons and without Tailwind.
import { useRef, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from '../icons.ts'
import { IconButton } from '../ui.tsx'
import { tr } from '../i18n.ts'
// Keep the size unitless so the transform also works without CSS typed division.
const NEIGHBOUR_SIZE = 'var(--picture-neighbour-size, 48)'
const NEIGHBOUR_OFFSET = `calc((112 + ${NEIGHBOUR_SIZE}) * 0.5px + 8px)`
const NEIGHBOUR_SCALE = `calc(${NEIGHBOUR_SIZE} / 112)`

/** Signed distance from the current face, the short way round the wrapped list. */
function faceOffset(index: number, current: number, count: number): number {
  const ahead = (((index - current) % count) + count) % count
  return ahead > count / 2 ? ahead - count : ahead
}


export function AvatarCarousel({faces,index,description,onIndexChange,render,badge}:{
  faces:readonly string[],index:number,description:string,onIndexChange:(i:number)=>void,render:(id:string)=>ReactNode,badge?:ReactNode
}){
  const count=faces.length
  const start=useRef<number>(0)
  const go=(next:number)=>onIndexChange(((next%count)+count)%count)
  return <div role="group" aria-label={tr('Picture')} tabIndex={0} className="face-carousel"
    onTouchStart={event=>{start.current=event.touches[0].clientX}}
    onTouchEnd={event=>{
      const dx=event.changedTouches[0].clientX-start.current
      if(Math.abs(dx)>30)go(index+(dx>0?-1:1))
    }}
    onKeyDown={event=>{
      if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
        event.preventDefault()
        go(index+(event.key==='ArrowLeft'?-1:1))
      }
    }}>
    <IconButton label={tr('Previous picture')} onClick={()=>go(index-1)}><ChevronLeft size={17}/></IconButton>
    <div className="face-track" aria-live="polite">
      {faces.map((face,i)=>{
        const offset=faceOffset(i,index,count)
        const distance=Math.abs(offset)
        if(distance>1)return null
        const x=`calc(${Math.sign(offset)} * ${NEIGHBOUR_OFFSET})`
        const style={transform:`translate(calc(-50% + ${x}), -50%) scale(${NEIGHBOUR_SCALE})`}
        return distance===0?<div key={face} role="img" aria-label={description} className="face-current">{render(face)}</div>:
          <button type="button" key={face} style={style} className="face-other" tabIndex={-1} aria-hidden onClick={()=>go(i)}>{render(face)}</button>
      })}
      {badge}
    </div>
    <IconButton label={tr('Next picture')} onClick={()=>go(index+1)}><ChevronRight size={17}/></IconButton>
  </div>
}
