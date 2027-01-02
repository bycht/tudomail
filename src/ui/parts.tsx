import {useLayoutEffect,useRef,type ComponentProps,type CSSProperties,type ReactNode,type Ref} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import {Icon,Solid,type IconName} from '../design/icons.tsx'
import {beat,glide,play,roll} from '../design/motion.ts'
import {kindIcon,kindName} from '../cards/kinds.ts'
import {hueOf,type CardKind} from '../cards/spec.ts'

// The small pieces every screen is built from. Looks live in design/*.css.
type ButtonProps=Omit<ComponentProps<'button'>,'type'>
export type Tone='pri'|'quiet'|'bad'|'on'
export function Btn({icon,tone,size,children,className,after,iconSize,...props}:ButtonProps&{icon?:IconName,tone?:Tone|Tone[],size?:'s'|'l',after?:ReactNode,iconSize?:14}){
  const tones=Array.isArray(tone)?tone:tone?[tone]:[]
  return <button type="button" className={clsx('tk-btn',tones.map(t=>'is-'+t),size&&'is-'+size,className)} {...props}>
    {icon&&<Icon name={icon} size={iconSize}/>}{children!==undefined&&children!==null&&<span>{children}</span>}{after}
  </button>
}
/** tip shows on hover, hot is the key that does the same. */
export function Ib({icon,label,tip=label,hot,size,lit,solid,className,...props}:ButtonProps&{icon:IconName,label:string,tip?:string|false,hot?:string,size?:12|14|18|20|22,lit?:boolean,solid?:boolean}){
  return <button type="button" className={clsx('tk-ib',className)} aria-label={label} data-tip={tip||undefined} data-key={hot} {...props}>
    <Icon name={icon} size={size} lit={lit} solid={solid}/>
  </button>
}
/** A number that rolls one step when it changes. Nothing at zero. */
export function Count({n,className='tk-pill',as:Tag='em'}:{n:number|string|undefined,className?:string,as?:'em'|'small'|'span'}){
  const ref=useRef<HTMLElement>(null)
  useLayoutEffect(()=>{if(ref.current?.parentElement)roll(ref.current.parentElement)},[n])
  return n?<Tag ref={ref as Ref<never>} className={className||undefined} data-roll=""><span>{n}</span></Tag>:null
}
export const capped=(n:number,top=999)=>n>top?top+'+':n
/** How many emails behind a line are unread. The number rolls, and shrinks away with the last one. */
export function News({n}:{n:number}){
  const ref=useRef<HTMLElement>(null),last=useRef(n),was=useRef(n)
  if(n)last.current=n
  useLayoutEffect(()=>{
    const el=ref.current
    if(el?.parentElement&&n)roll(el.parentElement)
    if(el&&n&&!was.current)play(el,[{transform:'scale(.3)',opacity:0},{transform:'none',opacity:1}],beat.pop)
    was.current=n
  },[n])
  const text=capped(last.current,99)
  return text?<em ref={ref} className={clsx('tk-new',!n&&'is-off')} data-roll="" role="img" aria-label={tr('{0} unread',text)} aria-hidden={!n||undefined}><span>{text}</span></em>:null
}
/** Keeps the selected background sliding inside one group. */
export function useGlide<T extends HTMLElement>(...watch:unknown[]){
  const ref=useRef<T>(null)
  useLayoutEffect(()=>{if(ref.current?.parentElement)glide(ref.current.parentElement)},watch)
  return ref
}
export type Option<K extends string|number>={key:K,label:ReactNode,count?:number|string,name?:string}
export function Seg<K extends string|number>({options,value,onPick,label,full,small,style,at}:{options:Option<K>[],value:K|undefined,onPick:(key:K)=>void,label:string,full?:boolean,small?:boolean,style?:CSSProperties,at?:Partial<Record<K,string>>}){
  const ref=useGlide<HTMLDivElement>(value,options.length,options.map(o=>o.count).join())
  return <div className={clsx('tk-seg',full&&'is-full',small&&'is-s')} role="group" aria-label={label} data-glide="" ref={ref} style={style}>
    {options.map(o=><button key={o.key} type="button" aria-pressed={o.key===value} data-at={at?.[o.key]} onClick={()=>onPick(o.key)}>{o.label}<Count n={o.count}/></button>)}
  </div>
}
export function Switch({on,label,onFlip}:{on:boolean,label:string,onFlip:()=>void}){
  return <button className="tk-switch" type="button" role="switch" aria-checked={on} aria-label={label} onClick={onFlip}><i/></button>
}
export function Badge({kind,cast,free}:{kind:CardKind,cast?:CardKind,free?:boolean}){
  const shown=cast||kind,name=kindName(shown)
  return <i className={clsx('tk-badge',free&&'is-free','is-'+hueOf(shown))} role="img" aria-label={name} title={name}><Solid name={kindIcon(shown)}/></i>
}
export const Spin=()=><span className="tk-spin"/>
export const Mark=({ok,off,children}:{ok?:boolean,off?:boolean,children?:ReactNode})=>
  <span className={clsx('tk-num',ok&&'is-ok',off&&'is-off')}>{ok?<Icon name="Check" size={12}/>:children}</span>
export function Field({icon,children,className,style}:{icon?:IconName,children:ReactNode,className?:string,style?:CSSProperties}){
  return <label className={clsx('tk-field',className)} style={style}>{icon&&<Icon name={icon}/>}{children}</label>
}
/** Opens a menu. Looks like a field because it holds a value. */
export function Pick({children,width,...props}:ButtonProps&{width?:number}){
  return <button type="button" className="tk-field is-pick" style={width?{width}:undefined} {...props}><span>{children}</span><Icon name="ChevronDown"/></button>
}
export function Kbd({keys}:{keys:string}){return <>{keys.split(' ').map((k,i)=><kbd key={i} className="tk-kbd">{k}</kbd>)}</>}
export function Bone({w,h,style}:{w?:string|number,h?:number,style?:CSSProperties}){return <i className="tk-bone" style={{width:w,height:h,...style}}/>}
