import {readFile,writeFile,mkdir} from 'node:fs/promises'
import {build} from 'esbuild'

const read=file=>readFile(file,'utf8')
const svgDir='node_modules/kubai-icons-static'
const dir='scripts/icon-editor'
const js=await build({entryPoints:[dir+'/app.mjs'],loader:{'.svg':'text'},write:false,
  target:'es2022',format:'iife',bundle:true,minify:true})
const template=await read(dir+'/index.html')
const names=new Set([...template.matchAll(/@([a-z0-9-]+)@/g)].map(m=>m[1]))
let html=template
for(const name of names){
  const svg=await read(svgDir+'/svg-line/'+name+'.svg')
  html=html.replaceAll('@'+name+'@',()=>svg.trim().replace('<svg ','<svg aria-hidden="true" '))
}
const favicon=(await readFile('public/mark.png')).toString('base64')
html=html.replaceAll('@ICON@','data:image/png;base64,'+favicon)
const css=await read(dir+'/style.css')+'\n'+await read('src/brand/logo.css')
html=html.replace('/* CSS */',()=>css).replace('/* JS */',()=>js.outputFiles[0].text.replaceAll('</script','<\\/script'))
html+='\n<!--\n'+await read(svgDir+'/LICENSE')+'\n'+await read('node_modules/kubai-icons/LICENSE')+'\n-->\n'
await mkdir('release',{recursive:true})
await writeFile('release/Tudo Mail 图标编辑器.html',html)
