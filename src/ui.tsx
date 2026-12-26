import { tr } from './i18n.ts'
import { useState, type ComponentProps, type ReactNode, type ReactElement } from 'react'
import { Tooltip } from '@base-ui/react/tooltip'
import { Menu } from '@base-ui/react/menu'
import { Dialog } from '@base-ui/react/dialog'
import clsx from 'clsx'
import { toast } from 'sonner'
import { Check, Copy, X, More, Spinner, Minus } from './icons.ts'
import { useSwipe } from './swipe.ts'
import { useView, dismiss } from './store.ts'
import { useMail } from './sync.ts'
import type { Letter } from './model.ts'
import jia from './assets/jia.webp'
import ning from './assets/ning.webp'
import paths from './assets/senders.json'
import figma from './assets/figma.svg'
import claude from './assets/claude.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import {senderIdentity} from './senders.ts'
import {DirectoryLogo,SenderMark} from './SenderMark.tsx'

export function Tip({text,children,side='top'}:{text:ReactNode,children:ReactElement,side?:'left'|'right'|'top'|'bottom'}) {
  if (!text) return children
  return <Tooltip.Root>
    <Tooltip.Trigger render={children}/>
    <Tooltip.Portal>
      <Tooltip.Positioner sideOffset={7} side={side} className="tip-layer">
        <Tooltip.Popup className="tip">{text}</Tooltip.Popup>
      </Tooltip.Positioner>
    </Tooltip.Portal>
  </Tooltip.Root>
}
type BtnProps = ComponentProps<'button'> & {tone?:'main'|'soft'|'quiet'|'line'|'red'|'danger',busy?:boolean}
export function Button({tone='line',className,busy,children,disabled,type='button',...props}:BtnProps){
  return <button {...props} data-kubai-trigger="" type={type} disabled={busy || disabled} className={clsx('btn',tone,className)}>
    {busy?<Spinner size={17} className="spinner" trigger="none"/>:null}{children}
  </button>
}
export function IconButton({label,className,tooltip=true,...props}:ComponentProps<'button'> & {label:string,tooltip?:boolean}) {
  return <Tip text={tooltip?label:''}>
    <button type="button" data-kubai-trigger="" {...props} aria-label={label} className={clsx('icon-btn',className)}/>
  </Tip>
}
export type Choice = {name:string,icon?:ReactNode,run:()=>void,danger?:boolean,checked?:boolean,divider?:boolean,hint?:string}
export function Options({items,trigger,label=tr('More actions'),align='end',className}:{items:Choice[],trigger?:ReactElement,label?:string,align?:'start'|'end'|'center',className?:string}){
  return <Menu.Root modal={false}>
    <Menu.Trigger render={trigger || <button type="button" data-kubai-trigger="" className="icon-btn"><More size={19} trigger="parent"/></button>} aria-label={label}/>
    <Menu.Portal>
      <Menu.Positioner className="menu-layer" sideOffset={6} align={align} collisionPadding={12}>
        <Menu.Popup aria-label={label} className={clsx('popup',className)}>
          {items.map(item=><Menu.Item data-kubai-trigger="" key={item.name} className={clsx('opt',item.divider&&'divider',item.danger&&'danger-text',item.checked&&'picked')} onClick={item.run}>
            {item.icon}<span>{item.name}</span>{item.hint && <span className="opt-hint">{item.hint}</span>}{item.checked && <Check className="opt-check" size={15}/>}
          </Menu.Item>)}
        </Menu.Popup>
      </Menu.Positioner>
    </Menu.Portal>
  </Menu.Root>
}

// Other parts of the document are inert while a dialog is open. Keep
// Undo in the active focus scope, even after opening the next message.
export function SendNotice(){
  const undo=useMail(s=>s.undoSend)
  return undo?<div className="send-notice" role="status">
    {tr('Sending soon')}<button type="button" onClick={undo}>{tr('Undo')}</button>
  </div>:null
}

export function Sheet({title,subtitle,children,kind='modal',className,onClose,actions,lock=false,autofocus=false,headingIcon}:{
  title:string,subtitle?:string,children:ReactNode,kind?:'modal'|'drawer'|'nav-sheet'|'spotlight'|'focus-sheet',className?:string,
  onClose?:()=>void,actions?:ReactNode,lock?:boolean,autofocus?:boolean,headingIcon?:ReactNode
}) {
  const visible=useView(s=>!!s.overlay)
  const close=onClose||dismiss
  const swipe=useSwipe('y',!lock&&(kind==='modal'||kind==='focus-sheet'),direction=>{if(direction>0)close()})
  return <Dialog.Root open={visible} onOpenChange={next=>{if(!next && !lock)close()}} disablePointerDismissal={lock}>
    <Dialog.Portal>
      <Dialog.Backdrop className={'backdrop '+kind+'-back'}/>
      <Dialog.Popup
        className={clsx('sheet',kind,className)}
        initialFocus={type=>type==='touch'?null:kind==='drawer'?
          document.querySelector('.reader [data-match]')||document.querySelector('.reader .mail-title'):
          autofocus?document.querySelector('[data-focus]'):null}
        >
        <header className="sheet-head" {...swipe}>
          {headingIcon}
          <div className="sheet-titles">
            <Dialog.Title className="sheet-title">{title}</Dialog.Title>
            {subtitle && <Dialog.Description className="sheet-sub">{subtitle}</Dialog.Description>}
          </div>
          {actions}
          <Dialog.Close data-kubai-trigger="" aria-label={tr('Close')} className="icon-btn sheet-x" disabled={lock}><X size={19} strokeWidth={1.8} trigger="parent"/></Dialog.Close>
        </header>
        {children}
        {visible&&<SendNotice/>}
      </Dialog.Popup>
    </Dialog.Portal>
  </Dialog.Root>
}
const paints: Record<keyof typeof paths, [string,string]> = {
  github:['#20212a','#fff'],notion:['#fff','#151515'],linear:['#6666ed','#fff'],dribbble:['#fd82b2','#a11255'],producthunt:['#ff643c','#fff'],medium:['#111','#fff'],substack:['#ff702b','#fff'],apple:['#f3f4f7','#191a1e'],raycast:['#1a1c20','#ff635f'],stripe:['#615cff','#fff'],vercel:['#16181a','#fff']
}
const swatches = [['#deeeff','#3371b5'],['#e5e3fc','#6a5bc8'],['#fbdfdf','#ac4a58'],['#d4f1ef','#24736a'],['#fbefd1','#965c16']]
export function Monogram({seed,size,children}:{seed:string,size:number,children:ReactNode}){
  const hash=Array.from(seed).reduce((n,c)=>(31*n+c.codePointAt(0)!)>>>0,0)
  const [background,color]=swatches[hash%swatches.length]
  return <span className="avatar mono" style={{width:size,height:size,fontSize:size*.4,background,color}} aria-hidden>{children}</span>
}

export function Avatar({l,size=40,localOnly=false}:{l:Pick<Letter,'from'|'stamp'>&{address?:string},size?:number,localOnly?:boolean}) {
  const sender=senderIdentity(l.address,l.from)
  const brand=l.stamp||sender.stamp
  const style={width:size,height:size,fontSize:size*0.4}
  const alt=''
  if(!brand){
    if(sender.icon!==undefined)return <DirectoryLogo index={sender.icon} size={size}/>
    if(sender.symbol)return <SenderMark key={sender.symbol} symbol={sender.symbol} domain={localOnly?undefined:sender.lookup} size={size}/>
    const seed=l.address?.trim().toLowerCase()||l.from
    return <Monogram seed={seed} size={size}>{[...l.from][0]?.toUpperCase()||'B'}</Monogram>
  }
  if(brand==='jia'||brand==='ning') return <img className="avatar face" src={{jia,ning}[brand]} style={style} alt={alt}/>
  if(brand==='figma' || brand==='claude'||brand==='openai') return <span className={'avatar '+brand} style={style}>
    <img src={{figma,claude,openai}[brand]} alt={alt}/>
  </span>
  const [background,color]=paints[brand]
  return <span aria-hidden className={'avatar '+brand} style={{...style,background,color}}>
    <svg viewBox="0 0 24 24" fill="currentColor"><path d={paths[brand]}/></svg>
  </span>
}

export async function copy(text:string) {
  try {
    if (navigator.clipboard?.writeText) {await navigator.clipboard.writeText(text);return true}
  } catch { /* fall back on file URLs */ }
  const input = document.createElement('textarea')
  input.value=text
  input.style.cssText='position:fixed;left:-9999px;top:0;opacity:0'
  const parent=document.querySelector('[role=dialog]') || document.body
  const last = document.activeElement
  parent.appendChild(input)
  input.select()
  let ok=false
  try {ok=document.execCommand('copy')}catch { /* manual copy is still available */ }
  input.remove()
  if (last instanceof HTMLElement) last.focus({preventScroll:true})
  return ok
}
export function CopyButton({value,label=tr('Copy'),onSuccess,allowCopy,quiet=false,className}:{value:string,label?:string,onSuccess?:()=>void,allowCopy?:()=>boolean,quiet?:boolean,className?:string}) {
  const [done,setDone]=useState(false)
  return <Button tone={quiet?'line':'soft'} className={clsx('copy-btn',className,done&&'copied')} onClick={async()=>{
    if(done||allowCopy?.()===false)return
    if(!await copy(value)) {toast.error(tr('Couldn’t copy. Select the text and copy it manually.'));return}
    setDone(true)
    window.setTimeout(()=>setDone(false),1650)
    onSuccess?.()
  }}>
    {done?<Check size={16} strokeWidth={2.25}/>:<Copy size={16} strokeWidth={1.85} trigger="parent"/>}
    <span aria-live="polite">{done?tr('Copied'):label}</span>
  </Button>
}
export function Empty({icon,title,text,children}:{icon:ReactNode,title:string,text?:string,children?:ReactNode}) {
  return <div className="empty">
    <div className="empty-art">{icon}</div><h2>{title}</h2>{text&&<p>{text}</p>}{children}
  </div>
}
export function Field({label,children}:{label:string,children:ReactNode}){
  return <label className="field"><span>{label}</span>{children}</label>
}

export function SelectBox({active,mixed=false}:{active:boolean,mixed?:boolean}){
  return <span aria-hidden className={clsx('select-box',(active||mixed)&&'is-checked')}>{mixed?<Minus size={14} trigger="none"/>:active?<Check size={14} strokeWidth={2.6} trigger="none"/>:null}</span>
}
