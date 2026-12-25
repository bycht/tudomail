import Runtime from './live.worker.ts?worker'
import type {ViewFrame,ViewRequest} from './program.ts'

let runtime:Worker|undefined
let waiting=Promise.resolve()
let idle:number|undefined

function dispose(){
  window.clearTimeout(idle)
  runtime?.terminate()
  runtime=undefined
}

// The outer cutoff also covers parsing, initialization and a stalled WASM engine.
// Old jobs can be dropped before they start when the user keeps typing.
export function runView(request:ViewRequest,obsolete:()=>boolean=()=>false){
  const task=waiting.then(()=>new Promise<ViewFrame|undefined>(resolve=>{
    if(obsolete()){resolve(undefined);return}
    window.clearTimeout(idle)
    const deadline=window.setTimeout(fail,runtime?700:4500)
    function fail(){
      window.clearTimeout(deadline)
      dispose()
      resolve(undefined)
    }
    try{
      const worker=runtime??=new Runtime()
      worker.onerror=e=>{e.preventDefault();fail()}
      worker.onmessageerror=fail
      worker.onmessage=({data})=>{
        window.clearTimeout(deadline)
        worker.onmessage=worker.onmessageerror=worker.onerror=null
        if(!data){fail();return}
        idle=window.setTimeout(dispose,60_000)
        resolve(data)
      }
      worker.postMessage(request)
    }catch{fail()}
  }))
  waiting=task.then(()=>{},()=>{dispose()})
  return task
}
