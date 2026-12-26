// Tudo Mail portraits use a 128-unit artboard. Keep Kubai's two-tone surfaces,
// a narrow bevel and a coloured contour that still reads at inbox size.
const palette = {
  blue:    ['#3e85ff','#94bdff','#6da4ff'],
  sky:     ['#508eff','#d1e4ff','#a6caff'],
  paper:   ['#397df6','#ffffff','#e8f1ff'],
  ice:     ['#71ade6','#fdfefe','#d8ecff'],
  lagoon:  ['#299bcc','#8be7fa','#4fc4ee'],
  mint:    ['#23ad8c','#90eccb','#57d9b6'],
  leaf:    ['#55b451','#b1ee8b','#84db67'],
  lemon:   ['#eda52e','#fff092','#ffce4d'],
  orange:  ['#ee8c36','#ffd08a','#ffad56'],
  coral:   ['#ef634e','#ffad8a','#ff7f62'],
  rose:    ['#ee6182','#ffafbf','#ff819e'],
  pink:    ['#e77eac','#ffe3ed','#ffbddc'],
  lilac:   ['#9169ed','#d9c6ff','#b89aff'],
  iris:    ['#6562df','#acacff','#898bff'],
  ink:     ['#264675','#5e80ac','#3a5d90'],
  charcoal:['#263951','#536784','#344966'],
  caramel: ['#b97541','#f2c28c','#dd985f'],
  toast:   ['#c6844a','#fff2ca','#ffda95'],
}
export type Tone = keyof typeof palette
export const navy = '#153862'

export function paints(art:string){
  const ids=new Set(Array.from(art.matchAll(/fill="url\(#(\w+)\)/g),m=>m[1] as Tone))
  return Array.from(ids,id=>{
    const [edge,top,base]=palette[id]
    return `<linearGradient id="${id}" x2="0" y2="1">
      <stop stop-color="${top}"/><stop offset=".89" stop-color="${base}"/>
      <stop offset=".895" stop-color="${edge}" stop-opacity=".84"/><stop offset="1" stop-color="${base}"/>
    </linearGradient>`
  }).join('')
}

// The highlight is inset, leaving the full contour visible on dark backgrounds.
export const lighting = `<filter id="gloss" color-interpolation-filters="sRGB">
  <feOffset in="SourceAlpha" dy="2.6"/><feGaussianBlur stdDeviation="1.15"/>
  <feComposite in="SourceAlpha" operator="out" result="rim"/>
  <feFlood flood-color="white" flood-opacity=".6"/><feComposite in2="rim" operator="in"/>
  <feComposite in2="SourceGraphic" operator="over"/>
</filter>
<filter id="shadow" x="-25%" y="-25%" width="150%" height="160%" color-interpolation-filters="sRGB">
  <feDropShadow dx="0" dy="4" stdDeviation="4" flood-color="#204eaa" flood-opacity=".16"/>
</filter>`

function surface(shape:string,tone:Tone,width:number){
  const outline=width?`<${shape} stroke="${palette[tone][0]}" stroke-width="${width*2}"/>`:''
  return outline+`<${shape} fill="url(#${tone})" filter="url(#gloss)"/>`
}
export const plate=(d:string,tone:Tone,width=3.8)=>surface(`path d="${d}"`,tone,width)
export const oval=(x:number,y:number,rx:number,ry:number,tone:Tone,width=3.8)=>
  surface(`ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}"`,tone,width)
export const tile=(x:number,y:number,w:number,h:number,r:number,tone:Tone,width=3.8)=>
  surface(`rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"`,tone,width)
export const fill=(d:string,color:string)=>`<path d="${d}" fill="${color}"/>`
export const dot=(x:number,y:number,rx:number,ry=rx,color=navy)=>
  `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${color}"/>`
export const line=(d:string,color=navy,width=4)=>`<path d="${d}" stroke="${color}" stroke-width="${width}"/>`
export const move=(x:number,y:number,art:string,angle=0)=>`<g transform="translate(${x} ${y}) rotate(${angle})">${art}</g>`
export const mirror=(art:string)=>art+`<g transform="translate(128 0) scale(-1 1)">${art}</g>`
export const glint=(x:number,y:number,s:number,color='#fff')=>
  `<path transform="translate(${x} ${y}) scale(${s/10})" d="M0 -10Q1 -1 10 0Q1 1 0 10Q-1 1 -10 0Q-1 -1 0 -10" fill="${color}" stroke="${color}" stroke-width="1.6"/>`

type Expression = 'smile'|'happy'|'wink'|'kitten'|'beak'|'bunny'|'sleepy'|'snout'|'joy'
export function face(y:number,expression:Expression='smile',color=navy){
  const left=dot(47,0,4.65,7.1,color)
  const closed=line('M41 1Q47 -7 53 1',color,4.5)
  let eyes=mirror(left)
  let smile=line('M57 6C60 11.8 68 11.8 71 6',color,4.1)
  switch(expression){
    case 'wink': eyes=closed+dot(81,0,4.65,7.1,color);break
    case 'joy': eyes=mirror(closed);break
    case 'sleepy': eyes=mirror(line('M41 0Q47 7 53 0',color,4.5));break
    case 'kitten': smile=mirror(line('M55 6Q60 12.5 64 5',color,3.5));break
    case 'bunny': smile=dot(64,4,4,3,'#e9709b')+mirror(line('M58 10Q62 12 64 7',color,2.8));break
    case 'snout': smile=dot(64,3,6.4,4.7,color)+line('M57 10Q64 16 71 10',color,3);break
    case 'beak': smile=plate('M56 4Q64 -1 72 4Q75 6 71 9Q64 15 57 9Q53 6 56 4Z','lemon',2.1);break
    case 'happy': smile=fill('M56 5Q56 3 59 3H69Q72 3 72 5C71 17 57 17 56 5Z',color)+fill('M59 11Q64 6 69 11Q64 16.5 59 11','#ff8698');break
  }
  return move(0,y,eyes+smile)
}
export const cheeks=(y:number,color='#ff9b9c')=>mirror(dot(35,y+8,5.6,3.1,color))
