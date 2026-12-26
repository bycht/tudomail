import {useEffect,useRef,useState} from 'react'
import Pattern from 'boring-avatars'
import {useData} from './store.ts'
import {sheetSide} from './senders.ts'
import './assets/sender-logos.css'

const colors=['#305fa8','#70c7be','#ffe0ac','#e69575','#364c79','#e1eaff']
export function DirectoryLogo({index,size}:{index:number,size:number}){
  const sheet=Math.floor(index/(sheetSide**2))
  const offset=(n:number)=>(n%sheetSide)*100/(sheetSide-1)+'%'
  return <span aria-hidden className="avatar service-logo" style={{width:size,height:size}}>
    <i className={'sender-sheet-'+sheet} style={{backgroundSize:sheetSide*100+'%',
      backgroundPosition:offset(index)+' '+offset(Math.floor(index/sheetSide))}}/>
  </span>
}

// Stable local artwork immediately, real site icon when available. A shared
// relay, an import preview and the offline edition never need a network call.
export function SenderMark({symbol,domain,size}:{symbol:string,domain?:string,size:number}){
  const enabled=useData(s=>s.box==='local'&&s.onlineLogos)
  const target=useRef<HTMLSpanElement>(null)
  const [image,show]=useState<string>()
  useEffect(()=>{
    const lookup=window.breeze?.senderLogo
    if(!enabled||!domain||!lookup||!target.current)return
    let active=true
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting))return
      observer.disconnect()
      void lookup(domain).then(url=>{if(active&&url?.startsWith('data:image/png;base64,'))show(url)}).catch(()=>{})
    })
    observer.observe(target.current)
    return ()=>{active=false;observer.disconnect()}
  },[enabled,domain])
  return <span ref={target} aria-hidden className={'avatar '+(enabled&&image?'service-logo':'generated-mark')} style={{width:size,height:size}}>
    {enabled&&image?<img src={image} alt="" onError={()=>show(undefined)}/>:
      <Pattern name={symbol} size={size} colors={colors} variant="bauhaus" square/>}
  </span>
}
