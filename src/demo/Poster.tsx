import type {ReactNode} from 'react'

// The three posters of the sample.
const lines=(fill:string)=><g fill={fill}><rect x="10" y="12" width="38" height="4"/><rect x="10" y="20" width="26" height="4"/><rect x="10" y="28" width="16" height="4"/></g>
const art:Record<string,ReactNode>={
  A:<><rect width="108" height="136" fill="#F4ECDD"/>{lines('#1C2B6B')}<circle cx="54" cy="84" r="28" fill="#E9582B"/><rect y="88" width="108" height="48" fill="#1C2B6B"/>
    <g fill="#E9582B"><rect x="34" y="94" width="40" height="3"/><rect x="40" y="102" width="28" height="3"/><rect x="45" y="110" width="18" height="3"/><rect x="49" y="118" width="10" height="3"/></g></>,
  B:<><rect width="108" height="136" fill="#FFFFFF"/><path d="M0 0H108V30L0 120Z" fill="#1F4BD1"/><path d="M26 98L46 82V136H26Z" fill="#FFC733"/><path d="M66 65L86 48V136H66Z" fill="#FFC733"/>{lines('#FFFFFF')}</>,
  C:<><rect width="108" height="136" fill="#FFFFFF"/>{lines('#111111')}{[21,43,65,87].flatMap(x=>[56,76,96,116].map(y=><circle key={x+'-'+y} cx={x} cy={y} r="8" fill={x===65&&y===76?'#E9582B':'#111111'}/>))}</>,
}
export const Poster=({name}:{name:string})=><svg viewBox="0 1 108 134.2" aria-hidden="true">{art[name]}</svg>
