import {useLayoutEffect,useRef,type PointerEvent as Press,type ReactNode} from 'react'
import clsx from 'clsx'
import {beat,play} from '../design/motion.ts'

// Twelve hours of one day with a block that can be moved. The block follows the pointer without
// steps. Only the time it stands for goes by half hours, and it settles there when it is let go.
type Props={hour:number,first:number,long:number,off:boolean,label:string,letter:string,onMove:(hour:number)=>void,children:ReactNode}
export function DayBar({hour,first,long,off,label,letter,onMove,children}:Props){
  const bar=useRef<HTMLDivElement>(null),block=useRef<HTMLButtonElement>(null),held=useRef(false),tell=useRef(onMove)
  const place=(h:number)=>Math.max(0,Math.min(100,(h-first)/12*100))+'%'
  // A drag lasts longer than one render, so it always speaks to the newest one.
  useLayoutEffect(()=>{tell.current=onMove})
  useLayoutEffect(()=>{if(!held.current&&block.current)block.current.style.left=place(hour)},[hour,first])
  const grab=(e:Press<HTMLButtonElement>)=>{
    const el=block.current,track=bar.current
    if(!el||!track||e.button)return
    const x=e.clientX,from=hour,{width}=track.getBoundingClientRect()
    const within=(h:number)=>Math.max(first,Math.min(first+12-long,h))
    let at=from
    const move=(q:PointerEvent)=>{
      if(!held.current&&Math.abs(q.clientX-x)<3)return
      held.current=true
      el.classList.add('is-held')
      at=within(from+(q.clientX-x)/width*12)
      el.style.left=place(at)
      tell.current(at)
    }
    const end=()=>{
      for(const type of ['pointerup','pointercancel'] as const)removeEventListener(type,end)
      removeEventListener('pointermove',move)
      if(!held.current)return
      held.current=false
      const left=el.style.left,to=place(within(Math.round(at*2)/2))
      el.style.left=to
      play(el,[{left},{left:to}],beat.pop)
      // The stylesheet moves the block as well. It takes over again once this is under way.
      requestAnimationFrame(()=>el.classList.remove('is-held'))
    }
    addEventListener('pointermove',move)
    for(const type of ['pointerup','pointercancel'] as const)addEventListener(type,end)
  }
  return <div className="tk-day" style={{marginTop:10}} ref={bar}><i style={{left:'25%'}}/><i style={{left:'50%'}}/><i style={{left:'75%'}}/>
    {children}
    <button className={clsx('tk-blk',off&&'is-off')} type="button" ref={block} style={{width:Math.max(8.3,long/12*100)+'%'}} aria-label={label} onPointerDown={grab}
      onKeyDown={e=>{const d=e.key==='ArrowLeft'?-.5:e.key==='ArrowRight'?.5:0;if(d){e.preventDefault();e.stopPropagation();onMove(hour+d)}}}>
      <span className="tk-av" aria-hidden="true">{letter}</span></button></div>
}
