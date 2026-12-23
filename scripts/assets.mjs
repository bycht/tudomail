import { readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import * as logos from 'simple-icons'

const icon = await readFile('node_modules/kubai-icons-static/svg/send.svg','utf8')
for(const [name,size] of [['mark',192],['touch',512]]) {
  const svg = icon.replace('width="24" height="24"',`width="${size}" height="${size}"`)
    .replace('viewBox="-2.5 -5.5 36 36"', 'viewBox="0 -3 31 31"')
  await sharp(Buffer.from(svg)).png().toFile(`public/${name}.png`)
}
const paths = {}
for(const name of ['Github','Dribbble','Linear','Producthunt','Medium','Substack','Vercel','Apple','Stripe','Raycast','Notion']){
  paths[name.toLowerCase()] = logos['si'+name].path
}
await writeFile('src/assets/senders.json',JSON.stringify(paths))
for(const name of ['figma','claude']){
  const svg = await readFile(`node_modules/@lobehub/icons-static-svg/icons/${name}-color.svg`,'utf8')
  await writeFile(`src/assets/${name}.svg`,svg.replaceAll('1em','24'))
}
