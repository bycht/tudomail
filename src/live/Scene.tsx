import {createElement,type ReactNode,type ChangeEvent} from 'react'
import {nodeText,type ViewNode,type ParsedView} from './markup.ts'
import type {ChangeSet} from './session.ts'
import type {ViewEvent} from './program.ts'

type Events={values:ChangeSet,edit:(change:ViewEvent)=>void}
type Field=HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement
const isTrue=(raw?:string)=>raw!==undefined&&raw!=='false'
const listHas=(node:ViewNode,state:unknown)=>state!==undefined&&node.tag==='option'&&node.props.value===state

function element(node:ViewNode|string,index:number,events:Events,label=''):ReactNode{
  if(typeof node==='string')return node
  const {tag,style,props}=node
  const {name,value,type,checked,selected,disabled,readonly,maxlength,rows,placeholder,min,max,step,...attrs}=props
  const key=name?tag+'-'+name+'-'+(type==='radio'||tag==='button'?value||index:''):index
  const common={...attrs,key,style}
  const children=()=>node.children.map((child,i)=>element(child,i,events,tag==='label'?nodeText(node).trim():label))
  const bounded={min,max,step}
  if(tag==='br'||tag==='hr')return createElement(tag,common)
  if(tag==='button')return createElement(tag,{...common,type:'button',disabled:isTrue(disabled),
    onClick:()=>events.edit({name,type:'click',value:value??''})},children())
  if(tag==='option')return createElement('option',{...common,value,disabled:isTrue(disabled)},nodeText(node))
  if(tag==='input'||tag==='textarea'||tag==='select'){
    const changing=events.values.get(name)
    const edit=({currentTarget:field}:ChangeEvent<Field>)=>{
      const next=type==='checkbox'?(field as HTMLInputElement).checked:field.value
      events.edit({name,type:'input',value:next})
    }
    const binding={...common,'data-field':name,disabled:isTrue(disabled),onChange:edit,
      'aria-label':props['aria-label']||label||placeholder||props.title||name}
    if(tag==='select'){
      const options=node.children.filter((c):c is ViewNode=>typeof c!=='string'&&c.tag==='option')
      const initial=options.find(child=>listHas(child,value)||isTrue(child.props.selected))||options[0]
      return createElement(tag,{...binding,value:changing??value??(initial&&(initial.props.value??nodeText(initial)))??''},
        options.map((c,i)=>element(c,i,events)))
    }
    const input={...binding,readOnly:isTrue(readonly),placeholder,maxLength:Math.max(1,Math.min(6000,Number(maxlength)||6000))}
    if(tag==='textarea')return createElement(tag,{...input,rows:Math.max(1,Math.min(12,Number(rows)||3)),value:changing??nodeText(node)})
    if(type==='checkbox'||type==='radio')return createElement(tag,{...input,type,value,
      checked:changing===undefined?isTrue(checked):type==='radio'?changing===value:changing===true})
    return createElement(tag,{...input,...bounded,type:type||'text',value:changing??value??''})
  }
  if(tag==='progress'||tag==='meter')return createElement(tag,{...common,min,max,value},children())
  const nested=children()
  // Keep table semantics even when the model omitted a tbody.
  if(tag==='table'&&node.children.some(c=>typeof c!=='string'&&c.tag==='tr')){
    const rows=nested.filter((_,i)=>typeof node.children[i]!=='string'&&node.children[i].tag==='tr')
    const other=nested.filter((_,i)=>typeof node.children[i]!=='string'&&node.children[i].tag!=='tr')
    return createElement(tag,common,other,createElement('tbody',{},rows))
  }
  return createElement(tag,common,nested)
}

export function Scene({tree,...events}:{tree:ParsedView}&Events){
  return <div className="live-scene">{tree.nodes.map((child,i)=>element(child,i,events))}</div>
}
