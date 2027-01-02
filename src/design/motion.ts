import type {IconName} from './iconPaths.ts'

// Things move from where they were to where they belong. Four rhythms only:
// fast for colour and fades, move for position and size, pop for landing, page for whole views.
// Each curve is Motion's spring(visualDuration, bounce), sampled into linear().
export type Beat={duration:number,easing:string}
export const wave=(duration:number,bounce:number)=>{
  const w=2*Math.PI/(duration*1.2),z=1-bounce,d=w*Math.sqrt(Math.max(0,1-z*z))
  return (t:number)=>bounce?1-Math.exp(-z*w*t)*(Math.cos(d*t)+z*w/d*Math.sin(d*t)):1-(1+w*t)*Math.exp(-w*t)
}
function spring(visual:number,bounce=0):Beat{
  const at=wave(visual,bounce),length=visual*(bounce?2:1.7),n=30
  const points=Array.from({length:n+1},(_,i)=>(i===n?1:at(length*i/n)).toFixed(4))
  return {duration:length*1000,easing:'linear('+points+')'}
}
export const beat={fast:spring(.12),move:spring(.22),pop:spring(.32,.32),page:spring(.3)}

let off=false
export const setCalm=(value:boolean)=>{off=value}
const still=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):undefined
/** Positions jump straight to the end. Only short fades remain. */
export const calm=()=>off||!!still?.matches

export const all=<T extends HTMLElement=HTMLElement>(query:string,root:ParentNode=document)=>[...root.querySelectorAll<T>(query)]
export function play(el:Element|null|undefined,frames:Keyframe[],timing:Beat|KeyframeAnimationOptions=beat.move,more:KeyframeAnimationOptions={}){
  if(!el?.animate)return
  if(calm()){
    const opacity=frames.map(f=>f.opacity)
    if(opacity.every(v=>v===undefined)||opacity[0]===opacity.at(-1))return
    frames=[{opacity:opacity[0]},{opacity:opacity.at(-1)}]
    timing={duration:120,easing:'linear'}
    more={...more,delay:0}
  }
  return el.animate(frames,{fill:'backwards',...timing,...more})
}
export type Rect={x:number,y:number,w:number,h:number}
export function rectOf(el:Element):Rect{
  const r=el.getBoundingClientRect()
  return {x:r.left,y:r.top,w:r.width,h:r.height}
}
export const onScreen=(r:Rect)=>r.w>0&&r.y<innerHeight&&r.y+r.h>0&&r.x<innerWidth&&r.x+r.w>0

// Record every [data-f] before a change, then let each one travel from there.
export type Snapshot=Map<string,Rect>
export function snapshot(root:ParentNode):Snapshot{
  return new Map(all('[data-f]',root).map(el=>[el.dataset.f!,rectOf(el)]))
}
export function flip(root:ParentNode,was:Snapshot,{timing=beat.move,pick,enter,far=1200,delay=0}:{
  timing?:Beat|((key:string,el:HTMLElement)=>Beat)
  delay?:number
  pick?:(key:string,el:HTMLElement)=>boolean
  enter?:(key:string,el:HTMLElement)=>void
  far?:number
}={}){
  for(const el of all('[data-f]',root)){
    const key=el.dataset.f!
    if(pick&&!pick(key,el))continue
    const a=was.get(key),b=rectOf(el)
    if(!a){
      if(enter&&onScreen(b))enter(key,el)
      continue
    }
    const dx=a.x-b.x,dy=a.y-b.y
    if(Math.abs(dx)<.5&&Math.abs(dy)<.5||!a.w||!b.w||!onScreen(a)&&!onScreen(b)||Math.abs(dy)>far)continue
    const scale=el.dataset.fit===undefined?1:a.w/b.w
    const run=play(el,[
      {transform:`translate(${dx}px, ${dy}px) scale(${scale})`,transformOrigin:'0 0'},
      {transform:'none',transformOrigin:'0 0'},
    ],typeof timing==='function'?timing(key,el):timing,{delay})
    if(run&&el.dataset.fly!==undefined){
      el.style.zIndex='40'
      run.onfinish=run.oncancel=()=>{el.style.zIndex=''}
    }
  }
}

// The selected background slides to its new owner inside every [data-glide].
type Held=Rect&{el:Element}
const held=new WeakMap<Element,Held>()
const chosen='[aria-pressed="true"],[aria-selected="true"],[aria-checked="true"],[aria-current="true"],[aria-current="page"]'
export function glide(root:ParentNode){
  for(const group of all('[data-glide]',root)){
    const el=group.querySelector(chosen),was=held.get(group)
    if(!el){held.delete(group);continue}
    const g=rectOf(group),r=rectOf(el)
    const now={x:r.x-g.x+group.scrollLeft,y:r.y-g.y+group.scrollTop,w:r.w,h:r.h,el}
    held.set(group,now)
    if(!was||was.el===el&&Math.abs(was.w-now.w)<1||!now.w||Math.abs(was.y-now.y)>700)continue
    const top=was.y-now.y,left=was.x-now.x
    if(Math.abs(top)+Math.abs(left)+Math.abs(was.w-now.w)<1)continue
    play(el,[{inset:`${top}px ${now.w-was.w-left}px ${now.h-was.h-top}px ${left}px`},{inset:'0px'}],beat.move,{pseudoElement:'::before'})
  }
}
// A count rolls one step. More comes up from below, less comes down from above.
const shown=new WeakMap<Element,string>()
const amount=(text:string)=>parseFloat(text.replace(':','.'))
export function roll(root:ParentNode){
  for(const el of all('[data-roll]',root)){
    const now=el.textContent||'',old=shown.get(el)
    shown.set(el,now)
    if(old===undefined||old===now)continue
    const up=amount(now)>=amount(old)?1:-1
    for(const run of el.getAnimations({subtree:true}))run.cancel()
    el.dataset.was=old
    play(el.firstElementChild,[{transform:`translateY(${70*up}%)`,opacity:0},{transform:'none',opacity:1}])
    play(el,[{transform:'none',opacity:1},{transform:`translateY(${-70*up}%)`,opacity:0}],beat.move,{pseudoElement:'::after',fill:'both'})
    if(el.classList.contains('tk-pill'))play(el,[{transform:'scale(1)'},{transform:'scale(1.16)',offset:.3},{transform:'scale(1)'}],beat.pop)
  }
}
const growing=new WeakMap<Element,Animation>()
/** Back to the natural height, so it can be measured while it is still on its way. */
export const relax=(el:Element|null|undefined)=>{if(el)growing.get(el)?.cancel()}
export const moving=(el:Element|null|undefined)=>!!el&&growing.has(el)
/** Height from what was on screen to what it needs now. A change halfway starts from there. */
export function grow(el:HTMLElement|null|undefined,from:number,timing:Beat=beat.move,start:Keyframe={},end:Keyframe={}){
  if(!el)return
  relax(el)
  const to=el.offsetHeight
  el.style.overflow=''
  if(Math.abs(from-to)<1)return
  const run=play(el,[{height:from+'px',...start},{height:to+'px',...end}],timing)
  if(!run)return
  el.style.overflow='clip'
  growing.set(el,run)
  run.onfinish=run.oncancel=()=>{
    if(growing.get(el)!==run)return
    growing.delete(el)
    el.style.overflow=''
  }
}
/** A box that opens inside a card. It grows with the card, so its outline is whole all the way. */
export function unfold(el:HTMLElement|null|undefined,timing:Beat=beat.page){
  if(!el)return
  const {paddingTop,paddingBottom}=getComputedStyle(el)
  play(el,[{opacity:0},{opacity:1}],beat.fast)
  ;[...el.children].forEach((part,i)=>play(part,[{opacity:0},{opacity:1}],beat.move,{delay:60+i*40}))
  grow(el,0,timing,{paddingTop:'0px',paddingBottom:'0px'},{paddingTop,paddingBottom})
}
/** Buttons that become tabs, and tabs that become buttons: each word travels from where it was. */
export type Words=Map<string,Rect&{ink:string}>
export const wordsOf=(els:Element[]):Words=>new Map(els.map(el=>[el.textContent||'',{...rectOf(el),ink:getComputedStyle(el).color}]))
export function carry(was:Words,now:Element[],timing:Beat=beat.page){
  for(const el of now){
    const a=was.get(el.textContent||''),b=rectOf(el)
    if(!a||!a.w||!b.w)continue
    const {color,backgroundColor,boxShadow}=getComputedStyle(el)
    play(el,[{transform:`translate(${a.x+a.w/2-b.x-b.w/2}px, ${a.y+a.h/2-b.y-b.h/2}px)`},{transform:'none'}],timing)
    play(el,[{color:a.ink,backgroundColor:'transparent',boxShadow:'none'},{color,backgroundColor,boxShadow}])
    if(el.matches(chosen))play(el,[{inset:`${(b.h-a.h)/2}px ${(b.w-a.w)/2}px`},{inset:'0px'}],timing,{pseudoElement:'::before'})
  }
}
/** Taken before a change. What is gone stays where it was and fades. Mute: its words have moved on. */
export function afterimage(el:HTMLElement|null|undefined):((host:HTMLElement,mute?:boolean)=>void)|undefined{
  if(!el||calm())return
  const at=rectOf(el),copy=el.cloneNode(true) as HTMLElement,fields='textarea, input',typed=all<HTMLInputElement>(fields,el)
  all<HTMLInputElement>(fields,copy).forEach((field,i)=>{field.value=typed[i].value})
  for(const x of [copy,...all('[data-f], [data-glide], [data-roll]',copy)])for(const name of ['data-f','data-glide','data-roll'])x.removeAttribute(name)
  copy.inert=true
  return (host,mute)=>{
    const r=rectOf(host)
    copy.classList.add('is-past')
    if(mute)copy.classList.add('is-mute')
    copy.style.cssText+=`;position:absolute;left:${at.x-r.x}px;top:${at.y-r.y}px;width:${at.w}px;height:${at.h}px;margin:0;pointer-events:none;z-index:${mute?-1:1}`
    host.append(copy)
    const run=play(copy,[{opacity:1},{opacity:0}],{duration:mute?150:80,easing:'ease-out'},{fill:'both'}),end=()=>copy.remove()
    if(run)run.onfinish=run.oncancel=end
    else end()
  }
}
/** Scrolls in step with something that grows by the same curve. Stops when the reader scrolls. */
export function slide(list:HTMLElement,by:number,visual=.3){
  if(calm()){list.scrollTop+=by;return}
  const from=list.scrollTop,at=wave(visual,0),start=performance.now()
  let last=from
  const step=(now:number)=>{
    if(Math.abs(list.scrollTop-last)>2)return
    const t=Math.max(0,now-start)/1000,done=t>visual*1.7
    list.scrollTop=last=from+by*(done?1:at(t))
    if(!done)requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}
// Along an arc, shrinking into a target. Reversed when it comes back.
export function toss(el:HTMLElement,to:{x:number,y:number},back=false){
  const b=rectOf(el),dx=to.x-b.x-b.w/2,dy=to.y-b.y-b.h/2,steps=18
  const frames:Keyframe[]=Array.from({length:steps+1},(_,i)=>{
    const t=i/steps,e=t*t*(3-2*t),y=dy*e-Math.sin(Math.PI*t)*70
    return {transform:`translate(${dx*e}px, ${y}px) scale(${1-.92*e}) rotate(${Math.sin(Math.PI*t)*(dx>0?5:-5)}deg)`,
      opacity:t<.7?1:1-(t-.7)/.3}
  })
  return play(el,back?frames.reverse():frames,{duration:back?460:520,easing:back?'cubic-bezier(.2, .7, .2, 1)':'cubic-bezier(.5, 0, .7, .4)'},
    {fill:back?'backwards':'both'})
}
export const spawn=(el:Element|null,timing:Beat=beat.pop)=>play(el,[{opacity:0,transform:'scale(.88)'},{opacity:1,transform:'none'}],timing)
export const rise=(el:Element|null,y=24,timing:Beat=beat.pop)=>play(el,[{opacity:0,transform:`translateY(${y}px) scale(.96)`},{opacity:1,transform:'none'}],timing)
export const fade=(el:Element|null|undefined,x=0,y=0,timing:Beat=beat.move,more?:KeyframeAnimationOptions)=>
  play(el,[{opacity:0,transform:`translate(${x}px, ${y}px)`},{opacity:1,transform:'none'}],timing,more)
// Leaving is quicker than arriving.
export function leave(el:Element|null|undefined,frames:Keyframe[]=[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.96)'}]){
  return new Promise<void>(done=>{
    const run=play(el,frames,{duration:130,easing:'cubic-bezier(.4, 0, 1, 1)'},{fill:'forwards'})
    if(run){run.onfinish=()=>done();run.oncancel=()=>done()}
    else done()
  })
}
export const wash=(els:Element[],y=10,gap=24)=>els.slice(0,16).forEach((el,i)=>fade(el,0,y,beat.move,{delay:i*gap}))
// What was picked in a popup lands on the thing it belongs to.
export function land(source:HTMLElement|null,from:Rect|undefined,target:HTMLElement|null,timing:Beat=beat.page){
  if(!source||!from||!target||calm())return
  const b=rectOf(target),copy=source.cloneNode(true) as HTMLElement
  copy.style.cssText=`position:fixed;left:${from.x}px;top:${from.y}px;width:${from.w}px;height:${from.h}px;margin:0;z-index:60;pointer-events:none`
  ;(target.closest('.tk')||document.body).append(copy)
  target.style.visibility='hidden'
  const run=play(copy,[{transformOrigin:'0 0',transform:'none'},
    {transformOrigin:'0 0',transform:`translate(${b.x-from.x}px, ${b.y-from.y}px) scale(${b.w/from.w})`}],timing,{fill:'both'})
  const end=()=>{copy.remove();target.style.visibility=''}
  if(run)run.onfinish=run.oncancel=end
  else end()
}

// Hover motion of the icons, after heroicons-animated (MIT, Aniket-508) with the same lengths.
// The book is ours. At 18px its original movement cannot be seen.
type Draw=(svg:SVGSVGElement,scale:number)=>void
const go=(el:Element|null|undefined,frames:Keyframe[],duration:number,more?:KeyframeAnimationOptions)=>{
  if(el&&!calm())el.animate(frames,{duration,easing:'ease-in-out',fill:'backwards',...more})
}
function draw(path:Element|null|undefined,ms:number,more:KeyframeAnimationOptions={},back=false){
  if(!path||calm())return
  const delay=Number(more.delay)||0
  path.setAttribute('pathLength','1')
  go(path,[{strokeDasharray:'1 1',strokeDashoffset:back?-1:1},{strokeDasharray:'1 1',strokeDashoffset:0}],ms,more)
  go(path,[{opacity:0},{opacity:1}],100,{delay})
  setTimeout(()=>path.removeAttribute('pathLength'),ms+delay+60)
}
const shift=(steps:number[][],k=1)=>steps.map(([x,y])=>({transform:`translate(${x*k}px, ${y*k}px)`}))
const turn=(steps:number[])=>steps.map(r=>({transform:`rotate(${r}deg)`}))
const part=(s:SVGSVGElement,name:string)=>s.querySelector('.'+name)
const parts=(s:SVGSVGElement,name:string)=>[...s.querySelectorAll('.'+name)]
const nudge=(steps:number[][],ms:number):Draw=>s=>go(s,shift(steps),ms)
const checkOnly:Draw=s=>draw(part(s,'ck')||s.lastElementChild,400)
const lid:Draw=s=>{
  go(part(s,'lid'),shift([[0,0],[0,-1.5],[0,0]]),500)
  go(part(s,'low'),shift([[0,0],[0,1],[0,0]]),500)
}
const hover:Partial<Record<IconName,Draw>>={
  Inbox:s=>draw(s.lastElementChild,400),CheckCircle:checkOnly,ClipboardDocumentCheck:checkOnly,
  InboxArrowDown:nudge([[0,0],[0,1.5],[0,0]],500),Language:s=>draw(s.lastElementChild,500),
  PaperClip:s=>draw(s.lastElementChild,1200,{},true),
  Check:s=>{draw(s.lastElementChild,400);go(s,[{transform:'scale(.5)'},{transform:'none'}],400)},
  Clock:s=>go(s.lastElementChild,turn([0,360]),600,{easing:'cubic-bezier(.4, 0, .2, 1)'}),
  ArrowPath:s=>go(s,turn([0,50,0]),600),Plus:s=>go(s,turn([0,90]),300),XMark:s=>go(s,turn([0,90]),300),
  Star:s=>go(s,[1,.9,1.2,1].map(k=>({transform:`scale(${k})`})),600),
  Cog6Tooth:s=>go(s,turn([0,180]),740,{easing:beat.pop.easing}),
  Envelope:s=>go(s,turn([0,-5,5,-3,3,0]),500),Bell:s=>go(s,turn([0,-10,10,-10,0]),800),
  MagnifyingGlass:(s,k)=>go(s,shift([[0,0],[0,-4],[-3,0],[0,0]],k),1000),
  ArrowDownTray:nudge([[0,0],[0,2],[0,0]],500),
  PencilSquare:s=>go(part(s,'pen'),[[-.5,0,0],[0,-1,1],[.2,1,-1],[-.5,0,0]].map(([r,x,y])=>({transform:`translate(${x}px, ${y}px) rotate(${r}deg)`})),600),
  PaperAirplane:s=>all('path:not(.f)',s).forEach(p=>go(p,[[0,1,0],[-1.8,.8,.25],[22.8,1,.5],[-27.3,1,.5],[0,1,1]]
    .map(([x,k,offset])=>({transform:`translateX(${x}px) scale(${k})`,offset})),1200)),
  Trash:lid,ArchiveBox:lid,
  BookOpen:s=>{
    const page=part(s,'pg') as SVGElement|null
    if(!page)return
    page.style.strokeWidth=1.6*s.clientWidth/24+'px'
    go(page,[{opacity:1,transform:'none',easing:'cubic-bezier(.45, 0, .8, .5)'},
      {opacity:1,transform:'translateY(-1.3px) scale(.02, 1.2)',offset:.44,easing:'cubic-bezier(.2, .5, .3, 1)'},
      {opacity:1,transform:'scale(-1, 1)'}],640,{easing:'linear'})
  },
  DocumentText:s=>parts(s,'ln').forEach((p,i)=>draw(p,400,{delay:i*100})),
  ArrowTopRightOnSquare:s=>go(part(s,'ar'),shift([[0,0],[2,-2],[0,0]]),500),
  CalendarDays:s=>parts(s,'dt').forEach((p,i)=>go(p,[1,.3,1].map(opacity=>({opacity})),400,{delay:i*100})),
  EllipsisHorizontal:s=>parts(s,'dt').forEach((p,i)=>go(p,[1,1.3,1].map(k=>({transform:`scale(${k})`})),400,{delay:i*50})),
  ArrowLeft:nudge([[0,0],[-3,0],[0,0]],400),ArrowRight:nudge([[0,0],[3,0],[0,0]],400),ArrowUturnLeft:nudge([[0,0],[-2.5,0],[0,0]],400),
  Square2Stack:s=>{
    go(part(s,'bk'),[{opacity:0,transform:'translate(-4px, -4px)'},{opacity:1,transform:'none'}],300,{easing:'ease-out'})
    go(part(s,'ft'),shift([[0,0],[1,1],[0,0]]),300)
  },
}
export function wake(root:Element){
  for(const svg of root.querySelectorAll<SVGSVGElement>('svg[data-ani]'))
    hover[svg.dataset.ani as IconName]?.(svg,svg.clientWidth/28)
}
/** One icon moves per button the pointer or keyboard enters. */
export function wakeOnHover(){
  let near:Element|null=null
  const over=(e:PointerEvent)=>{
    const button=(e.target as Element).closest?.('.tk button, .tk a, .tk label.tk-field')??null
    if(button===near)return
    near=button
    if(button&&e.pointerType!=='touch')wake(button)
  }
  const focus=(e:FocusEvent)=>{
    const el=e.target as Element
    if(el.matches?.('.tk button:focus-visible'))wake(el)
  }
  addEventListener('pointerover',over,{passive:true})
  addEventListener('focusin',focus)
  return ()=>{removeEventListener('pointerover',over);removeEventListener('focusin',focus)}
}
