import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import { COLORS, OUTFITS } from '../src/orca/catalog.ts'
import { MASCOTS, mascotBackground, mascotId, mascotSvg, mascotUrl } from '../src/profiles/characters/index.ts'

test('The picker uses Tudo Mail characters and can reopen saved profiles',()=>{
  assert.equal(MASCOTS.length,20)
  assert.equal(MASCOTS[0],'mail')
  assert.equal(new Set(OUTFITS).size,9)
  assert.equal(new Set(COLORS).size,11)
  for(const id of MASCOTS){
    assert.equal(mascotId(id),id)
    assert.ok(COLORS.includes(mascotBackground(id)))
  }
  const old='A1 B1 D1 E1 F1 G1 H1 H2 I1 J1 K2 L2 M1 N1 O1 P3 Q1 R3 S2 T1'.split(' ')
  assert.deepEqual(new Set(old.map(mascotId)),new Set(MASCOTS))
  assert.equal(mascotUrl('A1','tie'),mascotUrl('penguin','tie'))
  for(const bad of ['<script>', 'constructor','__proto__','unrecognised']){
    assert.equal(mascotUrl(bad,bad),mascotUrl('mail'))
  }
})

test('Each character and accessory renders a distinct self-contained inbox portrait',async()=>{
  const images=new Set<string>()
  for(const id of MASCOTS){
    for(const outfit of [undefined,...OUTFITS]){
      const svg=mascotSvg(id,outfit)
      assert.equal(decodeURIComponent(mascotUrl(id,outfit).split(',')[1]),svg)
      assert.doesNotMatch(svg,/<image|<script|href=|undefined|NaN/)
      for(const [,ref] of svg.matchAll(/url\(#([^)]+)\)/g))assert.ok(svg.includes('id="'+ref+'"'))
      const data=await sharp(Buffer.from(svg)).resize(40,40).ensureAlpha().raw().toBuffer()
      const key=id+' '+outfit
      const pixels=data.toString('base64')
      assert.ok(!images.has(pixels),key)
      images.add(pixels)
      let visible=0
      for(let y=0;y<40;y++)for(let x=0;x<40;x++){
        if(data[(40*y+x)*4+3]<128)continue
        visible++
        assert.ok((x-19.5)**2+(y-19.5)**2<400,'clipped by the circular crop: '+key)
      }
      assert.ok(visible>390,'empty or too small: '+key)
    }
  }
})
