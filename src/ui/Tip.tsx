import {useEffect,useRef} from 'react'
import {beat,play} from '../design/motion.ts'
import {isPhone} from '../stage.ts'

// Names of icon buttons, with their key. One element for the whole app: the first takes
// a moment, the next ones follow at once.
export function Tip(){
  const ref=useRef<HTMLSpanElement>(null)
  useEffect(()=>{
    const tip=ref.current!,root=tip.closest<HTMLElement>('.tk-app')!
    let near:HTMLElement|null=null,warm=false,wait:ReturnType<typeof setTimeout>|undefined,cool:ReturnType<typeof setTimeout>|undefined
    const hide=()=>{
      clearTimeout(wait)
      near=null
      tip.style.visibility='hidden'
      clearTimeout(cool)
      cool=setTimeout(()=>{if(!near)warm=false},300)
    }
    const show=()=>{
      if(!near?.isConnected)return
      const [text,key]=tip.children as unknown as HTMLElement[]
      text.textContent=near.dataset.tip||''
      key.textContent=near.dataset.key||''
      key.style.display=near.dataset.key?'':'none'
      const R=root.getBoundingClientRect(),r=near.getBoundingClientRect(),side=near.closest('.tk-side')
      tip.style.visibility='visible'
      const w=tip.offsetWidth
      const x=side?r.right-R.left+8:r.left-R.left+r.width/2-w/2
      let y=side?r.top-R.top+r.height/2-15:r.bottom-R.top+6
      if(y+30>R.height-4)y=r.top-R.top-36
      tip.style.left=Math.max(8,Math.min(R.width-w-8,x))+'px'
      tip.style.top=y+'px'
      if(!warm)play(tip,[{opacity:0,transform:side?'translateX(-4px)':'translateY(-4px)'},{opacity:1,transform:'none'}],beat.fast)
      warm=true
    }
    const over=(e:PointerEvent)=>{
      const button=(e.target as Element).closest?.<HTMLElement>('[data-tip]')??null
      if(button===near)return
      clearTimeout(wait)
      if(!button?.dataset.tip||e.pointerType==='touch'||isPhone()){hide();return}
      near=button
      if(warm)show()
      else wait=setTimeout(show,400)
    }
    const focus=(e:FocusEvent)=>{
      const button=(e.target as Element).closest?.<HTMLElement>('[data-tip]')
      if(button?.matches(':focus-visible')){near=button;show()}else hide()
    }
    const events:[string,EventListener][]=[['pointerover',over as EventListener],['pointerdown',hide],['focusin',focus as EventListener],['keydown',hide],['scroll',hide]]
    for(const [type,run] of events)root.addEventListener(type,run,type==='scroll')
    root.addEventListener('pointerleave',hide)
    return ()=>{
      for(const [type,run] of events)root.removeEventListener(type,run,type==='scroll')
      root.removeEventListener('pointerleave',hide)
      clearTimeout(wait)
      clearTimeout(cool)
    }
  },[])
  return <span className="tk-tip tk-tip-at" role="tooltip" ref={ref} style={{visibility:'hidden'}}><span/><kbd/></span>
}
