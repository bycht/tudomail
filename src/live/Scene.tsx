import {createElement,type ChangeEvent,type CSSProperties,type ReactNode} from 'react'
import clsx from 'clsx'
import {Icon} from '../design/icons.tsx'
import {nodeText,type ViewNode,type ParsedView} from './markup.ts'
import type {ChangeSet} from './session.ts'
import type {ViewEvent} from './program.ts'

// A made tool has the looks of the app: its plain elements are dressed as the controls used everywhere else.
type Events={values:ChangeSet,edit:(change:ViewEvent)=>void}
type Field=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement
const isTrue=(raw?:string)=>raw!==undefined&&raw!=='false'
const listHas=(node:ViewNode,state:unknown)=>state!==undefined&&node.tag==='option'&&node.props.value===state
const looks:Record<string,string>={'lv-scale':'tk-scale','lv-amount':'tk-amt','lv-unit':'tk-unit','lv-cells':'tk-cells'}
const dressed=(name?:string)=>name?.split(' ').map(c=>looks[c]||c).join(' ')

function element(node:ViewNode|string,index:number,events:Events,label=''):ReactNode{
  if(typeof node==='string')return node
  const {tag,style,props}=node
  const {name,value,type,checked,selected,disabled,readonly,maxlength,rows,placeholder,min,max,step,className:given,...attrs}=props
  const key=name?tag+'-'+name+'-'+(type==='radio'||tag==='button'?value||index:''):index,className=dressed(given)
  const common={...attrs,key,style,className}
  const children=()=>node.children.map((child,i)=>element(child,i,events,tag==='label'?nodeText(node).trim():label))
  if(tag==='br'||tag==='hr')return createElement(tag,common)
  if(tag==='button')return <button {...attrs} key={key} type="button" style={style} className={clsx('tk-btn is-s',/lv-primary/.test(given||'')&&'is-pri',props['aria-pressed']==='true'&&'is-on')} disabled={isTrue(disabled)}
    onClick={()=>events.edit({name,type:'click',value:value??''})}><span>{children()}</span></button>
  if(tag==='option')return createElement('option',{...common,value,disabled:isTrue(disabled)},nodeText(node))
  if(tag==='input'||tag==='textarea'||tag==='select'){
    const changing=events.values.get(name)
    const edit=({currentTarget:field}:ChangeEvent<Field>)=>{
      const next=type==='checkbox'?(field as HTMLInputElement).checked:field.value
      events.edit({name,type:'input',value:next})
    }
    const binding={...attrs,style,'data-field':name,disabled:isTrue(disabled),onChange:edit,
      'aria-label':props['aria-label']||label||placeholder||props.title||name}
    if(tag==='select'){
      const options=node.children.filter((c):c is ViewNode=>typeof c!=='string'&&c.tag==='option')
      const initial=options.find(child=>listHas(child,value)||isTrue(child.props.selected))||options[0]
      return <span key={key} className="tk-field is-pick"><select {...binding} value={String(changing??value??(initial&&(initial.props.value??nodeText(initial)))??'')}>{options.map((c,i)=>element(c,i,events))}</select><Icon name="ChevronDown" size={14}/></span>
    }
    const input={...binding,readOnly:isTrue(readonly),placeholder,maxLength:Math.max(1,Math.min(6000,Number(maxlength)||6000))}
    if(tag==='textarea')return <span key={key} className="tk-field is-note"><textarea {...input} rows={Math.max(1,Math.min(12,Number(rows)||3))} value={String(changing??nodeText(node))}/></span>
    if(type==='checkbox'||type==='radio')return <input {...input} key={key} type={type} value={value} className="tk-box" checked={changing===undefined?isTrue(checked):type==='radio'?changing===value:changing===true}/>
    const shown=String(changing??value??'')
    if(type==='range'){
      const low=Number(min??0),high=Number(max??100),at=high>low?Math.min(1,Math.max(0,(Number(shown)-low)/(high-low))):0
      return <input {...input} {...{min,max,step}} key={key} type="range" value={shown} className="tk-range" style={{...style,'--v':at*100+'%'} as CSSProperties}/>
    }
    return <span key={key} className="tk-field"><input {...input} {...{min,max,step}} type={type||'text'} value={shown}/></span>
  }
  if(tag==='progress'||tag==='meter')return createElement(tag,{...common,min,max,value},children())
  if(tag==='dl')return createElement(tag,{...common,className:clsx(className,'tk-cells')},children())
  const nested=children()
  // Keep table semantics even when the model omitted a tbody.
  if(tag==='table'&&node.children.some(c=>typeof c!=='string'&&c.tag==='tr')){
    const rows=nested.filter((_,i)=>typeof node.children[i]!=='string'&&(node.children[i] as ViewNode).tag==='tr')
    const other=nested.filter((_,i)=>typeof node.children[i]!=='string'&&(node.children[i] as ViewNode).tag!=='tr')
    return createElement(tag,common,other,createElement('tbody',{},rows))
  }
  return createElement(tag,common,nested)
}
export function Scene({tree,...events}:{tree:ParsedView}&Events){
  return <div className="tk-tool">{tree.nodes.map((child,i)=>element(child,i,events))}</div>
}
