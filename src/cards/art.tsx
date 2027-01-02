import {tr} from '../i18n.ts'

// Small drawings that each say one thing. Only the accent colour and greys, red when
// something costs more or went wrong. All of them read the numbers they are given.
export function Laptop(){
  return <svg className="tk-draw" width="82" height="78" viewBox="0 0 76 72" aria-hidden="true">
    <rect className="bk" width="76" height="72" rx="12"/><path d="M38 48V56M29 57H47" strokeWidth="2"/>
    <rect className="pa" x="14" y="14" width="48" height="35" rx="7"/><path className="ln" d="M14.8 23.5H61.2"/>
    <path className="off" strokeWidth="2.8" d="M20 19h.01M24.6 19h.01M29.2 19h.01"/>
    <rect x="22" y="30.5" width="32" height="11" rx="5.5" fill="var(--tk-chip)" stroke="none"/>
    <path stroke="var(--tk-dim)" strokeWidth="3.4" d="M29 36h.01M35 36h.01M41 36h.01M47 36h.01"/>
    <circle className="hole" cx="61" cy="48" r="10.5"/><circle className="dk" cx="61" cy="48" r="8.5"/>
    <path className="on" strokeWidth="1.7" d="M58.6 46.4A2.5 2.5 0 1 1 61.9 48.7C61.2 49 61 49.3 61 50M61 52.4V52.5"/>
  </svg>
}
export function Stage(){
  return <div className="tk-stage">
    <svg viewBox="0 0 318 34" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="tk-beam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--tk-beam)"/><stop offset="1" stopColor="var(--tk-beam)" stopOpacity="0"/></linearGradient></defs>
      <path d="M69 8Q159 -2 249 8L300 34H18Z" fill="url(#tk-beam)"/>
      <path d="M69 8Q159 -2 249 8" fill="none" stroke="var(--tk-main)" strokeWidth="3" strokeLinecap="round"/>
    </svg><span>{tr('Stage')}</span>
  </div>
}
export function Shop(){
  return <svg className="tk-draw" width="82" height="70" viewBox="0 0 82 70" aria-hidden="true">
    <rect className="pa" x="12" y="20" width="58" height="42" rx="5"/>
    <path d="M32 61.5V47h18V61.5M41 47V52M32 47L41 43L50 47" fill="var(--tk-chip)" strokeWidth="1.5"/>
    <path className="pa" d="M8 20L13 8H69L74 20A5.5 5.5 0 0 1 63 20A5.5 5.5 0 0 1 52 20A5.5 5.5 0 0 1 41 20A5.5 5.5 0 0 1 30 20A5.5 5.5 0 0 1 19 20A5.5 5.5 0 0 1 8 20Z"/>
    <path className="ln" d="M27 8L24.5 20M41 8V20M55 8L57.5 20"/>
  </svg>
}
/** The cross only when a charge failed. */
export function BankCard({failed}:{failed?:boolean}){
  return <svg className="tk-draw" width="82" height="62" viewBox="0 0 82 62" aria-hidden="true">
    <rect className="pa" x="5" y="8" width="66" height="44" rx="8"/><path d="M5.8 20H70.2" strokeWidth="6" strokeOpacity="0.24" strokeLinecap="butt"/>
    <path d="M13 42H24M28 42H33" strokeWidth="2"/>
    {failed&&<><circle className="hole" cx="68" cy="49" r="11"/><circle className="rd" cx="68" cy="49" r="8.8"/><path className="on" d="M65 46L71 52M71 46L65 52" strokeWidth="1.8"/></>}
  </svg>
}
export function Route(){
  return <svg className="tk-draw" height="44" viewBox="0 0 200 44" style={{flex:1,minWidth:0}} aria-hidden="true">
    <path className="dots" d="M6 36Q100 -14 194 36"/><circle className="bl" cx="6" cy="36" r="3.5"/>
    <circle className="bs" cx="194" cy="36" r="3.5" fill="var(--tk-card)" strokeWidth="2"/>
    <path className="bs" transform="translate(89 0) scale(0.92)" fill="var(--tk-slot)" strokeWidth="1.8"
      d="M6 12 3.269 3.125A59.769 59.769 0 0 1 21.485 12 59.768 59.768 0 0 1 3.27 20.875L5.999 12Zm0 0h7.5"/>
  </svg>
}
/** One side has signed. Yours is still a row of dots. */
export function Signed(){
  return <svg className="tk-draw" viewBox="0 0 110 26" aria-hidden="true">
    <path className="bs" strokeWidth="1.8" d="M3 17C7 8 12 2 14 5C16 9 7 18 11 19C15 19 18 8 22 8C25 8 20 18 24 18C27 18 29 10 32 10C34 10 32 16 35 16C38 16 40 5 44 3C47 2 41 15 45 15C48 15 49 10 52 10C54 10 54 13 56 13C59 13 61 10 65 11"/>
    <path className="dots" d="M73 13H108"/>
  </svg>
}
// 0 is the morning horizon, 1 the evening one.
export function SunArc({at}:{at:number}){
  const angle=Math.PI*(1-Math.min(1,Math.max(0,at)))
  return <svg className="tk-draw" width="40" height="24" viewBox="0 0 40 24" aria-hidden="true">
    <path className="off" d="M5 19A15 15 0 0 1 35 19" strokeWidth="1.5" strokeDasharray="0.1 3.6"/><path className="ln" d="M1 21H39"/>
    <circle className="sun" cx={(20+15*Math.cos(angle)).toFixed(1)} cy={(19-15*Math.sin(angle)).toFixed(1)} r="4"/>
  </svg>
}
// At most ten coins. What was added is red.
export function Coins({n,more=0}:{n:number,more?:number}){
  const h=4.4,rx=10.4,ry=3.3,total=n+more,height=Math.round((total*h+2*ry+1.4)*10)/10
  return <svg className="tk-draw" width="24" height={height} viewBox={`0 0 24 ${height}`} style={{strokeWidth:1.1}} aria-hidden="true">
    {Array.from({length:total},(_,i)=>{
      const y=height-.7-ry-(i+1)*h,red=i>=n
      const paint=red?{fill:'var(--tk-red-tint)',stroke:'var(--tk-red-ink)'}:{fill:'var(--tk-coin)'}
      const side=`M1.6 ${y.toFixed(1)}v${h}a${rx} ${ry} 0 0 0 ${2*rx} 0v-${h}`
      return <g key={i}>{red&&<path className="hole" d={side}/>}<path d={side} {...paint}/>
        <ellipse className="hole" cx="12" cy={y.toFixed(1)} rx={rx} ry={ry}/><ellipse cx="12" cy={y.toFixed(1)} rx={rx} ry={ry} {...paint}/></g>
    })}
  </svg>
}
export function coinStacks(before:number,after:number){
  // Seven coins at most on the taller side, never hiding a small increase.
  const unit=Math.max(before,after)/7
  const low=Math.max(1,Math.min(6,Math.round(Math.min(before,after)/unit)))
  return {low,more:Math.max(1,7-low)}
}
// Decorative. A real pass comes from the email, this one only marks where it goes.
const bars=(()=>{
  let x=0,out='',v=7
  for(let i=0;i<34;i++){
    v=(v*73+41)%101
    const w=1+v%3
    out+=`M${x} 0h${w}v40h-${w}z`
    x+=w+1+Math.floor(v/7)%2
  }
  return {d:out,width:x}
})()
export function Barcode(){
  return <svg className="tk-code" viewBox={`0 0 ${bars.width} 40`} preserveAspectRatio="none" aria-hidden="true"><path d={bars.d}/></svg>
}
export function MoonMark(){
  return <svg className="tk-draw" viewBox="0 0 20 20" aria-hidden="true"><path className="moon" d="M17.6 14.2A7.6 7.6 0 0 1 9.8 2.6 8.6 8.6 0 1 0 17.6 14.2Z"/></svg>
}
export function Album(){
  return <svg className="tk-draw" width="82" height="70" viewBox="0 0 82 70" aria-hidden="true">
    <g transform="rotate(-9 30 36)"><rect className="pa" x="8" y="14" width="46" height="40" rx="7"/></g>
    <g transform="rotate(7 52 34)"><rect className="pa" x="28" y="10" width="46" height="40" rx="7"/></g>
    <rect className="pa" x="17" y="17" width="48" height="42" rx="7"/>
    <path d="M22 51L33 38L41 46L48 39L60 51Z" fill="var(--tk-chip)" strokeWidth="1.5"/><circle className="sun" cx="51" cy="28" r="4"/>
  </svg>
}
export function Dial(){
  return <svg className="tk-draw" width="78" height="78" viewBox="0 0 78 78" aria-hidden="true">
    <circle className="bk" cx="39" cy="39" r="39"/><circle className="pa" cx="39" cy="39" r="28"/><path className="bt" d="M39 39V14A25 25 0 1 1 14 39Z"/>
    <path d="M39 14v4M64 39h-4M39 64v-4M14 39h4" className="off" strokeWidth="2"/><path className="bs" d="M39 39L21 39" strokeWidth="2.4"/>
    <path className="bs" d="M39 39V22" strokeWidth="2.4"/><circle className="bl" cx="39" cy="39" r="3"/>
  </svg>
}
/** The old door is crossed out, the new one has the pin. */
export function MapStrip({place,before,after}:{place:string,before:string,after:string}){
  return <svg className="tk-map tk-draw" viewBox="0 0 340 104" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <path stroke="var(--tk-raise)" strokeWidth="12" d="M-6 84H346M66 -6V110M286 -6V110M-6 20H346"/>
    <rect className="pa" x="92" y="34" width="168" height="38" rx="8"/><text x="176" y="57" textAnchor="middle">{place}</text>
    <circle cx="92" cy="53" r="6" fill="var(--tk-card)" className="off"/><path className="off" d="M89.5 50.5l5 5m0-5l-5 5" strokeWidth="1.6"/>
    <text x="80" y="57" textAnchor="end">{before}</text>
    <path className="bl" d="M260 62c-5-6-9-10-9-15a9 9 0 0 1 18 0c0 5-4 9-9 15Z"/><circle cx="260" cy="47" r="3.2" fill="var(--tk-on-pri)" stroke="none"/>
    <text className="is-on" x="275" y="51">{after}</text>
  </svg>
}
