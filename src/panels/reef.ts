import {calm,wave} from '../design/motion.ts'
import {tr,type Message} from '../i18n.ts'

// A field of pictures to drag around: a honeycomb that is large in the middle and fades at
// the rim. Whatever rests in the exact middle is the choice.
export type Pick={s:number,c:number}
export type Mode='mark'|'word'|'draw'|'wait'
type Options={mode:Mode,word:string,glyph:string,org:boolean,seed:number}
const hues:Message[]=['blue','green','purple','magenta','sky','mint','pink','lilac','yellow']
/** Ground and figure of each of the forty colour pairs. The looks are in design/marks.css. */
export const dyes=[[0,5],[6,3],[1,8],[7,2],[3,6],[4,0],[2,8],[5,1],[0,6],[8,3],[1,5],[6,2],[3,8],[7,3],[2,6],[8,0],[0,8],[5,2],[1,4],[6,1],[3,7],[4,2],[2,7],[8,1],[0,4],[6,0],[1,6],[7,0],[3,5],[5,3],[2,5],[8,2],[0,7],[4,3],[1,7],[5,0],[3,4],[7,1],[2,4],[4,1]] as const
export const markNames:Message[]=['Sucker','Eight arms','Waves','Tendril','Arches','Sunset','Starfish','Whirl','Seaweed','Bubbles','Porthole','Tides','Hourglass','Coral','Sail','Life ring','Stamp','Beach','Rain','Shell','Net','Scales']
const D=76,H=D*.866,N=20
const mod=(a:number,n:number)=>(a%n+n)%n
type At=(q:number,r:number)=>Pick
type Cell=HTMLElement&{q:number,r:number,g:number,k:string}
type Spot={q:number,r:number,x:number,y:number}

// Neighbours never share a ground or a pattern. A few draws each, the least clashing one stays.
function lay(seed:number,first?:Pick):At{
  let n=seed*7919|0
  const rnd=(k:number)=>{
    n=n+0x6D2B79F5|0
    let t=Math.imul(n^n>>>15,1|n)
    t=t+Math.imul(t^t>>>7,61|t)^t
    return Math.floor(((t^t>>>14)>>>0)/4294967296*k)
  }
  const m=new Array<Pick|undefined>(N*N),at=(q:number,r:number)=>m[mod(r,N)*N+mod(q,N)]
  const ring=(q:number,r:number)=>{const b=mod(r,2);return [[q-1,r],[q+1,r],[q-1+b,r-1],[q+b,r-1],[q-1+b,r+1],[q+b,r+1]].map(([a,c])=>at(a,c)).filter((p):p is Pick=>!!p)}
  const far=(q:number,r:number)=>[[q-2,r],[q+2,r],[q,r-2],[q,r+2],[q-1,r-2],[q+1,r-2]].map(([a,c])=>at(a,c)).filter((p):p is Pick=>!!p)
  if(first)m[0]=first
  for(let r=0;r<N;r++)for(let q=0;q<N;q++)if(!at(q,r)){
    const near=ring(q,r),wide=far(q,r)
    let best:Pick|undefined,low=1e9
    for(let i=0;i<14&&low>0;i++){
      const c={s:rnd(markNames.length),c:rnd(dyes.length)},[g,k]=dyes[c.c]
      let bad=0
      for(const z of near){const [a,b]=dyes[z.c];bad+=Number(a===g)*9+Number(z.s===c.s)*9+Number(b===k)+Number((a<4)===(g<4))*.4}
      for(const z of wide)bad+=Number(z.s===c.s)*5+Number(z.c===c.c)*5
      bad=Math.max(0,bad-1.2)
      if(bad<low){low=bad;best=c}
    }
    m[r*N+q]=best
  }
  return at as At
}
const home=(q:number,r:number)=>({x:(q+mod(r,2)/2)*D,y:r*H})
function near(px:number,py:number):Spot{
  const r=Math.round(py/H)
  let best:Spot|undefined,d=1e9
  for(let i=r-1;i<=r+1;i++){
    const q=Math.round(px/D-mod(i,2)/2),p=home(q,i),z=Math.hypot(p.x-px,p.y-py)
    if(z<d){d=z;best={q,r:i,...p}}
  }
  return best!
}
export function reef(el:HTMLElement,given:Partial<Options>&{at?:Pick,pick:(p:Pick)=>void}){
  const W:Options={mode:'mark',word:'',glyph:'',org:false,seed:1,...given},cells=new Map<string,Cell>(),t0=performance.now(),pop=wave(.32,.32)
  let map=lay(W.seed,given.at),before:At|undefined
  let x=0,y=0,vx=0,vy=0,to:{x:number,y:number}|undefined,raf=0,then=0,flipAt=-1e9,hot:Cell|undefined,wheel=0,dead=false
  let held:{px:number,py:number,x:number,y:number,log:[number,number,number][],far:number,cell?:Cell}|undefined
  const wear=(e:Cell,c:Pick)=>{
    const k=[W.mode,W.word,W.glyph.length,W.org,c.s,c.c].join()
    if(e.k===k)return
    e.k=k
    e.className='tk-av is-64'+(W.org?' is-org':'')+(W.mode==='mark'?' is-mark mk-'+c.s:W.mode==='draw'?' is-mark':' is-dye')+' dy-'+c.c
    e.style.setProperty('--m',W.mode==='draw'?`url("${W.glyph}")`:'')
    e.textContent=W.mode==='word'?W.word:''
    const [ground,figure]=dyes[c.c]
    e.setAttribute('aria-label',(W.mode==='mark'?tr(markNames[c.s])+tr(', '):'')+tr('{0} on {1}',tr(hues[figure]),tr(hues[ground])))
  }
  const halo=document.createElement('i')
  halo.className='tk-reef-ring'+(W.org?' is-org':'')
  el.append(halo)
  const now=()=>near(x,y),tell=(c:{q:number,r:number})=>given.pick({...map(c.q,c.r)})
  const wake=()=>{if(!raf&&!dead){then=0;raf=requestAnimationFrame(tick)}}
  function tick(t:number){
    raf=0
    if(dead)return
    const dt=then?Math.min(.032,(t-then)/1000):.016
    then=t
    let busy=!!held
    if(to){
      const K=210,C=22
      for(let i=0;i<2;i++){const h=dt/2;vx+=(K*(to.x-x)-C*vx)*h;vy+=(K*(to.y-y)-C*vy)*h;x+=vx*h;y+=vy*h}
      const d=Math.hypot(to.x-x,to.y-y)
      if(d<9)halo.classList.add('is-on')
      if(d<.25&&Math.hypot(vx,vy)<4){x=to.x;y=to.y;vx=vy=0;to=undefined}else busy=true
    }
    const ex=el.clientWidth/346,ey=el.clientHeight/316,far=225,seen=new Set<string>(),slow=calm(),r0=Math.floor((y-far*ey)/H),r1=Math.ceil((y+far*ey)/H)
    for(let r=r0;r<=r1;r++)for(let q=Math.floor((x-far*ex)/D)-1;q<=Math.ceil((x+far*ex)/D);q++){
      const p=home(q,r),X=p.x-x,Y=p.y-y,u=Math.hypot(X/ex,Y/ey)
      if(u>=far)continue
      const k=u?160*Math.atan(u/160)/u:1,key=q+','+r
      let z=Math.pow(k/(1+(u/160)**2),.6),a=Math.min(1,(far-u)/105),turn=1,c=map(q,r),e=cells.get(key)
      if(!e){
        e=document.createElement('span') as unknown as Cell
        e.setAttribute('role','option')
        Object.assign(e,{q,r,g:0,k:''})
        cells.set(key,e)
        el.append(e)
      }
      if(!slow){
        const b=(t-t0)/1000-u*.0011
        if(b<.7){busy=true;z*=b<=0?0:pop(b)}
        const f=(t-flipAt)/1000-u*.0011
        if(f<.36){busy=true;if(f>0)turn=Math.abs(Math.cos(Math.PI*f/.36));if(f<.18)c=(before??map)(q,r)}
        const g=hot===e&&!held?1:0
        if(Math.abs(e.g-g)>.01){e.g+=(g-e.g)*Math.min(1,dt*16);busy=true}
        z*=1+e.g*.07
        if(W.mode==='wait'){busy=true;a*=.62+.38*Math.sin(t/260-u/26)}
      }else if(W.mode==='wait')a*=.6
      wear(e,c)
      seen.add(key)
      e.style.transform=`translate(${(X*k).toFixed(2)}px, ${(Y*k).toFixed(2)}px) scale(${z.toFixed(4)})`+(turn<1?` scaleX(${turn.toFixed(3)})`:'')
      e.style.opacity=a.toFixed(3)
      e.setAttribute('aria-selected',String(u<1))
    }
    for(const [key,e] of cells)if(!seen.has(key)){if(hot===e)hot=undefined;e.remove();cells.delete(key)}
    if(busy)raf=requestAnimationFrame(tick)
  }
  const goTo=(c:{q:number,r:number})=>{
    halo.classList.remove('is-on')
    to=home(c.q,c.r)
    if(calm()){x=to.x;y=to.y;to=undefined;vx=vy=0;halo.classList.add('is-on')}
    tell(c)
    wake()
  }
  const over=new AbortController(),on=<K extends keyof HTMLElementEventMap>(type:K,run:(e:HTMLElementEventMap[K])=>void,more:AddEventListenerOptions={})=>el.addEventListener(type,run,{...more,signal:over.signal})
  const cellOf=(e:Event)=>(e.target as Element).closest?.('.tk-av') as Cell|null??undefined
  on('pointerdown',e=>{
    if(e.button)return
    el.setPointerCapture(e.pointerId)
    held={px:e.clientX,py:e.clientY,x,y,log:[[e.timeStamp,x,y]],far:0,cell:cellOf(e)}
    to=undefined
    vx=vy=0
    wake()
  })
  on('pointermove',e=>{
    if(!held){
      const c=cellOf(e)
      if(c!==hot){hot=c;wake()}
      return
    }
    const dx=e.clientX-held.px,dy=e.clientY-held.py
    held.far=Math.max(held.far,Math.hypot(dx,dy))
    if(held.far<4)return
    el.classList.add('is-held')
    halo.classList.remove('is-on')
    x=held.x-dx
    y=held.y-dy
    held.log.push([e.timeStamp,x,y])
    if(held.log.length>8)held.log.shift()
  })
  const drop=(e:PointerEvent)=>{
    if(!held)return
    const h=held
    held=undefined
    el.classList.remove('is-held')
    if(h.far<4){
      const c=h.cell&&cells.get(h.cell.q+','+h.cell.r)===h.cell?h.cell:now()
      goTo({q:c.q,r:c.r})
      return
    }
    // A flick carries on a little and settles on the nearest one.
    const log=h.log.filter(z=>e.timeStamp-z[0]<110),a=log[0],b=log.at(-1),s=a&&b&&b[0]>a[0]?(b[0]-a[0])/1000:0
    vx=s?(b![1]-a[1])/s:0
    vy=s?(b![2]-a[2])/s:0
    const v=Math.hypot(vx,vy),top=2600
    if(v>top){vx*=top/v;vy*=top/v}
    goTo(near(x+vx*.16,y+vy*.16))
  }
  on('pointerup',drop)
  on('pointercancel',drop)
  on('pointerleave',()=>{if(hot){hot=undefined;wake()}})
  on('wheel',e=>{
    e.preventDefault()
    to=undefined
    vx=vy=0
    halo.classList.remove('is-on')
    x+=e.deltaX
    y+=e.deltaY
    wake()
    clearTimeout(wheel)
    wheel=window.setTimeout(()=>{if(!dead)goTo(now())},110)
  },{passive:false})
  on('keydown',e=>{
    const d=({ArrowLeft:[-D,0],ArrowRight:[D,0],ArrowUp:[-D/4,-H],ArrowDown:[D/4,H]} as Record<string,number[]>)[e.key]
    if(!d)return
    e.preventDefault()
    e.stopPropagation()
    const a=to||{x,y}
    goTo(near(a.x+d[0],a.y+d[1]))
  })
  wake()
  const ready=setTimeout(()=>{if(!dead&&!held)halo.classList.add('is-on')},calm()?0:420)
  return {
    now:():Pick=>({...map(now().q,now().r)}),
    /** Another lot, turned over from the middle outwards. */
    shuffle(){
      const c=near(to?to.x:x,to?to.y:y)
      before=map
      W.seed+=1
      map=lay(W.seed*31+7)
      flipAt=performance.now()
      halo.classList.remove('is-on')
      clearTimeout(ready)
      setTimeout(()=>{if(!dead&&!held)halo.classList.add('is-on')},calm()?0:300)
      tell(c)
      wake()
    },
    set(next:Partial<Options>,turnOver=false){
      const was={...W}
      Object.assign(W,next)
      if(was.mode===W.mode&&was.word===W.word&&was.glyph===W.glyph)return
      for(const e of cells.values())e.k=''
      if(turnOver){before=undefined;flipAt=performance.now()-180}
      wake()
    },
    stop(){
      dead=true
      over.abort()
      cancelAnimationFrame(raf)
      clearTimeout(wheel)
      clearTimeout(ready)
      el.replaceChildren()
    },
  }
}
