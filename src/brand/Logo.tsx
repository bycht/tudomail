import {useContext,useEffect,useRef} from 'react'
import {createKubaiIcon} from 'kubai-icons-react'
import {IconMotion} from '../icons.ts'
import {markData,mascotSvg} from './mark.ts'
import {interact} from './interact.ts'
import artwork from './app-icon.svg?raw'
import './logo.css'

const MailMark=createKubaiIcon('MailMark',markData(mascotSvg(artwork)))

export function Logo({compact=false}:{compact?:boolean}){
  const enabled=useContext(IconMotion)
  const trigger=enabled?'parent':'none'
  const svg=useRef<SVGSVGElement>(null)
  useEffect(()=>{
    if(enabled&&svg.current)return interact(svg.current)
  },[enabled,compact])
  // Reset the SVG if motion is disabled in the middle of a gesture.
  return <MailMark ref={svg} key={trigger} className="brand-mark" size={compact?25:40} trigger={trigger}/>
}
