import clsx from 'clsx'
import {icons,solids,type IconName,type SolidName} from './iconPaths.ts'
export type {IconName,SolidName} from './iconPaths.ts'

// Strokes come from Heroicons. lit draws the closed shape of the same icon faintly underneath.
// data-ani lets design/motion.ts play the matching hover motion for the button around it.
export function Icon({name,size,lit,className,solid}:{name:IconName,size?:12|14|18|20|22,lit?:boolean,className?:string,solid?:boolean}){
  const {parts,fill}=icons[name] as {parts:[string,string][],fill?:string}
  return <svg className={clsx('tk-i',size&&'is-'+size,solid&&'is-solid',className)} data-ani={name} viewBox="0 0 24 24" aria-hidden="true">
    {lit&&fill&&<path className="f" d={fill}/>}
    {parts.map(([part,d],i)=><path key={i} className={part||undefined} d={d}/>)}
  </svg>
}
export function Solid({name}:{name:SolidName}){
  return <svg viewBox="0 0 16 16" aria-hidden="true"><path fillRule="evenodd" clipRule="evenodd" d={solids[name]}/></svg>
}
