// Only these named, bounded properties cross the SVG file boundary.
// An imported SVG is never mounted, executed, or used as a drawing template.
export const controls={
  front:['正面颜色'],lining:['内衬颜色'],ink:['五官颜色'],tint:['光晕颜色'],
  topColor:['顶部颜色'],midColor:['中部颜色'],baseColor:['底部颜色'],
  glowColor:['光晕颜色'],glowRadius:['光晕范围',2,80,'px'],glowOpacity:['整体阴影',0,180,'%'],
  paperOpacity:['纸边阴影',0,60,'%'],
  scale:['主体大小',76,116,'%'],radius:['底部圆角',62,200,'px'],depth:['开口深度',120,186,'px'],
  eyeSize:['眼睛大小',70,118,'%'],spacing:['眼距',212,288,'px'],curve:['笑容弧度',5,40,'px'],
  weight:['嘴巴粗细',17,38,'px'],raise:['向上移动',-28,22,'px'],
  tileRadius:['底板圆角',120,360,'px'],blur:['光晕范围',2,60,'px'],opacity:['投影浓度',0,100,'%']
}

export function normalize(state){
  const next={showTile:state.showTile!==false}
  for(const [key,[,min,max]] of Object.entries(controls)){
    if(min==null){
      if(!/^#[a-f0-9]{6}$/i.test(state[key]))throw Error('颜色格式无效')
      next[key]=state[key].toUpperCase()
    }else{
      if(!Number.isFinite(state[key]))throw Error('参数无效')
      next[key]=Math.round(Math.max(min,Math.min(max,state[key])))
    }
  }
  return next
}

export function parseSVG(source){
  if(source.length>200000 || /<!DOCTYPE|<!ENTITY/i.test(source))throw Error('文件格式无效')
  const svg=new DOMParser().parseFromString(source,'image/svg+xml').documentElement
  const isIcon=svg.id==='tudo-mail-icon'&&svg.getAttribute('viewBox')==='0 0 1024 1024'
  const isMascot=(svg.id==='tudo-mail-mascot'||svg.getAttribute('viewBox')==='100 100 816 816')&&svg.querySelector('g#mascot')
  if(svg.localName!=='svg'||(!isIcon&&!isMascot))throw Error('图标不匹配')
  return svg
}

export function readStyle(svg,current){
  const attr=(selector,name)=>svg.querySelector('#'+selector).getAttribute(name)
  const num=(selector,name)=>Number.parseFloat(attr(selector,name))
  const scale=attr('mascot','transform').match(/scale\(([.\d]+)\)/)
  const lift=attr('letter','transform').match(/translate\(0[ ,]+(-?[.\d]+)\)/)
  // Earlier SVG exports don't carry a separate halo for the in-app mark.
  const halo=svg.querySelector('#app-glow')?{
    glowColor:attr('app-glow','fill'),
    // Older exports used group opacity. The new filter scales the combined alpha.
    glowOpacity:(svg.querySelector('#glow-strength feFuncA')?num('glow-strength feFuncA','slope'):num('app-glow','opacity'))*100,
    glowRadius:num('glow-wide feGaussianBlur','stdDeviation')
  }:{}
  // A transparent mascot has no tile. Preserve the current launcher's palette.
  const backdrop=svg.id==='tudo-mail-icon'?{
    showTile:attr('tile','display')!=='none',tileRadius:num('tile-base','rx'),
    topColor:attr('porcelain stop:first-child','stop-color'),
    midColor:attr('porcelain stop:nth-child(2)','stop-color'),
    baseColor:attr('porcelain stop:last-child','stop-color'),
    blur:num('blur-wide feGaussianBlur','stdDeviation'),opacity:num('shadow','opacity')*100,tint:attr('shadow','fill')
  }:{}
  return normalize({
    ...current,...backdrop,...halo,
    paperOpacity:svg.querySelector('#paper-shade')?num('paper-shade','opacity')*100:current?.paperOpacity??36,
    front:attr('envelope','fill'),lining:attr('lining','fill'),ink:attr('face','fill'),
    scale:Number(scale[1])*100,radius:num('envelope','data-radius'),depth:num('envelope','data-depth')-414,
    eyeSize:num('left-eye','rx')*100/38,spacing:num('right-eye','cx')-num('left-eye','cx'),
    curve:num('smile','data-curve'),weight:num('smile','stroke-width'),raise:-Number(lift[1])
  })
}

const rounded=n=>Math.round(n*100)/100

export function applyStyle(svg,s){
  const set=(selector,name,value)=>svg.querySelector('#'+selector).setAttribute(name,String(value))
  const trans='translate(508 508) scale('+s.scale/100+') translate(-508 -508)'
  set('mascot','transform',trans)
  set('shadow','transform',trans)
  set('lining','fill',s.lining)
  set('envelope','fill',s.front)
  set('app-glow','fill',s.glowColor)
  set('glow-strength feFuncA','slope',s.glowOpacity/100)
  set('paper-shade','opacity',s.paperOpacity/100)
  set('glow-wide feGaussianBlur','stdDeviation',s.glowRadius)
  set('glow-soft feGaussianBlur','stdDeviation',rounded(s.glowRadius*21/54))
  set('glow-tight feGaussianBlur','stdDeviation',rounded(s.glowRadius*8/54))
  const r=s.radius,v=414+s.depth
  set('envelope','data-radius',r)
  set('envelope','data-depth',v)
  set('envelope','d',[
    'M144 345 C132 373 145 392 185 414',
    'L482 '+(v-6)+' Q508 '+(v+6)+' 534 '+(v-6),
    'L831 414 C871 392 884 373 872 345 C888 368 895 392 895 420',
    'V'+(813-r)+' A'+r+' '+r+' 0 0 1 '+(895-r)+' 813 H'+(121+r),
    'A'+r+' '+r+' 0 0 1 121 '+(813-r)+' V420 C121 392 128 368 144 345 Z'
  ].join(' '))
  for(const rect of svg.querySelectorAll('#envelope-shadow rect'))rect.setAttribute('rx',r)
  svg.querySelectorAll('#envelope-glow rect').forEach((rect,i)=>rect.setAttribute('rx',r+[1,-3,-4][i]))
  for(const id of ['letter','paper-shadow','paper-glow'])set(id,'transform','translate(0 '+(-s.raise)+')')
  set('face','fill',s.ink)
  set('left-eye','cx',508.5-s.spacing/2)
  set('right-eye','cx',508.5+s.spacing/2)
  for(const id of ['left-eye','right-eye']){
    set(id,'rx',rounded(38*s.eyeSize/100))
    set(id,'ry',rounded(57.5*s.eyeSize/100))
  }
  const y=rounded(405+s.curve*4/3)
  set('smile','stroke',s.ink)
  set('smile','stroke-width',s.weight)
  set('smile','data-curve',s.curve)
  set('smile','d','M461 405 C482 '+y+' 537 '+y+' 558 405')
  set('tile','display',s.showTile?'inline':'none')
  set('porcelain stop:first-child','stop-color',s.topColor)
  set('porcelain stop:nth-child(2)','stop-color',s.midColor)
  set('porcelain stop:last-child','stop-color',s.baseColor)
  for(const id of ['tile-base','tile-clip rect'])set(id,'rx',s.tileRadius)
  set('tile-rim','rx',s.tileRadius-1.5)
  set('tile-shine','rx',s.tileRadius-6)
  set('shadow','fill',s.tint)
  set('shadow','opacity',s.opacity/100)
  set('blur-wide feGaussianBlur','stdDeviation',s.blur)
  set('blur-soft feGaussianBlur','stdDeviation',s.blur/2)
  set('blur-tight feGaussianBlur','stdDeviation',rounded(s.blur*2/9))
  return new XMLSerializer().serializeToString(svg)
}
