import {readFile,writeFile,mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {encodeIcon,iconSizes} from './ico.mjs'
import {mascotSvg} from '../src/brand/mark.ts'

// Edit the SVG layers. The PNG and Windows resources are generated outputs.
const svg=await readFile('src/brand/app-icon.svg','utf8')
const master=await sharp(Buffer.from(svg)).resize(1024,1024).png({compressionLevel:9}).toBuffer()
const png=size=>sharp(master).resize(size,size).png({compressionLevel:9}).toBuffer()
const frames=await Promise.all(iconSizes.map(png))
await mkdir('desktop/assets',{recursive:true})
await mkdir('release/previews',{recursive:true})
await writeFile('release/previews/mascot.svg',mascotSvg(svg,'file'))
await writeFile('src/brand/app-icon.png',master)
await writeFile('public/mark.png',frames[iconSizes.indexOf(192)])
await writeFile('public/touch.png',await png(512))
await writeFile('desktop/assets/icon.ico',encodeIcon(frames))
