import {flushSync} from 'react-dom'
import {create} from 'zustand'
import {all,beat,calm,fade,flip,glide,play,rectOf,rise,roll,snapshot,toss,wake,wash,leave as vanish,type Snapshot} from './design/motion.ts'

// Changes go through here, so what stays on screen travels from where it was. The name says
// how the screen changes:
//   board[:delay]  cards close a gap         rows[:back]  lines close a gap
//   open:id        a card or line opens      home:id      back to the list
//   step:1|-1      next or previous letter   tab:1|-1     a neighbouring tab
//   view           another place             side[:back]  the list next to a letter
//   ''             nothing moves but selections and counts
export const stage=()=>typeof document==='undefined'?null:document.querySelector<HTMLElement>('.tk-app')
export const size=(w=innerWidth)=>w<640?'phone':w<900?'narrow':w<1200?'mid':'wide'
/** Cards on their way to Done. They are counted when they land. */
export const useStage=create<{air:number,width:'phone'|'narrow'|'mid'|'wide'}>(()=>({air:0,width:typeof innerWidth==='number'?size():'wide'}))
export const isPhone=()=>useStage.getState().width==='phone'

type Shot={was:Snapshot,page:number}
const scroller=(root:ParentNode)=>root.querySelector<HTMLElement>('[data-scroll]')
let kept=0
/** Where the list was before a letter covered it. */
export const keepScroll=()=>{const root=stage();kept=root?scroller(root)?.scrollTop??0:0}
export const forgetScroll=()=>{kept=0}

export function change(update:()=>void,how=''){
  const root=stage()
  if(!root){update();return}
  const shot:Shot={was:how?snapshot(root):new Map(),page:root.querySelector('.tk-page:not(.is-old) > .tk-scroll')?.scrollTop??0}
  flushSync(update)
  const now=stage()
  if(now)settle(now,how,shot)
}
const starts=(...names:string[])=>(key:string)=>names.some(n=>key.startsWith(n))
function settle(root:HTMLElement,how:string,{was,page}:Shot){
  glide(root)
  roll(root)
  const [kind,detail='']=how.split(/:(.*)/s)
  const back=detail==='back'?{enter:(_:string,el:HTMLElement)=>{fade(el,-24,0,beat.move,{delay:90})}}:{}
  const current=()=>root.querySelector('.tk-list-col [aria-current="true"]')
  switch(kind){
    case 'board':flip(root,was,{pick:starts('card-'),timing:beat.move,delay:Number(detail)||0,...back});break
    case 'rows':flip(root,was,{pick:starts('row-','paper-'),...back});break
    case 'side':flip(root,was,{pick:starts('side-'),...back});break
    case 'open':{
      const aside=root.querySelector<HTMLElement>('.tk-aside')
      if(aside){aside.style.overflow='visible';setTimeout(()=>{aside.style.overflow=''},620)}
      flip(root,was,{pick:key=>starts('card-','who-')(key)&&key!=='who-'+detail,timing:beat.page})
      const letter=root.querySelector('.tk-letter')
      fade(letter?.firstElementChild,28,0,beat.page)
      fade(root.querySelector('.tk-list-col > header'),0,0,beat.page)
      for(const el of all('.tk-list-col .tk-row-t, .tk-list-col .tk-group',root))fade(el,0,0,beat.page)
      for(const el of all('[data-deck], .tk-third, .tk-entry',root))fade(el,0,-14,beat.page,{delay:160})
      fade(root.querySelector('[data-f="points"]'),40,0,beat.page)
      const dock=root.querySelector('.tk-dock-card')
      if(dock)rise(dock,60,beat.page)
      current()?.scrollIntoView({block:'nearest'})
      break
    }
    case 'home':{
      const list=scroller(root)
      if(list&&kept)list.scrollTop=kept
      flip(root,was,{pick:starts('card-','who-'),timing:beat.page})
      for(const el of all('.tk-spot',root))if(el.dataset.f!=='card-'+detail)fade(el,0,0,beat.page)
      for(const el of all('.tk-wide .tk-row > b, .tk-wide .tk-row > p, .tk-wide .tk-row-end, .tk-wide .tk-group',root))fade(el,0,0,beat.page)
      break
    }
    case 'tab':fade(root.querySelector('[data-pane]'),26*(Number(detail)||1),0,beat.page);break
    case 'view':{
      const pane=root.querySelector('[data-pane]')
      fade(root.querySelector('.tk-head > h1'),0,6)
      const rows=pane?all('.tk-row, .tk-card, tr',pane):[]
      if(rows.length)wash(rows,12,18)
      else fade(pane,0,12)
      break
    }
    case 'step':{
      const d=Number(detail)||1
      const next=root.querySelector('.tk-page:not(.is-old)'),old=root.querySelector('.tk-page.is-old')
      const top=next?.querySelector('.tk-scroll'),gone=old?.querySelector('.tk-scroll')
      if(top)top.scrollTop=0
      if(gone)gone.scrollTop=page
      flip(root,was,{pick:starts('side-')})
      play(next,[{transform:`translateY(${44*d}px)`,opacity:0},{transform:'none',opacity:1}],beat.page)
      play(old,[{transform:'none',opacity:1},{transform:`translateY(${-44*d}px)`,opacity:0}],{duration:220,easing:'ease-out'},{fill:'forwards'})
      play(root.querySelector('.tk-aside > .tk-spot, .tk-dock-card'),
        [{transform:`translateY(${d>0?46:-30}px) scale(${d>0?.94:.98})`,opacity:d>0?.4:0},{transform:'none',opacity:1}],beat.page)
      fade(root.querySelector('[data-deck]'),0,-12,beat.page,{delay:90})
      fade(root.querySelector('[data-f="points"]'),0,20*d)
      current()?.scrollIntoView({block:'nearest',behavior:calm()?'auto':'smooth'})
    }
  }
}

// Where finished and postponed things go.
export type Goal='over'|'later'|'today'|'drafts'
function goalOf(goal:Goal){
  const root=stage()
  const el=(goal==='over'&&root?.querySelector('[data-at="over"]'))||root?.querySelector(`[data-nav="${goal==='over'?'done':goal}"]`)
  const r=el&&rectOf(el)
  return r?.w?{x:r.x+Math.min(r.w/2,60),y:r.y+r.h/2}:{x:innerWidth/2,y:-90}
}
/** Take a picture of a card now. The returned function sends it off after the change. */
export function lift(key:string,goal:Goal):()=>void{
  const root=stage(),el=root?.querySelector<HTMLElement>(`[data-f="${CSS.escape(key)}"]`)??root?.querySelector<HTMLElement>('.tk-dock-card')
  if(!root||!el||calm())return goal==='over'?bump:()=>{}
  const r=rectOf(el),copy=el.cloneNode(true) as HTMLElement
  copy.removeAttribute('data-f')
  for(const child of all('[data-f]',copy))child.removeAttribute('data-f')
  const shell=document.createElement('div')
  shell.className='tk-flying'
  shell.setAttribute('aria-hidden','true')
  Object.assign(shell.style,{position:'fixed',left:r.x+'px',top:r.y+'px',width:r.w+'px'})
  shell.append(copy)
  return ()=>{
    const host=stage()
    if(!host)return
    host.append(shell)
    if(goal==='over')useStage.setState(s=>({air:s.air+1}))
    const run=toss(shell,goalOf(goal))
    const end=()=>{
      shell.remove()
      if(goal!=='over')return
      useStage.setState(s=>({air:Math.max(0,s.air-1)}))
      const over=stage()
      if(over)roll(over)
      if(!over?.querySelector('[data-at="over"]'))bump()
    }
    if(run)run.onfinish=run.oncancel=end
    else end()
  }
}
/** A card comes back from where it went. */
export function dropBack(key:string,goal:Goal){
  const el=stage()?.querySelector<HTMLElement>(`[data-f="${CSS.escape(key)}"]`)
  if(!el||calm())return
  el.style.zIndex='40'
  const run=toss(el,goalOf(goal),true)
  const end=()=>{el.style.zIndex=''}
  if(run)run.onfinish=run.oncancel=end
  else end()
}
/** Done in the sidebar draws its own check when something goes in. */
export function bump(){
  const button=stage()?.querySelector('[data-nav="done"]')
  if(!button||calm())return
  wake(button)
  play(button.querySelector('.tk-i'),[{transform:'scale(1)'},{transform:'scale(1.18)',offset:.35},{transform:'scale(1)'}],beat.pop)
}

// Lines fold away first and are removed after. A visible tick turns green before it goes.
export function slip(ids:readonly string[],then:()=>void,ticked=false){
  const root=stage()
  const rows=root?all('.tk-wide .tk-row, .tk-list-col .tk-row',root).filter(r=>ids.includes(r.dataset.row!)):[]
  if(!rows.length||calm()){then();return}
  const ticks=ticked?rows.map(r=>r.querySelector<HTMLElement>('.is-tick')).filter((b):b is HTMLElement=>!!b&&b.offsetWidth>0&&Number(getComputedStyle(b).opacity)>.5):[]
  for(const b of ticks){
    b.getAnimations({subtree:true}).forEach(a=>a.finish())
    const on={background:'var(--tk-use)',color:'var(--tk-on-pri)'}
    play(b,[{...on,transform:'scale(.8)'},{...on,transform:'none'}],beat.pop,{fill:'forwards'})
  }
  const delay=ticks.length?110:0
  for(const r of rows){
    r.style.pointerEvents='none'
    play(r,[{opacity:1,transform:'none'},{opacity:0,transform:'translateX(-24px)'}],{duration:150,easing:'ease-in',delay},{fill:'forwards'})
  }
  setTimeout(()=>{
    then()
    for(const el of [...rows,...ticks])if(el.isConnected){
      el.getAnimations().forEach(a=>a.cancel())
      el.style.pointerEvents=''
    }
  },140+delay)
}
/** A pinned line is lifted for a moment while it travels. */
export function raise(id:string){
  const row=stage()?.querySelector(`.tk-row[data-row="${CSS.escape(id)}"]`)
  if(!row||calm())return
  const on={background:'var(--tk-card)',boxShadow:'var(--tk-s-lift)',zIndex:5}
  play(row,[on,{...on,offset:.6},{background:'transparent',boxShadow:'none',zIndex:5}],beat.move)
}
/** Play the way out of an overlay, then change what it covered. */
export async function closeOver(name:string,then:()=>void,how=''){
  const over=stage()?.querySelector<HTMLElement>(`[data-over="${name}"]`)
  if(over){
    // Nothing inside may act again while it leaves.
    over.dataset.leaving='on'
    for(const type of ['click','input','keydown'])over.addEventListener(type,e=>e.stopPropagation(),true)
    void vanish(over.querySelector('.tk-scrim'),[{opacity:1},{opacity:0}])
    await vanish(over.querySelector('[data-box]'))
  }
  change(then,how)
}
