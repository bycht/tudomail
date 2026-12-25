import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {markData,mascotSvg} from '../src/brand/mark.ts'
import {lookAt} from '../src/brand/interact.ts'

test('the gaze stays on the paper at both sizes, even over the name',()=>{
  for(const w of [25,40]){
    assert.deepEqual(lookAt(w/2,w*.32,w,w),{x:0,y:0})
    assert.deepEqual(lookAt(-w,-w,w,w),{x:-1.45,y:-.8})
    assert.deepEqual(lookAt(w*5,w,w,w),{x:1.45,y:.8})
  }
})

const svg=readFileSync(new URL('../src/brand/app-icon.svg',import.meta.url),'utf8')
const mark=markData(svg)

test('the editor can animate the full launcher without sharing paint servers',()=>{
  assert.equal(mark.viewBox,'0 0 1024 1024')
  const artwork=svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g,'').replace(/<title[^>]*>.*?<\/title>/,'')
  assert.equal(mark.markup.replaceAll('__K__-','').trim(),artwork.trim())
  assert.ok(!/<image\b|data:image|<script\b/i.test(artwork))
  for(const [,id] of mark.markup.matchAll(/url\(#([^)]+)\)/g)){
    assert.ok(id.startsWith('__K__-'))
    assert.ok(mark.markup.includes('id="'+id+'"'))
  }
})

test('the editable SVG keeps color, V opening and expression on distinct layers',()=>{
  for(const id of ['envelope','lining','paper','face','left-eye','right-eye','smile','shadow']){
    assert.equal(svg.split('id="'+id+'"').length,2)
  }
  assert.match(svg,/<path id="envelope" [^>]*fill="#[0-9a-f]{6}"/i)
  assert.match(svg,/<g id="letter" transform="[^"]+">\s*<g data-n="letter">/)
})

const mascot=markData(mascotSvg(svg))
test('the in-app mark contains only the mascot with local paper gradients',()=>{
  assert.equal(mascot.viewBox,'100 100 816 816')
  assert.doesNotMatch(mascot.markup,/tile|shadow|blur-(wide|soft|tight)|<clipPath|porcelain|rim|data-n="shade"/)
  for(const id of ['mascot','envelope','lining','letter','paper','face']){
    assert.ok(mascot.markup.includes('id="__K__-'+id+'"'))
  }
  for(const [,id] of mascot.markup.matchAll(/url\(#([^)]+)\)/g)){
    assert.ok(id.startsWith('__K__-')&&mascot.markup.includes('id="'+id+'"'))
  }
})

test('only the soft paper shade rises, the blue light stays at the envelope opening',()=>{
  assert.match(mark.markup,/<g id="__K__-app-glow" display="none"/)
  assert.match(mascot.markup,/<g id="__K__-app-glow" fill="#358DFA" filter="url\(#__K__-glow-strength\)">/)
  assert.doesNotMatch(mascot.markup,/display="none"|paper-contact|<rect\b[^>]*\sstroke=/)
  assert.deepEqual([...mascot.markup.matchAll(/feGaussianBlur stdDeviation="([^"]+)"/g)].map(m=>Number(m[1])),[54,21,8,26])
  assert.match(mascot.markup,/<rect id="__K__-opening-glow"[^>]*y="285"[^>]*filter="url\(#__K__-glow-wide\)"\/>\s*<g id="__K__-paper-glow"/)
  assert.match(mascot.markup,/<g data-n="halo">\s*<rect id="__K__-paper-shade"[^>]*fill="#435675"[^>]*filter="url\(#__K__-paper-soft\)"\/>\s*<\/g>/)
  const opacity=(id:string)=>Array.from(mascot.markup.split('id="__K__-'+id+'"')[1].split('</g>')[0]
    .matchAll(/<rect\b[^>]*\bopacity="([^"]+)"/g),m=>Number(m[1]))
  assert.deepEqual(opacity('paper-glow'),[.36])
  assert.deepEqual(opacity('envelope-glow'),[.40,.46,.34])
})

test('transparent file exports leave space for the halo without resizing the inline mark',()=>{
  const file=markData(mascotSvg(svg,'file'))
  assert.equal(file.viewBox,'-32 -32 1080 1080')
  assert.equal(file.markup,mascot.markup)
  const large=svg.replace('scale(1) translate','scale(1.16) translate').replace('stdDeviation="54"','stdDeviation="80"')
  assert.equal(markData(mascotSvg(large)).viewBox,mascot.viewBox)
  assert.equal(markData(mascotSvg(large,'file')).viewBox,'-202 -202 1420 1420')
})

for(const icon of [mark,mascot]){
test((icon===mark?'launcher':'mascot')+' raises and restores the paper, smile and any visible shadow',()=>{
  const transforms=new Map<string,string>()
  const parts=Object.fromEntries(Array.from(icon.markup.matchAll(/data-n="([^"]+)"/g),([,part])=>[part,{
    setAttribute(name:string,value:string){assert.equal(name,'transform');transforms.set(part,value)},
    removeAttribute(name:string){assert.equal(name,'transform');transforms.delete(part)},
  } as Element]))
  assert.ok(parts.face&&parts.eyes&&parts.letter&&parts.smile)
  const movingLight=icon===mark?'shade':'halo'
  assert.ok(parts[movingLight])
  assert.ok(icon.draw&&icon.target)
  icon.draw(icon.target(true,{}),parts,{})
  assert.equal(transforms.get('letter'),'translate(0 -88)')
  assert.equal(transforms.get(movingLight),transforms.get('letter'))
  assert.match(transforms.get('smile')!,/scale\(/)
  icon.draw({peek:.5},parts,{})
  assert.equal(transforms.get('letter'),'translate(0 -44)')
  assert.equal(transforms.get(movingLight),transforms.get('letter'))
  icon.draw(icon.target(false,{}),parts,{})
  assert.equal(transforms.size,0)
})
}
