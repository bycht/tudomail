// Adapted from stablyai/orca@74da4904af1e04cdeaad44a70a9176225fd363ba
// src/main/avatar-generation/avatar-generation-capability.ts and avatar-image-agent-run.ts. Copyright (c) 2026 Lovecast Inc. MIT, see ../../src/orca/LICENSE.txt.
import {execFile,spawn} from 'node:child_process'
import {constants} from 'node:fs'
import {access,stat} from 'node:fs/promises'
import {homedir,tmpdir} from 'node:os'
import {delimiter,isAbsolute,join} from 'node:path'
import type {Agent} from './command.ts'

const windows=process.platform==='win32'
export type Installed={agent:Agent,binary:string,env:NodeJS.ProcessEnv,home:string}
type Exit={code:number|null,stdout:string,stderr:string}
export type Launch=(tool:Installed,args:string[],cwd:string,signal:AbortSignal,input?:string)=>Promise<Exit>

function environment(agent:Agent){
  const env:NodeJS.ProcessEnv={}
  // Do not inherit app IPC hooks, Node loader flags, or credentials for other providers.
  const keys=['PATH','HOME','LANG','LC_ALL','USER','USERPROFILE','APPDATA','LOCALAPPDATA',
    'SYSTEMROOT','WINDIR','TEMP','TMP','TMPDIR','PROGRAMDATA','HOMEDRIVE','HOMEPATH',
    'HTTPS_PROXY','HTTP_PROXY','NO_PROXY','ALL_PROXY','SSL_CERT_FILE','SSL_CERT_DIR']
  if(agent==='grok')keys.push('XAI_API_KEY')
  for(const name of keys)if(process.env[name])env[name]=process.env[name]
  const variable=agent==='codex'?'CODEX_HOME':'GROK_HOME'
  const custom=process.env[variable]
  const home=custom&&isAbsolute(custom)?custom:join(homedir(),'.'+agent)
  env[variable]=home
  return {env,home}
}

// Prefer a native binary. Never invoke a Windows shell, PowerShell shim, or .cmd wrapper.
export async function findAgent(agent:Agent):Promise<Installed|undefined>{
  const {env,home}=environment(agent)
  const dirs=(env.PATH??'').split(delimiter).map(s=>s.trim().replace(/^"(.*)"$/,'$1'))
  dirs.push(join(home,'bin'),join(homedir(),'.local','bin'))
  if(windows&&env.APPDATA)dirs.push(join(env.APPDATA,'npm'))
  for(const path of new Set(dirs)){
    if(!isAbsolute(path)||path.startsWith('\\\\'))continue
    const names=[join(path,agent+(windows?'.exe':''))]
    if(windows&&agent==='codex'){
      const pkg=join(path,'node_modules','@openai','codex')
      const arch=process.arch==='arm64'?'aarch64':'x86_64'
      for(const module of [join(pkg,'node_modules','@openai','codex-win32-'+process.arch),pkg]){
        for(const folder of ['bin','codex'])names.push(join(module,'vendor',arch+'-pc-windows-msvc',folder,'codex.exe'))
      }
    }
    for(const binary of names){
      if(!(await stat(binary).catch(()=>null))?.isFile())continue
      if(await access(binary,constants.X_OK).then(()=>true,()=>false))return {agent,binary,env,home}
    }
  }
}

const maxOutput=2*1024*1024

export const launch:Launch=(tool,args,cwd,signal,input)=>new Promise((resolve,reject)=>{
  signal.throwIfAborted()
  const child=spawn(tool.binary,args,{cwd,env:tool.env,shell:false,windowsHide:true,detached:!windows})
  let stdout='',stderr=''
  const stop=()=>{
    const pid=child.pid
    if(!pid||child.exitCode!==null||child.signalCode!==null)return
    if(windows&&process.env.SYSTEMROOT){
      execFile(join(process.env.SYSTEMROOT,'System32','taskkill.exe'),['/pid',String(pid),'/t','/f'],
        {windowsHide:true,timeout:3000},()=>{if(child.exitCode===null)child.kill('SIGKILL')})
    }else{
      try{process.kill(-pid,'SIGKILL')}catch{child.kill('SIGKILL')}
    }
  }
  signal.addEventListener('abort',stop,{once:true})
  child.once('error',reject)
  child.once('close',code=>{
    signal.removeEventListener('abort',stop)
    resolve({stdout,stderr,code})
  })
  child.stdout.setEncoding('utf8').on('data',(chunk:string)=>{
    if(stdout.length<maxOutput)stdout+=chunk.slice(0,maxOutput-stdout.length)
  })
  child.stderr.setEncoding('utf8').on('data',(chunk:string)=>{
    if(stderr.length<maxOutput)stderr+=chunk.slice(0,maxOutput-stderr.length)
  })
  child.stdin.on('error',()=>{})
  child.stdin.end(input)
})

export async function probe(tool:Installed,run:Launch,signal:AbortSignal){
  const limit=AbortSignal.any([signal,AbortSignal.timeout(10000)])
  const check=(...args:string[])=>run(tool,args,tmpdir(),limit)
  if(tool.agent==='codex'){
    const features=await check('features','list')
    if(features.code!==0||!/^image_generation\s+.*\btrue\s*$/m.test(features.stdout))return 'unavailable'
    return (await check('login','status')).code===0?'ready':'signed-out'
  }
  if((await check('--version')).code!==0)return 'unavailable'
  const signedIn=tool.env.XAI_API_KEY||await access(join(tool.home,'auth.json')).then(()=>true,()=>false)
  return signedIn?'ready':'signed-out'
}
