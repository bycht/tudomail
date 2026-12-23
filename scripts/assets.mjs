import { readFile, writeFile } from 'node:fs/promises'
import './icons.mjs'
import * as logos from 'simple-icons'

const paths = {}
for(const name of ['Github','Dribbble','Linear','Producthunt','Medium','Substack','Vercel','Apple','Stripe','Raycast','Notion']){
  paths[name.toLowerCase()] = logos['si'+name].path
}
await writeFile('src/assets/senders.json',JSON.stringify(paths))
for(const name of ['figma','claude']){
  const svg = await readFile(`node_modules/@lobehub/icons-static-svg/icons/${name}-color.svg`,'utf8')
  await writeFile(`src/assets/${name}.svg`,svg.replaceAll('1em','24'))
}
