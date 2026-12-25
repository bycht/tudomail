import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import {newQuickJSWASMModuleFromVariant,newVariant,shouldInterruptAfterDeadline} from 'quickjs-emscripten-core'
import type {QuickJSWASMModule} from 'quickjs-emscripten-core'
import {markupLimit,validName,validState,viewSource} from './program.ts'
import type {ViewFrame,ViewRequest} from './program.ts'

// Browser builds load this only inside a dedicated worker. No host functions,
// DOM, browser globals, file handles, mail data, timers or module loader cross in.
export const createEngine=(wasmBinary?:ArrayBuffer)=>
  newQuickJSWASMModuleFromVariant(wasmBinary?newVariant(variant,{wasmModule:()=>WebAssembly.compile(wasmBinary)}):variant)

const open=String.raw`(function (payload) {
  'use strict'
  const encode = JSON.stringify
  const {state,event}=JSON.parse(payload)
  const toMinutes=value=>/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):NaN
  const hhmm=minutes=>{
    const n=(Math.round(minutes)%1440+1440)%1440
    return String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0')
  }
  if(event && event.type==='input')state[event.name]=event.value
  const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
  const markup=(function(state,event,esc){
`
const close=`
  })(state,event,esc)
  if(typeof markup!=='string')return ''
  return encode({markup,state:encode(state)})
})`

export function renderProgram(engine:QuickJSWASMModule,request:ViewRequest):ViewFrame|undefined {
  const {state='{}',event}=request
  const source=viewSource(request.source)
  if(!source||!validState(state)||event&&(!validName(event.name)||String(event.value).length>6000))return
  const rt=engine.newRuntime()
  rt.setMemoryLimit(6*1024*1024)
  rt.setMaxStackSize(256*1024)
  rt.setInterruptHandler(shouldInterruptAfterDeadline(Date.now()+80))
  const ctx=rt.newContext()
  try{
    const result=ctx.evalCode(open+source+close,'view.js',{type:'global'})
    if(result.error){result.error.dispose();return}
    const program=result.value
    const input=ctx.newString(JSON.stringify({state:JSON.parse(state),event:event||null}))
    try{
      if(ctx.typeof(program)!=='function')return
      const call=ctx.callFunction(program,ctx.undefined,input)
      if(call.error){call.error.dispose();return}
      const value=call.value
      try{
        if(ctx.typeof(value)!=='string')return
        const serialized=ctx.getString(value)
        if(!serialized||serialized.length>130_000)return
        const frame=JSON.parse(serialized)
        if(!frame||typeof frame.markup!=='string'||!frame.markup.trim()||
           frame.markup.length>markupLimit||!validState(frame.state))return
        return {markup:frame.markup,state:frame.state}
      }finally{value.dispose()}
    }finally{program.dispose();input.dispose()}
  }catch{return}
  finally{ctx.dispose();rt.dispose()}
}
