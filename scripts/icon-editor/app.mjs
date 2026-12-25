import source from '../../src/brand/app-icon.svg'
import {animate,bindTrigger} from 'kubai-icons/runtime'
import {interact} from '../../src/brand/interact.ts'
import {markData,mascotSvg} from '../../src/brand/mark.ts'
import {controls,normalize,parseSVG,readStyle,applyStyle} from './model.mjs'
import {iconSizes,encodeIcon} from '../ico.mjs'

const $=selector=>document.querySelector(selector)
const each=(selector,fn)=>document.querySelectorAll(selector).forEach(fn)
const template=parseSVG(source)
const defaults=readStyle(template)
const hash=Array.from(source).reduce((a,c)=>(Math.imul(a,31)+c.charCodeAt(0))|0,0)
const storageKey='tudo-icon-draft-'+hash
let state=defaults,committed=defaults,original=false,zoom=100
let inApp=false
const undo=[],redo=[]
const fields={}
let timer
function say(message){
  const tip=$('#message')
  tip.textContent=message
  tip.hidden=false
  clearTimeout(timer)
  timer=setTimeout(()=>tip.hidden=true,2600)
}
const equal=(a,b)=>Object.keys(a).every(k=>a[k]===b[k])
try{
  const last=localStorage.getItem(storageKey)
  if(last){
    state=committed=normalize(JSON.parse(last))
    $('#status').textContent='已恢复本机草稿'
  }
}catch{}

function remember(){
  try{
    if(equal(committed,defaults))localStorage.removeItem(storageKey)
    else localStorage.setItem(storageKey,JSON.stringify(committed))
    $('#status').textContent=equal(committed,defaults)?'所有调整仅保存在本机':'草稿已保存在本机'
  }catch{
    $('#status').textContent='请导出 SVG 保留修改'
  }
}
function historyButtons(){
  $('#undo').disabled=undo.length===0
  $('#redo').disabled=redo.length===0
}
function commit(){
  if(equal(state,committed))return
  undo.push(committed)
  if(undo.length>80)undo.shift()
  committed=state
  redo.length=0
  historyButtons()
  remember()
}
function travel(from,to){
  commit()
  if(!from.length)return
  to.push(committed)
  original=false
  state=committed=from.pop()
  render()
  remember()
}
function update(change,done=false){
  state=normalize({...state,...change})
  original=false
  if(done)commit()
  render()
}

function makeField(container){
  const key=container.dataset.field
  const [caption,min,max,unit]=controls[key]
  const isColor=min===undefined
  const label=document.createElement('label')
  label.htmlFor=key
  label.textContent=caption
  const input=document.createElement('input')
  input.type=isColor?'color':'range'
  input.id=key
  const box=document.createElement('div')
  const value=document.createElement('input')
  value.id=key+'-value'
  value.setAttribute('aria-label',caption+(isColor?'色值':'数值'))
  value.autocomplete='off'
  value.spellcheck=false
  if(isColor){
    box.className='color'
    value.type='text'
    value.className='hex'
    value.maxLength=7
    box.append(input,value)
  }else{
    input.min=value.min=min
    input.max=value.max=max
    value.type='number'
    box.className='number'
    const suffix=document.createElement('span')
    suffix.textContent=unit
    box.append(value,suffix)
  }
  container.className='field'
  container.append(...(isColor?[label,box]:[label,input,box]))
  fields[key]={input,value,min,max,isColor}
  input.oninput=()=>update({[key]:isColor?input.value:+input.value})
  input.onchange=()=>update({[key]:isColor?input.value:+input.value},true)
  const parsed=()=>{
    const raw=value.value.trim()
    if(isColor)return /^#?[a-fA-F0-9]{6}$/.test(raw)?'#'+raw.replace('#',''):null
    return raw!==''&&Number.isFinite(+raw)?+raw:null
  }
  value.oninput=()=>{
    const n=parsed()
    value.setAttribute('aria-invalid',String(n===null))
    if(n!==null&&(isColor||n>=min&&n<=max))update({[key]:n})
  }
  value.onfocus=()=>value.select()
  value.onblur=()=>{
    const n=parsed()
    if(n===null){
      say(isColor?'请输入六位十六进制色值':'请输入有效数值')
      update({[key]:committed[key]})
    }else update({[key]:n},true)
    value.removeAttribute('aria-invalid')
    value.value=state[key]
  }
  value.onkeydown=e=>{
    if(e.key==='Enter')value.blur()
    if(e.key==='Escape'){value.value=committed[key];value.blur()}
  }
}
each('[data-field]',makeField)
each('[data-blue]',b=>b.onclick=()=>update({front:b.dataset.blue,lining:b.dataset.back},true))
$('#showTile').onchange=e=>update({showTile:e.target.checked},true)
$('#undo').onclick=()=>travel(undo,redo)
$('#redo').onclick=()=>travel(redo,undo)
$('#reset').onclick=()=>update(defaults,true)
$('#compare').onclick=()=>{original=!original;render()}
each('[data-panel]',b=>b.onclick=()=>{
  if(b.dataset.panel==='tile'&&inApp)preview(false)
  each('[data-panel]',t=>t.setAttribute('aria-pressed',String(t===b)))
  each('.panel',p=>p.hidden=p.id!==b.dataset.panel)
  $('.settings').scrollTop=0
})
function preview(mascot){
  inApp=mascot
  each('[data-variant]',b=>b.setAttribute('aria-pressed',String((b.dataset.variant==='mascot')===inApp)))
  if(inApp&&!$('#tile').hidden)$('[data-panel=body]').click()
  $('.tile-controls').hidden=inApp
  $('.mascot-controls').hidden=!inApp
  render()
}
each('[data-variant]',b=>b.onclick=()=>preview(b.dataset.variant==='mascot'))
each('button[data-bg]',b=>b.onclick=()=>{
  $('.workspace').dataset.bg=b.dataset.bg
  each('button[data-bg]',t=>t.setAttribute('aria-pressed',String(t===b)))
})
function setZoom(n){
  zoom=Math.max(50,Math.min(150,n))
  $('#zoom').textContent=zoom+'%'
  $('#picture').style.setProperty('--zoom',String(zoom/100))
  $('#minus').disabled=zoom<=50
  $('#plus').disabled=zoom>=150
}
$('#zoom').onclick=()=>setZoom(100)
$('#minus').onclick=()=>setZoom(zoom-25)
$('#plus').onclick=()=>setZoom(zoom+25)

const examples=[16,24,32,48,64,88].map(n=>{
  const fig=document.createElement('figure')
  const frame=document.createElement('div')
  const img=new Image(n,n)
  img.alt=n+' 像素'
  const caption=document.createElement('figcaption')
  caption.textContent=n
  frame.append(img)
  fig.append(frame,caption)
  $('#examples').append(fig)
  return img
})

// Keep the live animation entirely outside the exported SVG document.
const button=$('#picture')
let detach,frame
const uri=svg=>'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
function draw(){
  const full=original?source:applyStyle(template,state)
  const svgText=inApp?mascotSvg(full):full
  const mark=markData(svgText)
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('viewBox',mark.viewBox)
  svg.setAttribute('class','brand-mark')
  svg.setAttribute('aria-hidden','true')
  svg.innerHTML=mark.markup.replaceAll('__K__','editor')
  detach?.()
  button.replaceChildren(svg)
  const ctl=animate(svg,mark)
  const unbind=bindTrigger(button,ctl,mark)
  const release=interact(svg)
  let pulse
  button.onclick=()=>{
    clearTimeout(pulse)
    ctl.hover(true)
    pulse=setTimeout(()=>{if(!button.matches(':hover'))ctl.hover(false)},420)
  }
  detach=()=>{clearTimeout(pulse);unbind();release?.();ctl.destroy()}
  const url=uri(inApp?mascotSvg(full,'file'):svgText)
  for(const image of examples)image.src=url
}
function render(){
  historyButtons()
  for(const [key,{input,value,min,max,isColor}] of Object.entries(fields)){
    input.value=state[key]
    if(document.activeElement!==value)value.value=state[key]
    if(!isColor)input.style.setProperty('--progress',(state[key]-min)*100/(max-min)+'%')
    input.disabled=value.disabled=!state.showTile&&['topColor','midColor','baseColor','tileRadius','opacity','blur','tint'].includes(key)
  }
  $('#showTile').checked=state.showTile
  $('#noShadow').hidden=state.showTile
  each('[data-blue]',b=>b.setAttribute('aria-pressed',String(state.front===b.dataset.blue&&state.lining===b.dataset.back)))
  $('#compare').setAttribute('aria-pressed',String(original))
  $('#compare span').textContent=original?'返回当前':'查看原版'
  cancelAnimationFrame(frame)
  frame=requestAnimationFrame(draw)
}
render()

function menu(show){
  $('#formats').hidden=!show
  $('#more').setAttribute('aria-expanded',String(show))
}
$('#more').onclick=()=>menu($('#formats').hidden)
document.addEventListener('pointerdown',e=>{if(!e.target.closest('#exporter'))menu(false)})
document.addEventListener('keydown',e=>{
  if(e.key==='Escape'){
    if(!$('#formats').hidden){menu(false);$('#more').focus()}
    if(original){original=false;render()}
  }
  if(!e.ctrlKey&&!e.metaKey)return
  const key=e.key.toLowerCase()
  if(key==='s'){e.preventDefault();document.activeElement?.blur();exportFile('svg')}
  if(e.target.matches('input[type=text],input[type=number]'))return
  if(key==='z'||key==='y'){
    e.preventDefault()
    if(key==='y'||e.shiftKey)travel(redo,undo)
    else travel(undo,redo)
  }
})
$('#open').onclick=()=>$('#file').click()
$('#file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  e.target.value=''
  try{
    if(file.size>200000)throw Error()
    const imported=parseSVG(await file.text())
    update(readStyle(imported,state),true)
    preview(imported.id!=='tudo-mail-icon')
    say('已载入图标，可继续调整')
  }catch{say('请打开由 Tudo Mail 图标编辑器导出的 SVG')}
}
function download(blob,name){
  const a=document.createElement('a')
  a.download=name
  a.href=URL.createObjectURL(blob)
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
async function png(image,size){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=size
  const context=canvas.getContext('2d')
  context.imageSmoothingEnabled=true
  context.imageSmoothingQuality='high'
  context.drawImage(image,0,0,size,size)
  const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'))
  if(!blob)throw Error('PNG 编码失败')
  return blob
}
async function exportFile(format){
  if($('#save').disabled)return
  menu(false)
  $('#save').disabled=$('#more').disabled=true
  try{
    if(original){original=false;render()}
    const full=applyStyle(template,state)+'\n'
    const mascot=format.startsWith('mascot-')
    const svg=mascot?mascotSvg(full,'file'):full
    if(format==='svg'||format==='mascot-svg'){
      download(new Blob([svg],{type:'image/svg+xml'}),mascot?'mascot.svg':'app-icon.svg')
      say(mascot?'已导出透明吉祥物 SVG':'已导出可再次编辑的 SVG')
      return
    }
    const image=new Image()
    image.src=uri(svg)
    await image.decode()
    if(format==='ico'){
      const frames=[]
      for(const size of iconSizes){
        const blob=await png(image,size)
        frames.push(new Uint8Array(await blob.arrayBuffer()))
      }
      download(new Blob([encodeIcon(frames)],{type:'image/x-icon'}),'Tudo Mail.ico')
      say('已导出 19 种尺寸的 Windows 图标')
    }else if(mascot){
      download(await png(image,1024),'Tudo Mail Mascot.png')
      say('已导出透明吉祥物 PNG')
    }else{
      download(await png(image,Number(format)),'Tudo Mail-'+format+'.png')
      say('已导出 '+format+' × '+format+' PNG')
    }
  }catch{say('导出失败，请重新尝试')}
  finally{$('#save').disabled=$('#more').disabled=false}
}
$('#save').onclick=()=>exportFile('svg')
each('[data-export]',b=>b.onclick=()=>exportFile(b.dataset.export))
