import {useEffect,useState} from 'react'
import {useData} from './store.ts'

const query=typeof matchMedia==='function'?matchMedia('(prefers-color-scheme: dark)'):undefined
export function useDark(){
  const theme=useData(s=>s.theme),[system,set]=useState(!!query?.matches)
  useEffect(()=>{
    const update=()=>set(!!query?.matches)
    query?.addEventListener('change',update)
    return ()=>query?.removeEventListener('change',update)
  },[])
  return theme==='dark'||theme==='system'&&system
}
