/** The overlays on screen, bottom first. */
const open=()=>[...document.querySelectorAll<HTMLElement>('.tk-app > [data-over]')]
export const all=()=>open().map((el,i)=>({name:el.dataset.over!,z:Number(getComputedStyle(el).zIndex)||0,i})).sort((a,b)=>a.z-b.z||a.i-b.i).map(o=>o.name)
/** While a panel fades out it no longer takes keys. */
export const isLeaving=()=>open().some(el=>el.dataset.leaving==='on')
