import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises'
import {join} from 'node:path'
import assert from 'node:assert/strict'
import {build} from 'vite'

// Carry the notices with the self-contained build as well as the hosted one.
const lock = JSON.parse(await readFile('package-lock.json','utf8'))
const licenses = new Map()
for (const [dir,pkg] of Object.entries(lock.packages)) {
  if (!dir || (pkg.dev && !/(?:kubai-icons-static|simple-icons)$/.test(dir))) continue
  const license=(await readdir(dir)).find(name=>/^licen[sc]e(\.txt|\.md)?$/i.test(name))
  if (!license) continue
  const terms=(await readFile(join(dir,license),'utf8')).trim()
  licenses.set(terms,[...licenses.get(terms)||[],dir.replace(/^node_modules\//,'')+' '+pkg.version])
}
const kubaiLicense=await readFile('node_modules/kubai-icons/LICENSE','utf8')
const lobehubLicense=kubaiLicense.replace(/Copyright[^\n]+/,'Copyright (c) LobeHub')
licenses.set(lobehubLicense, ['@lobehub/icons-static-svg · Claude, Figma and OpenAI marks'])
licenses.set(await readFile('desktop/mail/ISPDB-LICENSE.txt','utf8'), ['Thunderbird ISPDB · Desktop mail server settings'])
const notices=[
  'Breeze Mail · Third-party notices',
  'Inter · SIL Open Font License 1.1, included below.',
  'Brand marks identify services and fictional example senders. All trademarks belong to their owners.',
  ...Array.from(licenses,([terms,packages])=>packages.join(', ')+'\n\n'+terms)
].join('\n\n\n').replace(/^[ \t]+$/gm,'')
await writeFile('dist/notices.txt',notices)
const html=await readFile('dist/index.html','utf8')
const scriptFile=html.match(/src="\.\/(assets\/[^"]+\.js)"/)?.[1]
const styleFile=html.match(/href="\.\/(assets\/[^"]+\.css)"/)?.[1]
assert(scriptFile && styleFile,'Missing entry file')
// The website loads fonts and the parser independently. file:// needs one
// self-contained document without cross-origin module or asset requests.
const bundle=await build({logLevel:'error',build:{write:false,assetsInlineLimit:400_000,
  rolldownOptions:{output:{codeSplitting:false}}}})
const bits=bundle.output
const scripts=bits.filter(piece=>piece.type==='chunk')
assert.equal(scripts.length,1,'The portable build requires one entry script')
const js=scripts[0].code
const css=bits.find(piece=>piece.fileName.endsWith('.css')).source
assert(js&&css,'Expected self-contained JS and CSS')
const mark=await readFile('dist/mark.png','base64')
const app=String(bits.find(piece=>piece.fileName==='index.html').source)
  .replace(/\s*<link rel="modulepreload"[^>]*>/g,'')
  .replace(/\s*<link rel="(?:manifest|apple-touch-icon)"[^>]*>/g,'')
  .replace('href="./mark.png"',()=>`href="data:image/png;base64,${mark}"`)
  .replace(/\s*<script type="module" [^>]*><\/script>/,'')
  .replace(/<link rel="stylesheet" [^>]*>/,()=>'<style>'+css+'</style>')
  .replace('</body>',()=>'<script type="module">'+js.replace(/<\/script/gi,'<\\/script')+'</script>\n</body>')
  .replace('</html>',()=>'<template id="third-party-notices">'+notices.replaceAll('&','&amp;').replaceAll('<','&lt;')+'</template></html>')
assert(!/<script [^>]*src=/.test(app))
assert(!/<(?:link|img) [^>]*(?:href|src)="\.\/assets\//.test(app))
assert(!/url\(["']?\.{0,2}\/?assets\//i.test(css),'Some assets were not embedded')
await mkdir('release',{recursive:true})
await writeFile('release/Breeze Mail.html',app)
console.log(`Breeze Mail.html · ${(Buffer.byteLength(app)/1024/1024).toFixed(2)} MiB · offline`)

// Cache only these versioned app assets. Mail is kept in the browser database.
const assets=(await readdir('dist/assets')).filter(p=>/\.(?:js|css|png|webp|svg|woff2)$/.test(p)).map(p=>'./assets/'+p)
const files=['./','./index.html','./manifest.webmanifest','./mark.png','./touch.png',...assets]
const sw=`const APP = 'breezemail-' + ${JSON.stringify(scriptFile+'-'+styleFile)};
const PATHS = ${JSON.stringify(files)};
self.addEventListener('install',e=>e.waitUntil(caches.open(APP).then(c=>c.addAll(PATHS)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('breezemail-')&&k!==APP).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{
  const url=new URL(e.request.url);
  if(e.request.method!=='GET'||url.origin!==self.location.origin)return;
  if(!PATHS.some(p=>new URL(p,self.registration.scope).href===url.href))return;
  const local=()=>caches.open(APP).then(c=>c.match(e.request));
  if(e.request.mode==='navigate'){
    e.respondWith(fetch(e.request).then(r=>r.ok?r:local().then(hit=>hit||r)).catch(local));
    return;
  }
  e.respondWith(local().then(hit=>hit||fetch(e.request)));
});`
await writeFile('dist/sw.js',sw)
