import {useLayoutEffect,useRef,type KeyboardEvent,type ReactNode} from 'react'
import clsx from 'clsx'
import {all,beat,fade,play} from '../design/motion.ts'
import {isPhone} from '../stage.ts'

/** A panel over everything. Focus moves in, stays in, and goes back where it was. */
type Props={name:string,shut:string,onShut:()=>void,top?:boolean,z?:number,children:ReactNode}
export function Over({name,shut,onShut,top,z,children}:Props){
  const ref=useRef<HTMLDivElement>(null)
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
