import {readFile,writeFile,readdir,mkdir} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import {join,resolve} from 'node:path'
import assert from 'node:assert/strict'
import {build} from 'vite'

// Carry the notices with the self-contained build as well as the hosted one.
const lock = JSON.parse(await readFile('package-lock.json','utf8'))
const licenses = new Map()
for (const [dir,pkg] of Object.entries(lock.packages)) {
  if (!dir || (pkg.dev && !/simple-icons$/.test(dir))) continue
  const license=(await readdir(dir)).find(name=>/^licen[sc]e(\.txt|\.md)?$/i.test(name))
  if (!license) continue
  const terms=(await readFile(join(dir,license),'utf8')).trim()
  licenses.set(terms,[...licenses.get(terms)||[],dir.replace(/^node_modules\//,'')+' '+pkg.version])
}
const icons=await readFile('src/design/ICONS-LICENSE.txt','utf8')
licenses.set(icons, ['Heroicons and heroicons-animated · Interface icons and their motion'])
licenses.set('Copyright (c) 2023 LobeHub\n\n'+icons.slice(icons.indexOf('MIT License')), ['@lobehub/icons-static-svg · Claude, Figma, Google, Microsoft and OpenAI marks'])
licenses.set(await readFile('src/design/fonts/LICENSE.txt','utf8'), ['HarmonyOS Sans Fonts · The typeface of the app, unmodified'])
licenses.set(await readFile('desktop/mail/ISPDB-LICENSE.txt','utf8'), ['Thunderbird ISPDB · Desktop mail server settings'])
licenses.set(await readFile('src/assets/sender-logos-LICENSE.txt','utf8'), ['2FA Directory · Service domains and brand icons'])
licenses.set(await readFile('desktop/avatars/LICENSE.txt','utf8'), ['Orca · Image generation with a local agent'])
const notices=[
  'Tako Mail · Third-party notices',
  'HarmonyOS Sans Fonts are used in this software.',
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
const bundle=await build({logLevel:'error',
  resolve:{alias:[{find:'./live.worker.ts?worker',replacement:resolve('src/live/live.worker.ts').replaceAll('\\','/')+'?worker&inline'}]},
  build:{write:false,assetsInlineLimit:400_000,
  rolldownOptions:{output:{codeSplitting:false}}}})
const bits=bundle.output
const scripts=bits.filter(piece=>piece.type==='chunk')
assert.equal(scripts.length,1,'The portable build requires one entry script')
const js=scripts[0].code
// The two Chinese faces weigh 16 MB. One file to double-click leaves them out and Chinese uses the system's own.
const css=String(bits.find(piece=>piece.fileName.endsWith('.css')).source).replace(/@font-face\s*\{[^}]*HarmonyOS_Sans_SC_[^}]*\}/g,'')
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
await writeFile('release/Tako Mail.html',app)
console.log(`Tako Mail.html · ${(Buffer.byteLength(app)/1024/1024).toFixed(2)} MiB · offline`)

// Cache only these versioned app assets. Mail is kept in the browser database.
// The large Chinese faces come from the browser's own cache once they were needed.
const assets=(await readdir('dist/assets')).filter(p=>/\.(?:js|css|png|webp|svg|ttf)$/.test(p)&&!p.includes('Sans_SC_')).map(p=>'./assets/'+p)
const files=['./','./index.html','./manifest.webmanifest','./mark.png','./touch.png',...assets]
// Public launcher images keep stable URLs even on an icon-only release.
const iconVersion=createHash('sha256').update(mark,'base64').update(await readFile('dist/touch.png')).digest('hex').slice(0,12)
const sw=`const APP = 'breezemail-' + ${JSON.stringify(scriptFile+'-'+styleFile+'-'+iconVersion)};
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
