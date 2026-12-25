import wasm from '@jitl/quickjs-ng-wasmfile-release-sync/wasm?url&inline'
import {createEngine,renderProgram} from './engine.ts'
import type {ViewRequest} from './program.ts'

// One binary, even offline. The worker has no need for network access.
const bytes=Uint8Array.from(atob(wasm.slice(wasm.indexOf(',')+1)),char=>char.charCodeAt(0))
const engine=createEngine(bytes.buffer)
self.onmessage=async({data}:MessageEvent<ViewRequest>)=>{
  try{self.postMessage(renderProgram(await engine,data)??null)}
  catch{self.postMessage(null)}
}
