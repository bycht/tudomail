import {readFile,writeFile,mkdir} from 'node:fs/promises'
import sharp from 'sharp'
import {encodeIcon,iconSizes} from './ico.mjs'

// Edit the SVG files. The PNG and Windows resources are generated outputs.
// The envelope turns to mush below 32 pixels, so small sizes use the plain octopus.
const art=await readFile('src/brand/app-icon.svg'),small=await readFile('src/brand/app-icon-small.svg')
export const png=size=>sharp(size<32?small:art,{density:size>512?144:72}).resize(size,size).png({compressionLevel:9}).toBuffer()
const frames=await Promise.all(iconSizes.map(png))
await mkdir('desktop/assets',{recursive:true})
await mkdir('public',{recursive:true})
await writeFile('public/mark.png',frames[iconSizes.indexOf(192)])
await writeFile('public/touch.png',await png(512))
await writeFile('desktop/assets/icon.ico',encodeIcon(frames))
