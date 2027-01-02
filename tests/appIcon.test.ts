import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'

const asset=(path:string)=>readFile(new URL('../'+path,import.meta.url))

test('desktop and web icons are current renders of the two octopus drawings',async()=>{
  const art=await asset('src/brand/app-icon.svg'),small=await asset('src/brand/app-icon-small.svg')
  for(const svg of [art,small])assert.ok(!/<image\b|data:image|<script\b/i.test(svg.toString()))
  async function check(png:Buffer,size:number){
    const {data,info}=await sharp(png).raw().toBuffer({resolveWithObject:true})
    assert.deepEqual([info.width,info.height,info.channels],[size,size,4])
    for(const pixel of [0,size-1,size*(size-1),size*size-1])assert.ok(data[4*pixel+3]<=8,'transparent corner at '+size)
    assert.equal(data[(size*size/2+size/2)*4+3],255,'opaque center at '+size)
    const expected=await sharp(size<32?small:art).resize(size,size).raw().toBuffer()
    // Allow for rounding differences between platforms.
    let delta=0
    for(let i=0;i<data.length;i++)delta+=Math.abs(data[i]-expected[i])
    assert.ok(delta/data.length<1,'run npm run icons, the icon at '+size+' is out of date')
  }
  await check(await asset('public/mark.png'),192)
  await check(await asset('public/touch.png'),512)
  const ico=await asset('desktop/assets/icon.ico')
  assert.equal(ico.readUInt16LE(2),1)
  const count=ico.readUInt16LE(4)
  const sizes=new Set<number>()
  for(let i=0;i<count;i++){
    const entry=6+i*16
    const size=ico[entry]||256
    assert.equal(ico[entry+1]||256,size)
    assert.equal(ico.readUInt16LE(entry+6),32)
    const length=ico.readUInt32LE(entry+8)
    const start=ico.readUInt32LE(entry+12)
    await check(ico.subarray(start,start+length),size)
    sizes.add(size)
  }
  assert.equal(sizes.size,count)
  for(const size of [16,20,24,32,40,48,64,96,128,256])assert.ok(sizes.has(size))
})
