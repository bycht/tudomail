// Adapted from stablyai/orca@74da4904af1e04cdeaad44a70a9176225fd363ba
// src/main/avatar-generation/avatar-image-file-read.ts and avatar-image-agent-run.ts. Copyright (c) 2026 Lovecast Inc. MIT, see ../../src/orca/LICENSE.txt.
import { constants } from 'node:fs'
import { lstat, open, readdir, realpath, rm, type FileHandle } from 'node:fs/promises'
import { extname, isAbsolute, join, relative, sep } from 'node:path'
import { rasterPixels } from '../../src/bodyRaster.ts'
import type { Agent } from './command.ts'
import { codexThreadId, grokImagePaths } from './output.ts'

const MAX_BYTES=10*1024*1024
const IMAGE_MIME_TYPES:Record<string,string>={
  '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp'
}

function inside(root:string,file:string){
  const path=relative(root,file)
  return !!path&&path!=='..'&&!path.startsWith('..'+sep)&&!isAbsolute(path)
}

async function readBoundedFile(handle: FileHandle, maxBytes: number): Promise<Buffer | null> {
  const chunks: Buffer[] = []
  let total = 0
  const chunkSize = Math.min(64 * 1024, maxBytes + 1)
  const scratch = Buffer.allocUnsafe(chunkSize)
  for (;;) {
    const remaining = maxBytes + 1 - total
    const { bytesRead } = await handle.read(scratch, 0, Math.min(chunkSize, remaining), null)
    if (bytesRead === 0) {
      break
    }
    total += bytesRead
    if (total > maxBytes) {
      return null
    }
    chunks.push(Buffer.from(scratch.subarray(0, bytesRead)))
  }
  return total > 0 ? Buffer.concat(chunks, total) : null
}

// Accept only a recent, regular raster image still in the original run folder after opening.
// No generated text, log, or user-specified file path reaches the mail renderer.
async function readImage(root:string,path:string,started:number){
  const type=IMAGE_MIME_TYPES[extname(path).toLowerCase()]
  if(!type||!isAbsolute(path)||!inside(root,path))return
  const before=await lstat(path)
  if(!before.isFile()||before.nlink!==1||before.size<1||before.size>MAX_BYTES||
    (before.birthtimeMs||before.mtimeMs)<started-2000)return
  const file=await realpath(path)
  if(!inside(root,file))return
  const handle=await open(file,constants.O_RDONLY|(constants.O_NOFOLLOW??0))
  try{
    const now=await handle.stat()
    if(!now.isFile()||now.dev!==before.dev||now.ino!==before.ino||now.nlink!==1||now.size!==before.size||
      !inside(root,await realpath(file)))return
    const bytes=await readBoundedFile(handle,MAX_BYTES)
    if(bytes&&rasterPixels(type,bytes))return 'data:'+type+';base64,'+bytes.toString('base64')
  }finally{await handle.close()}
}

// Scope both reading and cleanup to a directory which did not exist before starting.
// Grok identifies it by the URI-encoded working directory. Codex emits a thread UUID.
export async function trackOutput(agent:Agent,home:string,cwd:string){
  const parent=join(await realpath(home),agent==='codex'?'generated_images':'sessions')
  const before=await lstat(parent).catch((error:NodeJS.ErrnoException)=>{
    if(error.code!=='ENOENT')throw error
  })
  if(before&&!before.isDirectory())throw new Error('Invalid avatar storage')
  const existing=new Set(before?(await readdir(parent)).map(name=>name.toLowerCase()):[])
  const encoded=encodeURIComponent(cwd).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())
  if(agent==='grok'&&Buffer.byteLength(encoded)>255)throw new Error('Unsupported temporary path')
  const started=Date.now()
  return async (stdout:string,read:boolean)=>{
    const id=agent==='codex'?codexThreadId(stdout):encoded
    if(!id||existing.has(id.toLowerCase()))return
    const root=join(parent,id)
    const owner=await lstat(parent)
    if(!owner.isDirectory()||(before&&(before.dev!==owner.dev||before.ino!==owner.ino)))return
    const dir=await lstat(root)
    if(!dir.isDirectory()||(dir.birthtimeMs||dir.mtimeMs)<started-2000||relative(root,await realpath(root)))return
    try{
      if(!read)return
      if(agent==='grok'){
        const path=grokImagePaths(stdout).at(-1)
        return path?await readImage(root,path,started):undefined
      }
      for(const name of (await readdir(root)).slice(0,32)){
        const url=await readImage(root,join(root,name),started).catch(()=>undefined)
        if(url)return url
      }
    }finally{
      const after=await lstat(root).catch(()=>null)
      if(after?.isDirectory()&&dir.dev===after.dev&&dir.ino===after.ino&&!relative(root,await realpath(root))){
        await rm(root,{recursive:true,force:true,maxRetries:2}).catch(()=>{})
      }
    }
  }
}
