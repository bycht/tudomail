import {useEffect,type RefObject} from 'react'
import {look,view} from './view.ts'

/** Files dropped anywhere are imported. The writing panel takes its own as attachments. */
export function useFileDrop(root:RefObject<HTMLElement|null>){
  useEffect(()=>{
    const el=root.current
    if(!el)return
    const carries=(e:DragEvent)=>e.dataTransfer?.types.includes('Files')
    const over=(e:DragEvent)=>{
      if(!carries(e))return
      e.preventDefault()
      const s=look()
      if(!s.pen&&!s.drop&&!s.dragging)view({dragging:true})
    }
    const leave=(e:DragEvent)=>{if(!(e.relatedTarget instanceof Node)||!el.contains(e.relatedTarget))view({dragging:undefined})}
    const drop=(e:DragEvent)=>{
      if(!carries(e))return
      e.preventDefault()
      view({dragging:undefined})
      if(!look().pen)view({drop:[...e.dataTransfer!.files]})
    }
    const list=[['dragenter',over],['dragover',over],['dragleave',leave],['drop',drop]] as const
    for(const [type,run] of list)el.addEventListener(type,run)
    return ()=>{for(const [type,run] of list)el.removeEventListener(type,run)}
  },[])
}
