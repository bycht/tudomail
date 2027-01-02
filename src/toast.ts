import {create} from 'zustand'
import type {IconName} from './design/icons.tsx'

// One line at the bottom that says what just happened. With an undo it waits for
// the ring to run out, without one it leaves by itself.
export type ToastAction={label:string,onClick:()=>void}
export type ToastOptions={id?:string,icon?:IconName,action?:ToastAction,undo?:()=>void,ms?:number,busy?:boolean}
export type Toast={n:number,id?:string,text:string,icon:IconName,action?:ToastAction,ring?:number,busy?:boolean,leaving?:boolean}
export const useToast=create<{toast?:Toast}>(()=>({}))
let count=0
let timer:ReturnType<typeof setTimeout>|undefined
let label=()=>'Undo'
/** The word for undo and the length of the undo window come from the settings. */
let hold=()=>5000
export function configureToast(options:{undo:()=>string,hold:()=>number}){label=options.undo;hold=options.hold}

function leave(n:number){
  const {toast}=useToast.getState()
  if(toast?.n!==n)return
  useToast.setState({toast:{...toast,leaving:true}})
  timer=setTimeout(()=>{if(useToast.getState().toast?.n===n)useToast.setState({toast:undefined})},140)
}
function show(text:string,icon:IconName,options:ToastOptions={}){
  clearTimeout(timer)
  const n=++count,undo=options.undo
  const ring=undo?options.ms??hold():undefined
  const action=undo?{label:label(),onClick:undo}:options.action
  useToast.setState({toast:{n,id:options.id,text,icon:options.icon??icon,action,ring,busy:options.busy}})
  if(!options.busy)timer=setTimeout(()=>leave(n),ring??options.ms??(action?5000:3200))
  return n
}
export function toast(text:string,options?:ToastOptions){return show(text,'InformationCircle',options)}
toast.success=(text:string,options?:ToastOptions)=>show(text,'CheckCircle',options)
toast.error=(text:string,options?:ToastOptions)=>show(text,'ExclamationTriangle',options)
toast.dismiss=(id?:string)=>{
  const {toast:current}=useToast.getState()
  if(id&&current?.id!==id)return
  clearTimeout(timer)
  useToast.setState({toast:undefined})
}
/** Reading it keeps it there. */
export function holdToast(){clearTimeout(timer)}
export function releaseToast(){
  const {toast:current}=useToast.getState()
  clearTimeout(timer)
  if(current&&!current.busy)timer=setTimeout(()=>leave(current.n),1800)
}
export function runToast(){
  const action=useToast.getState().toast?.action
  toast.dismiss()
  action?.onClick()
}
