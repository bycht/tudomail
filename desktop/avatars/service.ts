// Adapted from stablyai/orca@74da4904af1e04cdeaad44a70a9176225fd363ba
// src/main/avatar-generation/avatar-generation-ipc.ts and avatar-image-agent-run.ts. Copyright (c) 2026 Lovecast Inc. MIT, see ../../src/orca/LICENSE.txt.
import {mkdir,mkdtemp,realpath,rm,writeFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import type {AvatarRequest,AvatarResult} from '../../src/avatarApi.ts'
import {agentArgs,avatarGenerationPrompt,type Agent} from './command.ts'
import {findAgent,launch,probe} from './launch.ts'
import {trackOutput} from './image.ts'
import {avatarRunFailure} from './output.ts'

const agents:Agent[]=['codex','grok']
const canceled={ok:false,error:'canceled'} as const
const failed={ok:false,error:'failed'} as const

function valid(input:unknown):input is AvatarRequest&{agent:Agent}{
  if(!input||typeof input!=='object'||Array.isArray(input))return false
  const {agent,description,requestId}=input as AvatarRequest
  return (agent==='codex'||agent==='grok')&&typeof requestId==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(requestId)&&
    typeof description==='string'&&description.length<=500&&!!description.trim()&&!/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/.test(description)
}

export function createAvatarService(find=findAgent,run=launch,timeout=4*60_000){
  const active=new Map<string,AbortController>()
  let probing:Promise<Agent[]>|undefined
  let scope=new AbortController()
  async function ready(agent:Agent,signal:AbortSignal){
    const tool=await find(agent)
    if(tool&&await probe(tool,run,signal)==='ready')return agent
  }

  async function generate(input:unknown):Promise<AvatarResult>{
    if(!valid(input)||active.has(input.requestId)||active.size>=3)return failed
    const {requestId,description,agent}=input
    const controller=new AbortController()
    active.set(requestId,controller)
    const signal=AbortSignal.any([controller.signal,AbortSignal.timeout(timeout)])
    let cwd:string|undefined
    try{
      const tool=await find(agent)
      if(!tool)return {ok:false,error:'unavailable'}
      const state=await probe(tool,run,signal)
      signal.throwIfAborted()
      if(state!=='ready')return {ok:false,error:state}
      cwd=await mkdtemp(join(await realpath(tmpdir()),'tudo-avatar-'))
      // An API-key-only Grok installation can have no home folder until the first request.
      if(agent==='grok'&&tool.env.XAI_API_KEY)await mkdir(tool.home,{recursive:true,mode:0o700})
      const collect=await trackOutput(agent,tool.home,cwd)
      const prompt=avatarGenerationPrompt(description)
      if(agent==='grok')await writeFile(join(cwd,'prompt.txt'),prompt,{flag:'wx',mode:0o600})
      signal.throwIfAborted()
      const exit=await run(tool,agentArgs(agent,cwd),cwd,signal,agent==='codex'?prompt:undefined)
      const dataUrl=await collect(exit.stdout,!signal.aborted&&exit.code===0).catch(()=>undefined)
      signal.throwIfAborted()
      return dataUrl?{ok:true,dataUrl}:{ok:false,error:avatarRunFailure(exit)}
    }catch{
      if(controller.signal.aborted)return canceled
      return signal.aborted?{ok:false,error:'timed-out'}:failed
    }finally{
      if(cwd)await rm(cwd,{recursive:true,force:true,maxRetries:2}).catch(()=>{})
      active.delete(requestId)
    }
  }

  return {
    agents(){
      if(!probing){
        const signal=scope.signal
        probing=Promise.all(agents.map(agent=>ready(agent,signal).catch(()=>undefined)))
          .then(results=>results.filter((a):a is Agent=>!!a))
          .finally(()=>{if(!signal.aborted)probing=undefined})
      }
      return probing
    },
    generate,
    async cancel(requestId:string){active.get(requestId)?.abort()},
    close(){
      for(const controller of active.values())controller.abort()
      scope.abort()
      scope=new AbortController()
      probing=undefined
    }
  }
}
