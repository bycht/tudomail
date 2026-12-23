import { createServer, type IncomingMessage, type ServerResponse } from 'node:http'
import { extname, join } from 'node:path'
import { readFile, readdir } from 'node:fs/promises'
import { MailError, requestPreview } from './imap.ts'

const types: Record<string,string> = {
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.webmanifest':'application/manifest+json',
  '.txt':'text/plain; charset=utf-8', '.png':'image/png', '.svg':'image/svg+xml', '.woff2':'font/woff2', '.webp':'image/webp'
}

async function payload(req:IncomingMessage) {
  let bytes=0
  const chunks:Buffer[]=[]
  for await(const chunk of req) {
    bytes+=chunk.length
    if (bytes>4096) throw new Error()
    chunks.push(chunk)
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown
}

function reply(res:ServerResponse,status:number,json:object) {
  if (res.destroyed || res.writableEnded) return
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
  res.end(JSON.stringify(json))
}

// Serve the production bundle only. The preview endpoint accepts requests from
// this exact loopback origin and never responds with cross-origin permissions.
export async function makeServer(root:string, preview=requestPreview) {
  const assets=await readdir(join(root,'assets'))
  const files=new Map<string,Buffer|string>()
  for (const path of ['index.html','manifest.webmanifest','touch.png','mark.png','sw.js','notices.txt',
    ...assets.filter(p=>/^[A-Za-z0-9_.-]+\.(?:js|css|woff2|png|webp|svg)$/.test(p)).map(p=>'assets/'+p)]) {
    const content=await readFile(join(root,path))
    files.set('/'+path,path==='index.html'?content.toString().replace('<html ','<html data-local-mail="enabled" '):content)
  }
  let taking=false
  return createServer({requestTimeout:15_000,headersTimeout:10_000,maxHeaderSize:8192},async(req,res)=>{
    res.setHeader('Cache-Control','no-store')
    res.setHeader('Referrer-Policy','no-referrer')
    res.setHeader('X-Content-Type-Options','nosniff')
    res.setHeader('X-Frame-Options','DENY')
    res.setHeader('Cross-Origin-Resource-Policy','same-origin')
    res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; object-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; connect-src 'self'")
    const host='127.0.0.1:'+req.socket.localPort
    if (req.headers.host!==host) return reply(res,403,{})
    const path=(req.url||'').split('?')[0]
    if (req.method==='GET' || req.method==='HEAD') {
      const key=path==='/'?'/index.html':path
      const content=files.get(key)
      if(!content)return reply(res,404,{})
      res.setHeader('Content-Type',types[extname(key)])
      if(key.startsWith('/assets/'))res.setHeader('Cache-Control','public, max-age=31536000, immutable')
      res.end(req.method==='HEAD'?undefined:content)
      return
    }
    if (req.method!=='POST'||req.url!=='/api/preview') return reply(res,405,{})
    if (req.headers.origin!=='http://'+host || req.headers['x-breeze-local']!=='preview' ||
        (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site']!=='same-origin') ||
        req.headers['content-type']!=='application/json') return reply(res,403,{})
    if (Number(req.headers['content-length'])>4096) return reply(res,413,{})
    if (taking) return reply(res,409,{error:'A fetch is in progress. Try again shortly.'})
    taking=true
    const controller=new AbortController()
    res.on('close',()=>controller.abort())
    try {
      const input=await payload(req)
      const result=await preview(input,controller.signal)
      reply(res,200,result)
    } catch(error) {
      reply(res,400,{error:error instanceof MailError?error.message:'Preview unavailable. Try again or use another import method.'})
    } finally {taking=false}
  })
}
