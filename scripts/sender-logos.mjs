// Rebuild from a local checkout of https://github.com/2factorauth/twofactorauth.
// No network, sender names or mailbox data are used by this build step.
import {execFileSync} from 'node:child_process'
import {readdir,readFile,writeFile} from 'node:fs/promises'
import {join} from 'node:path'
import {parse} from 'tldts'
import * as simple from 'simple-icons'
import sharp from 'sharp'

const root=process.argv[2]
if(!root)throw Error('Pass the path to a 2factorauth/twofactorauth checkout')
const revision=execFileSync('git',['-C',root,'rev-parse','HEAD'],{encoding:'utf8'}).trim()
const source='https://github.com/2factorauth/twofactorauth/tree/'+revision
const services=new Map(),icons=new Map()
const output='src/assets/sender-logos'
function add(domain,name,icon,aliases=[]){
  if(services.has(domain))return
  if(!icons.has(icon))icons.set(icon,icons.size)
  services.set(domain,[domain,name,icons.get(icon),...aliases])
}
const dir=join(root,'entries')
for(const file of (await readdir(dir,{recursive:true})).filter(f=>f.endsWith('.json')).sort()){
  for(const [name,record] of Object.entries(JSON.parse(await readFile(join(dir,file),'utf8')))){
    const icon=record.img||record.domain+'.svg'
    if(!/^[a-z0-9._-]+\.(svg|png)$/i.test(icon))throw Error('Invalid icon path in '+file)
    add(record.domain,name,join(root,'img',icon[0],icon),record['additional-domains'])
  }
}
// A few service mail domains differ from the domains in sign-in directories.
const lobe=name=>join('node_modules','@lobehub','icons-static-svg','icons',name+'-color.svg')
add('google.com','Google',lobe('google'))
add('microsoft.com','Microsoft',lobe('microsoft'))
services.get('zoom.us')?.push('zoom.com')
// https://docs.aws.amazon.com/notifications/latest/userguide/manage-delivery-channels.html
// https://docs.aws.amazon.com/signin/latest/userguide/troubleshooting-sign-in-issues.html
services.get('aws.amazon.com')?.push('aws.com','signin.aws')
// Only use a Simple Icons URL if the brand slug agrees with the actual
// registrable domain. A link to a generic asset host does not identify a brand.
const used=new Set([...services.values()].flatMap(([domain,,, ...aliases])=>[domain,...aliases]))
for(const icon of Object.values(simple)){
  for(const url of [icon.guidelines,icon.source]){
    if(!url)continue
    const {domain,domainWithoutSuffix,isIcann}=parse(url,{allowPrivateDomains:true})
    if(!domain||!isIcann||domainWithoutSuffix.replaceAll('-','')!==icon.slug.replaceAll('-',''))continue
    if(!used.has(domain))add(domain,icon.title,icon)
    break
  }
}
// The renderer only gets raster pixels. Never embed downloaded SVG markup.
const side=16,tile=48,width=tile*side,capacity=side**2
const sheets=Array.from({length:Math.ceil(icons.size/capacity)},()=>Buffer.alloc(width*width*4))
const queue=[...icons]
async function render(){
  while(queue.length){
    const [icon,index]=queue.pop()
    const input=typeof icon==='string'?await readFile(icon):
      Buffer.from(icon.svg.replace('<svg ','<svg fill="#'+icon.hex+'" '))
    const {width:w,height:h,format}=await sharp(input).metadata()
    const density=format==='svg'?Math.max(1,Math.ceil(72*tile*2/Math.max(w,h))):72
    const image=sharp(input,{density,limitInputPixels:36_000_000})
    const data=await image.resize(tile-4,tile-4,{fit:'contain',background:'#0000'}).toColourspace('srgb').ensureAlpha().raw().toBuffer()
    const pixels=sheets[Math.floor(index/capacity)]
    const x=index%side*tile+2,y=Math.floor(index%capacity/side)*tile+2,line=(tile-4)*4
    let light=0,alpha=0
    for(let i=0;i<data.length;i+=4){
      light+=(data[i]*.299+data[i+1]*.587+data[i+2]*.114)*data[i+3]
      alpha+=data[i+3]
    }
    if(!alpha)throw Error('Empty icon '+(icon.slug||icon))
    // Provide contrast for monochrome white or pale marks with a transparent background.
    if(light/alpha>212&&alpha<255*(tile-4)**2*.85){
      for(let i=0;i<data.length;i+=4){
        const a=data[i+3]/255
        for(let c=0;c<3;c++)data[i+c]=Math.round(data[i+c]*a+39*(1-a))
        data[i+3]=255
      }
    }
    for(let j=0;j<tile-4;j++)data.copy(pixels,((y+j)*width+x)*4,j*line,(j+1)*line)
  }
}
await Promise.all(Array.from({length:6},render))
let css='',bytes=0
for(const [i,pixels] of sheets.entries()){
  const file='sender-logos-'+i+'.webp'
  const result=await sharp(pixels,{raw:{width,height:width,channels:4}}).webp({quality:84,effort:5}).toFile('src/assets/'+file)
  css+='.avatar .sender-sheet-'+i+'{background-image:url(./'+file+')}\n'
  bytes+=result.size
}
await writeFile(output+'.css',css)
const rows=[...services.values()]
await writeFile(output+'.json',JSON.stringify({source,side,rows})+'\n')
const license=await readFile(join(root,'LICENSE.md'),'utf8')
await writeFile(output+'-LICENSE.txt','Data sourced from 2FA Directory (https://2fa.directory/) by 2factorauth.\n'+source+'\n\n'+license.trimEnd()+'\n')
console.log({services:rows.length,domains:new Set(rows.flatMap(([d,,, ...alt])=>[d,...alt])).size,icons:icons.size,sheets:sheets.length,bytes})
