// Clamp to a small glance when the pointer travels onto the wordmark.
export function lookAt(x:number,y:number,width:number,height:number){
  const clamp=(n:number)=>Math.max(-1,Math.min(1,n))
  return {x:1.45*clamp((x/width-.5)*2.35),y:.8*clamp((y/height-.32)*2)}
}

export function interact(svg:SVGSVGElement){
  const button=svg.closest('button')
  const face=svg.querySelector<SVGElement>('[data-n="face"]')
  if(!button||!face)return
  const reduced=window.matchMedia('(prefers-reduced-motion:reduce)')
  const controller=new AbortController()
  const events={signal:controller.signal}
  let frame=0
  const center=()=>{
    cancelAnimationFrame(frame)
    face.style.removeProperty('transform')
  }
  button.addEventListener('pointermove',event=>{
    if(event.pointerType!=='mouse'||reduced.matches)return
    cancelAnimationFrame(frame)
    frame=requestAnimationFrame(()=>{
      const box=svg.getBoundingClientRect()
      if(!box.width||!box.height)return
      const aim=lookAt(event.clientX-box.x,event.clientY-box.y,box.width,box.height)
      // The glance is expressed on a 32-unit grid, independent of the export size.
      const unit=svg.viewBox.baseVal.width/32
      face.style.transform=`translate(${aim.x*unit}px,${aim.y*unit}px)`
    })
  },events)
  button.addEventListener('pointerleave',center,events)
  button.addEventListener('pointercancel',center,events)
  reduced.addEventListener('change',center,events)
  return ()=>{controller.abort();center()}
}
