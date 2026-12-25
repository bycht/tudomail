import test from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import sharp from 'sharp'
import {mascotSvg} from '../src/brand/mark.ts'

const asset=(path:string)=>readFile(new URL('../'+path,import.meta.url))

test('overall shadow scales paper, opening, sides and base together without tinting the artwork',async()=>{
  const svg=mascotSvg((await asset('src/brand/app-icon.svg')).toString(),'file')
  const render=(source:string)=>sharp(Buffer.from(source)).ensureAlpha().raw().toBuffer()
  const actual=await render(svg)
  const baseline=await render(svg.replace('slope="1.25"','slope="1"'))
  const off=await render(svg.replace('slope="1.25"','slope="0"'))
  const pixel=(x:number,y:number)=>4*(1024*y+x)
  for(const [x,y] of [[512,216],[180,310],[844,310],[130,606],[893,606],[512,876]]){
    const alpha=pixel(x,y)+3
    assert.equal(off[alpha],0)
    assert.ok(actual[alpha]>baseline[alpha])
    assert.ok(Math.abs(actual[alpha]-baseline[alpha]*1.25)<=1)
  }
  for(const [x,y] of [[512,285],[512,730]]){
    const pos=pixel(x,y)
    assert.equal(actual.readUInt32BE(pos),off.readUInt32BE(pos))
  }
})

test('desktop and web icons use the same transparent launcher artwork',async()=>{
  const master=await asset('src/brand/app-icon.png')
  const source=await sharp(master).metadata()
  assert.equal(source.width,1024)
  assert.equal(source.height,1024)
  assert.equal(source.hasAlpha,true)
  const artwork=await asset('src/brand/app-icon.svg')
  const fromSvg=await sharp(artwork).resize(1024,1024).raw().toBuffer()
  const decoded=await sharp(master).raw().toBuffer()
  assert.ok(fromSvg.equals(decoded),'run npm run icons after editing the SVG')

  async function check(png:Buffer,size:number){
    const {data,info}=await sharp(png).raw().toBuffer({resolveWithObject:true})
    assert.deepEqual([info.width,info.height,info.channels],[size,size,4])
    // At 16 and 20 pixels the resampling kernel can reach the rounded edge.
    const maxAlpha=size<=20?1:0
    for(const pixel of [0,size-1,size*(size-1),size*size-1]){
      assert.ok(data[4*pixel+3]<=maxAlpha,'transparent corner at '+size)
    }
    assert.equal(data[(size*size/2+size/2)*4+3],255,'opaque center at '+size)
    const expected=await sharp(master).resize(size,size).raw().toBuffer()
    // Allow for a one-level rounding difference in cross-platform resampling.
    let delta=0
    for(let i=0;i<data.length;i++)delta+=Math.abs(data[i]-expected[i])
    assert.ok(delta/data.length<1,'stale or mismatched icon at '+size)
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
