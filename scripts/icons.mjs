import {readFile,writeFile,mkdir} from 'node:fs/promises'
import sharp from 'sharp'

// The app tile keeps the two folds of the Kubai send icon legible at 16 px.
const kubai=await readFile('node_modules/kubai-icons-static/svg/send.svg','utf8')
const marks=[...new Set([...kubai.matchAll(/<path d="([^"]+)"/g)].map(m=>m[1]))]
if(marks.length!==2)throw Error('Check the updated Kubai send icon')
const source=Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="1024" height="1024">
  <defs>
    <linearGradient id="blue" x1=".32" y1="0" x2=".65" y2="1">
      <stop stop-color="#63baff"/><stop offset=".55" stop-color="#277afd"/><stop offset="1" stop-color="#144ad6"/>
    </linearGradient>
    <linearGradient id="fold" x1="1" y1="0" x2=".32" y2="1">
      <stop stop-color="#d6f1ff"/><stop offset="1" stop-color="#91c6ff"/>
    </linearGradient>
  </defs>
  <rect x="1" y="1" width="30" height="30" rx="7.1" fill="url(#blue)"/>
  <rect x="1.32" y="1.32" width="29.36" height="29.36" rx="6.9" stroke="#ffffff" stroke-opacity=".23" stroke-width=".55" fill="none"/>
  <g transform="translate(1.7 2.56) scale(.96)">
    <path d="${marks[0]}" transform="translate(.1 1.2)" fill="#113da7" opacity=".23"/>
    <path d="${marks[0]}" fill="white"/>
    <path d="${marks[1]}" fill="url(#fold)"/>
  </g>
</svg>`)
const png=size=>sharp(source).resize(size,size).png().toBuffer()
await mkdir('desktop/assets',{recursive:true})
await writeFile('public/mark.png',await png(192))
await writeFile('public/touch.png',await png(512))
const sizes=[16,20,24,32,40,48,64,96,128,256]
const images=await Promise.all(sizes.map(png))
const toc=Buffer.alloc(6+16*sizes.length)
toc.writeUInt16LE(1,2)
toc.writeUInt16LE(sizes.length,4)
let offset=toc.length
images.forEach((image,i)=>{
  const entry=6+i*16
  toc[entry]=toc[entry+1]=sizes[i]&255
  toc.writeUInt16LE(1,entry+4)
  toc.writeUInt16LE(32,entry+6)
  toc.writeUInt32LE(image.length,entry+8)
  toc.writeUInt32LE(offset,entry+12)
  offset+=image.length
})
await writeFile('desktop/assets/icon.ico',Buffer.concat([toc,...images]))
