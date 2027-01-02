import type {Letter} from '../model.ts'
import {momentOf,type CardSpec,type Row} from './spec.ts'
import {answerOptions} from './answers.ts'

// Cards prepared before kinds existed, and pickups found on this device, have blocks.
// Show them with the closest picture instead of asking a model again.
const views=new WeakMap<object,CardSpec|null>()
export function cardSpec(l:Letter):CardSpec|undefined{
  if(l.folder==='sent')return l.plan?.spec
  const plan=l.plan
  if(!plan)return l.added?{kind:'note'}:undefined
  if(plan.spec)return plan.spec
  if(plan.provisional&&l.kind!=='action'&&!l.added)return
  const known=views.get(plan)
  if(known!==undefined)return known||undefined
  const spec=convert(l)
  views.set(plan,spec||null)
  return spec
}
function convert(l:Letter):CardSpec|undefined{
  const plan=l.plan!
  const block=(type:string)=>plan.blocks.find(b=>b.type===type)?.items.map(i=>i.value)
  const copy=block('copy')
  const at=l.tools?.find(t=>t.at&&momentOf(t.at)!==undefined)
  const base={...(at?{due:at.at!,mode:at.type==='calendar'?'at' as const:'by' as const}:{})}
  if(copy?.length&&plan.action==='complete'&&!plan.draft&&!l.tools?.length)return {...base,kind:'parcel',ref:copy[0]}
  const change=block('change')
  const rows=(values:string[]):Row[]=>values.map(label=>({label}))
  const choices=plan.blocks.find(b=>b.type==='choices')
  if(choices&&choices.items.length>1)return {...base,kind:'slots',rows:rows(choices.items.map(i=>i.value)),
    answers:choices.items.map(i=>({label:i.value,text:i.reply||i.value}))}
  const fields=block('fields')
  if(fields&&fields.length>1)return {...base,kind:'form',rows:rows(fields)}
  const list=block('checklist')
  if(list?.length)return {...base,kind:'backup',rows:rows(list),...linkOf(l)}
  if(l.kind==='newsletter'&&!l.added)return
  return {...base,kind:'note',note:plan.lead||l.summary||change?.join(' → ')||plan.detail||undefined,
    ...(copy?.length?{ref:copy[0]}:{}),...linkOf(l),answers:answerOptions(l)}
}
/** The button the old card put in front, or the first link it offered. */
function linkOf(l:Letter){
  const main=l.tools?.[(l.plan?.primary||1)-1],link=(main?.type==='open'?main:l.tools?.find(t=>t.type==='open'))?.link
  return link?{link}:{}
}
