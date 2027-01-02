import {useLayoutEffect,useRef,type KeyboardEvent,type ReactNode} from 'react'
import clsx from 'clsx'
import {all,beat,fade,grow,moving,play,relax} from '../design/motion.ts'
import {isPhone} from '../stage.ts'

/** A panel over everything. Focus moves in, stays in, and goes back where it was. */
type Props={name:string,shut:string,onShut:()=>void,top?:boolean,z?:number,step?:string,children:ReactNode}
const partsOf=(box:HTMLElement)=>[...box.children].flatMap(el=>el.tagName==='FORM'?[...el.children]:[el])
export function Over({name,shut,onShut,top,z,step,children}:Props){
  const ref=useRef<HTMLDivElement>(null),before=useRef<{tall:number,step:string,parts:Set<Element>}>(undefined)
  useLayoutEffect(()=>{
    const root=ref.current!,last=document.activeElement,box=root.querySelector<HTMLElement>('[data-box]')
    fade(root.querySelector('.tk-scrim'))
    if(isPhone())play(box,[{transform:'translateY(100%)'},{transform:'none'}],beat.page)
    else play(box,[{transform:'scale(.96) translateY(8px)',opacity:0},{transform:'none',opacity:1}],beat.pop)
    const first=root.querySelector<HTMLElement>('[data-first]')??root.querySelector<HTMLElement>('input:not([type=hidden]), textarea')??box
    if(first===box)box?.setAttribute('tabindex','-1')
    if(!root.contains(document.activeElement))first?.focus({preventScroll:true})
    return ()=>{if(last instanceof HTMLElement&&last.isConnected)last.focus({preventScroll:true})}
  },[])
  // From one step to the next the panel changes its height without a jump, and what is new fades in.
  useLayoutEffect(()=>{
    const box=ref.current!.querySelector<HTMLElement>('[data-box]'),was=before.current
    if(!box||step===undefined)return
    const onWay=moving(box),from=onWay?box.offsetHeight:was?.tall,parts=new Set(partsOf(box))
    if(was?.step===step){before.current={tall:onWay?was.tall:box.offsetHeight,step,parts};return}
    relax(box)
    before.current={tall:box.offsetHeight,step,parts}
    if(!was||from===undefined)return
    grow(box,from)
    for(const part of parts)if(!was.parts.has(part))fade(part,0,0)
  })
  const keys=(e:KeyboardEvent)=>{
    if(e.key!=='Tab')return
    const stops=all('button:not(:disabled):not([tabindex="-1"]), input:not(:disabled), textarea:not(:disabled), a[href]',ref.current!).filter(el=>el.offsetParent!==null)
    const first=stops[0],last=stops.at(-1)
    if(e.shiftKey&&(document.activeElement===first||!ref.current!.contains(document.activeElement))){e.preventDefault();last?.focus()}
    else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first?.focus()}
  }
  return <div className={clsx('tk-over',top&&'is-top')} data-over={name} ref={ref} style={z?{zIndex:z}:undefined} onKeyDown={keys}>
    <button className="tk-scrim" type="button" tabIndex={-1} aria-label={shut} onClick={onShut}/>{children}</div>
}
