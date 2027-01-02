import {useEffect,useLayoutEffect,useRef,useState,type KeyboardEvent} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import {Icon} from '../design/icons.tsx'
import {beat,calm,play} from '../design/motion.ts'
import {shutMenu} from '../menus.ts'
import {stage,useStage} from '../stage.ts'
import {useView,view,type Anchor} from '../view.ts'

// A panel that grows out of the button it belongs to, and turns around at the edges.
export type Placed={left:number,top:number,transformOrigin:string}
export function placeNear(at:Anchor,w:number,h:number):Placed{
  const root=stage()?.getBoundingClientRect()??{left:0,top:0,width:innerWidth,height:innerHeight}
  const x=at.x-root.left,y=at.y-root.top
  const up=y+at.h+6+h>root.height-8&&y-h-6>8,right=x+w>root.width-12
  return {left:Math.max(8,right?x+at.w-w:x),top:up?y-h-6:Math.max(8,Math.min(y+at.h+6,root.height-h-8)),
    transformOrigin:(right?w-at.w/2:at.w/2)+'px '+(up?h:0)+'px'}
}
export const unfold=(el:Element|null)=>{play(el,[{opacity:0,transform:'scale(.92)'},{opacity:1,transform:'none'}],calm()?beat.fast:beat.pop)}
/** width is the least it takes. Longer words, in any language, make it wider. */
function usePlace(at:Anchor|undefined,width:number,watch:unknown){
  const ref=useRef<HTMLDivElement>(null),[style,set]=useState<Placed>()
  useLayoutEffect(()=>{
    if(!at||!ref.current)return
    set(placeNear(at,ref.current.offsetWidth,ref.current.offsetHeight))
  },[at,width,watch])
  const shown=!!style
  useLayoutEffect(()=>{if(shown)unfold(ref.current)},[shown])
  return {ref,style:{width:'max-content',minWidth:width,maxWidth:Math.max(width,340),...(style??{left:0,top:0,visibility:'hidden' as const})}}
}
export function Menu(){
  const menu=useView(s=>s.menu),phone=useStage(s=>s.width==='phone')
  return menu?<Open key={menu.name+menu.at.x+menu.at.y} menu={menu} phone={phone}/>:null
}
function Open({menu}:{menu:NonNullable<ReturnType<typeof useView.getState>['menu']>,phone:boolean}){
  const {ref,style}=usePlace(menu.at,menu.width,menu.items.length)
  useEffect(()=>{
    const last=document.activeElement
    const timer=setTimeout(()=>ref.current?.querySelector<HTMLElement>('.tk-mi')?.focus({preventScroll:true}),30)
    return ()=>{clearTimeout(timer);if(last instanceof HTMLElement&&last.isConnected&&document.activeElement===document.body)last.focus({preventScroll:true})}
  },[])
  const keys=(e:KeyboardEvent)=>{
    if(e.key==='Escape'){e.stopPropagation();shutMenu();return}
    if(e.key!=='ArrowDown'&&e.key!=='ArrowUp')return
    e.preventDefault()
    e.stopPropagation()
    const list=[...ref.current!.querySelectorAll<HTMLElement>('.tk-mi')],i=list.indexOf(document.activeElement as HTMLElement)
    list[(i+(e.key==='ArrowDown'?1:-1)+list.length)%list.length]?.focus()
  }
  return <><button className="tk-catch" type="button" tabIndex={-1} aria-label={tr('Close the menu')} onClick={shutMenu} onContextMenu={e=>{e.preventDefault();shutMenu()}}/>
    <div className="tk-pop tk-menu tk-float-menu" role="menu" aria-label={menu.name} ref={ref} style={style} onKeyDown={keys}>{menu.items.map((m,i)=>
      'rule' in m?<hr key={i} className="tk-hr"/>:'head' in m?<h3 key={i}>{m.head}</h3>:
      <button key={i} className={clsx('tk-mi',m.bad&&'is-bad')} type="button" role="menuitem" aria-checked={m.on||undefined} onClick={()=>{if(!m.stay)view({menu:undefined});m.go()}}>
        {m.icon&&<Icon name={m.icon} lit/>}<span>{m.label}</span>{m.sub&&<small>{m.sub}</small>}{m.kbd&&<kbd className="tk-kbd">{m.kbd}</kbd>}{m.on&&<Icon name="Check" size={14}/>}</button>)}</div></>
}
