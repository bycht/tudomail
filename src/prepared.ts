import type { Language } from './i18n.ts'
import type { Letter, Inbox } from './model.ts'
import { latestText } from './brief.ts'
import {linkPattern,selectActions,textValue,type MailAction} from './mailActions.ts'
import {hasSensitiveContent} from './localCodes.ts'
import {viewSource,type LiveView} from './live/program.ts'
import {canDesign} from './actionPolicy.ts'
import {doKinds,modelKinds,readDoubt,readSpec,replyKinds,useKinds,type CardKind,type CardSpec,type Doubt} from './cards/spec.ts'
import type {Tone} from './prefs.ts'

// A native card can combine multiple native pieces. Only the explicit
// designer response can carry a program.
export type PieceKind = 'choices' | 'checklist' | 'change' | 'copy' | 'fields' | 'comparison' | 'timeline' | 'deadline'
export type Piece = { type:PieceKind, label:string, items:{value:string,reply:string}[] }
export type PreparedCard = {
  action:'reply'|'complete'|'review'
  title:string
  lead?:string
  /** 1-based index in Letter.tools, 0 for the built-in action. Absent on older cards. */
  primary?:number
  detail:string
  draft:string
  blocks:Piece[]
  provisional?:true
  /** What to draw on the card. Absent on cards made before kinds existed. */
  spec?:CardSpec
  /** Shown instead of a card that could not be trusted. */
  doubt?:Doubt
}
type Earlier = {subject:string,text:string,sentAt:number,arrived?:number}
export type MailExcerpt = {subject:string,text:string,arrived?:number,sentAt?:number,lang?:Language,goal?:string,retryView?:true|'click'|'input',earlier?:Earlier[],subscription?:true,
  /** Names of matters that other mail belongs to, so the same matter keeps its name. */
  topics?:string[]
  /** What the reader says mail like this is about, and how drafts should sound. */
  as?:CardKind,tone?:Tone}
export type Insight={marks?:string[],topic?:string,topicLine?:string,points?:string[]}
export type Preparation = {card:PreparedCard|null,summary?:string,tools?:MailAction[],live?:LiveView,replaces?:number,highlight?:string}&Insight | {error:'invalid'|'offline'|'limit'|'login'|'disabled'|'cancelled'|'unavailable'|'slow'}
// One inference target. Older provider names are kept so existing connections
// can be displayed and explicitly replaced or disconnected without using them.
export const ASTRA_MODEL='gpt-6.3-astra'
export type APIProvider = 'openai'|'claude'|'compatible'
export type Provider = 'chatgpt'|APIProvider
export type APIInput={provider:APIProvider,key:string,base?:string,replace?:boolean,reuse?:boolean}
export type APISelection={models:string[],base:string,id:string}
export type APIResult=APISelection|{error:'focus'|'key'|'offline'|'endpoint'|'models'|'limit'|'cancelled'|'expired'}
export type Connection=({provider:'chatgpt',returning:boolean}|{provider:APIProvider,id:string,model:string})&{includeExisting:boolean,replace?:boolean,lang?:Language}
export type AccountState = {
  provider?:Provider
  account?:string
  model?:string
  base?:string
  since?:number
  returning?:string
  welcome?:boolean
  revokeWarning?:boolean
  error?:'denied'|'expired'|'login'|'scope'|'limit'|'storage'|'offline'|'connection'|'unconfirmed'|'unavailable'|'blocked'|'policy'|'catalog'|'legacy'
}

const secrets = /ワンタイム|暗証番号|パスワード|秘密鍵|リカバリーコード|口令|密[码碼]|密[钥鑰]|私[钥鑰]|助[记記][词詞]|(?:sign[ -]?in|security|login|verification|authentication|access|backup|confirm(?:ation)?|reset|recovery|one[ -]?time|2fa|mfa)[ -]?(?:codes?|pins?|links?|tokens?|passwords?)\b|\b(?:otp|passcode|password|one[ -]?time|api[ -]?key|private key|magic link|seed phrase|bearer\s+\S+)\b|(?:sk-|ghp_|github_pat_|xox[baprs]-)[\w-]{12,}|(?:\d[ -]?){13,19}\b/iu
function protectedInput(text:string){
  return hasSensitiveContent(text,secrets)
}
const hideContacts = (s:string) => s.replace(linkPattern,'[link]')
  .replace(/[^\s<>]+/g,word=>word.includes('@')?'[address]':word)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'')
  .trim()

// A mention of a password change in a newsletter is ordinary mail. Reserve
// local handling for codes and actual credential material.
const keyBlock=/-----BEGIN (?:\w+ )?PRIVATE KEY-----/iu
const credential=/(?:(?:sk-|ghp_|github_pat_|xox[baprs]-)[\w-]{12,}|\bbearer\s+\S{12,}|(?:password|api[ -]?key|密[码碼]|密[钥鑰]|パスワード)\s*(?::|：|=|is\b|[是为為])\s*(?!\[hidden\])\S{4,})/giu

// Build a fresh allowlisted payload on both sides of IPC. Never forward the Letter object.
export function excerpt(raw:unknown):MailExcerpt|undefined {
  if(!raw || typeof raw!=='object')return
  const {subject,text}=raw as MailExcerpt
  if(typeof text!=='string'||typeof subject!=='string'||subject.length>320||text.length>120_000)return
  const current=latestText(text)
  // Redact a long identifier in place instead of excluding the entire message.
  const mask=(s:string)=>hideContacts(s).replace(credential,'[hidden]').replace(/(?:\d[ -]?){12,18}\d\b/g,'[number]')
  const input={subject:mask(subject).slice(0,300),text:mask(current).slice(0,6000)}
  if(!input.text&&!input.subject||input.text==='[number]')return
  if(hasSensitiveContent(input.subject+'\n'+input.text,keyBlock))return
  return input
}

// Rebuild context at both ends of IPC. Reject the whole list if an index
// would shift. Historical links are never available as action targets.
export const earlierLimit=4
export function earlierExcerpt(raw:unknown):Earlier|undefined{
  const input=excerpt(raw)
  if(!input)return
  const {arrived}=raw as Earlier
  const sentAt=(raw as Letter).time??(raw as Earlier).sentAt
  if(!Number.isFinite(sentAt))return
  const shorten=(s:string,n:number)=>s.replace(/\[link\]/g,'…').replace(/\s+/g,' ').slice(0,n).trim()
  return {subject:shorten(input.subject,140),text:shorten(input.text,260),sentAt,
    ...(typeof arrived==='number'&&Number.isFinite(arrived)?{arrived}:{})}
}
export function earlierContext(raw:unknown,sentAt?:number,since=0){
  if(!Array.isArray(raw)||!raw.length||raw.length>earlierLimit||!sentAt)return
  const checked:Earlier[]=[]
  for(const item of raw){
    const data=earlierExcerpt(item)
    if(!data||data.sentAt>=sentAt||since&&(data.arrived??0)<since)return
    checked.push(data)
  }
  return checked
}
export function eligible(l:Letter,box:Inbox) {
  // Local classifications are instant fallbacks. An acknowledgement or a
  // subscription can still contain a task, so only a finished decision wins.
  return l.folder==='inbox'&&l.kind!=='otp'&&l.kind!=='action'&&!l.code&&!l.reviewed&&
    (!l.plan||l.plan.provisional===true)&&!l.live&&!l.result&&!l.later&&!box.drafts.some(d=>d.parent===l.id)&&!!excerpt(l)
}

// Only a deliberate request in the reader can add a goal. No state, prior
// programs, attachments, recipient lists or draft text go to the provider.
export function viewGoal(raw:unknown){
  if(typeof raw!=='string'||raw.length>600||protectedInput(raw))return
  const goal=hideContacts(raw)
  return goal&&goal===raw.trim()?goal:undefined
}

// The model names a kind and its facts. The app owns the picture, the controls and every effect.
const string={type:'string'},number={type:'number'}
const list={type:'array',items:string}
const oneOf=(...values:string[])=>({type:'string',enum:values})
const object=(properties:Record<string,object>)=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const rowSchema=object({label:string,value:string,note:string,at:string,amount:number,state:oneOf('','done','now','next'),options:list})
const specSchema=object({kind:oneOf('none',...modelKinds),due:string,mode:oneOf('','by','at','from'),part:string,start:string,end:string,place:string,before:string,
  amount:number,was:number,unit:string,every:oneOf('','month','year'),note:string,ref:string,rows:{type:'array',items:rowSchema},
  answers:{type:'array',items:object({label:string,text:string,original:string})},template:string,wire:string,link:{type:'integer'}})
export const cardSchema=object({summary:string,title:string,card:specSchema,doubt:object({why:oneOf('none','unsure','missing','mismatch','sum'),say:string,quotes:list}),
  marks:list,topic:string,topicLine:string,replaces:{type:'integer'},highlight:string,points:list})
export const viewSchema={type:'object',properties:{ui:string},required:['ui'],additionalProperties:false}
const invalid={error:'invalid'} as const
const clean=(v:unknown)=>textValue(v)
function listOf(value:unknown):string[]{
  return Array.isArray(value)?[...new Set(value.map(clean).filter(Boolean))]:[]
}

const brief=(value:unknown,limit:number)=>{const text=clean(value);return text.length<=limit?text:''}
/** A name for a matter. Never a number, an address or a whole sentence. */
export const topicName=(value:unknown)=>{const text=brief(value,24);return /\d{5,}|@|:\/\/|[{}<>]/.test(text)?'':text}
function readingOf(data:Record<string,unknown>,mail:MailExcerpt):Insight{
  const flat=mail.text.replace(/\s+/g,' ')
  const marks=listOf(data.marks).filter(m=>m.length>1&&m.length<=60&&flat.includes(m)&&!/\[(?:link|address|number|hidden)/.test(m)).slice(0,6)
  const topic=mail.subscription?'':topicName(data.topic),line=topic&&brief(data.topicLine,80),points=mail.subscription?listOf(data.points).filter(p=>p.length<=120).slice(0,3):[]
  return {...(marks.length?{marks}:{}),...(topic?{topic}:{}),...(line?{topicLine:line}:{}),...(points.length?{points}:{})}
}
const among=(kinds:readonly string[],kind:string)=>kinds.includes(kind)
/** The card the model asks for. Without the facts its picture needs, the email's own words are shown instead. */
function drawn(data:Record<string,unknown>,mail:MailExcerpt):Preparation{
  const raw=data.card as Record<string,unknown>,kind=raw.kind,summary=clean(data.summary),{replaces}=data
  if(kind!=='none'&&!modelKinds.includes(kind as CardKind))return invalid
  const context={...(summary?{summary}:{}),...readingOf(data,mail),
    ...(typeof replaces==='number'&&Number.isInteger(replaces)&&replaces>=1&&replaces<=(mail.earlier?.length||0)?{replaces}:{}),
    ...(mail.subscription&&typeof data.highlight==='string'?{highlight:clean(data.highlight)}:{})}
  const title=brief(data.title,80)||summary||clean(mail.subject)
  if(kind==='none'||!title)return {card:null,...context}
  const spec=readSpec(raw,mail.text.match(/\[link\]/g)?.length??0),cut=mail.text.length>=6000
  const doubt=readDoubt(data.doubt,mail.subject+'\n'+mail.text)??(spec?undefined:{why:cut?'long' as const:'unsure' as const})
  const action=among(replyKinds,kind as string)?'reply' as const:among([...doKinds,...useKinds],kind as string)?'complete' as const:'review' as const
  return {card:{action,title,detail:'',draft:'',blocks:[],...(spec?{spec}:{}),...(doubt?{doubt}:{})},...context}
}

// The automatic UI consumes plain data. Only a deliberate reader request
// enters the separate, sandboxed program path.
export function checkCard(raw:unknown,mail:MailExcerpt):Preparation {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return invalid
  if(mail.goal){
    const source=viewSource((raw as {ui?:unknown}).ui)
    return canDesign(mail,mail.goal)&&source&&Object.keys(raw).length===1?
      {card:null,live:{source,goal:mail.goal}}:invalid
  }
  const data=raw as Record<string,unknown>
  if(data.card&&typeof data.card==='object'&&!Array.isArray(data.card))return drawn(data,mail)
  // Cards from before kinds existed.
  const {action}=data
  if(action!=='reply'&&action!=='complete'&&action!=='review'&&action!=='none')return invalid
  const summary=clean(data.summary)
  const {tools,primary}=selectActions(data.tools,mail.text.match(/\[link\]/g)?.length??0,data.primary)
  const replaces=data.replaces
  const context={...(summary?{summary}:{}),...(tools.length?{tools}:{}),
    ...(typeof replaces==='number'&&Number.isInteger(replaces)&&replaces>=1&&replaces<=(mail.earlier?.length||0)?{replaces}:{}),
    ...(mail.subscription&&typeof data.highlight==='string'?{highlight:clean(data.highlight)}:{})}
  if(action==='none')return {card:null,...context}

  // An optional field cannot invalidate its siblings. Formatting a date,
  // translating a phrase or using a different word order is up to Astra.
  const title=clean(data.title)||summary||clean(mail.subject)
  if(!title)return {card:null,...context}
  const blocks:Piece[]=[]
  const displayed=new Set([title,summary])
  function add(type:PieceKind,values:string[],label='',template=''){
    if(!values.length)return
    blocks.push({type,label,items:values.map(value=>({
      value,reply:template.replace('{choice}',()=>value),
    }))})
    for(const value of values)displayed.add(value)
  }
  const due=clean(data.deadline)
  if(due)add('deadline',[due])
  const delta=listOf(data.change)
  if(delta.length===2)add('change',delta)
  const reference=clean(data.reference)
  if(reference)add('copy',[reference],'Reference')
  const choices=listOf(data.choices),fields=listOf(data.replyFields)
  const draft=textValue(data.draft,true)
  const select=action==='reply'&&choices.length>=2
  const form=action==='reply'&&!select&&fields.length>=2
  if(select){
    const valid=draft.split('{choice}').length===2&&!/[{}]/.test(draft.replace('{choice}',''))
    add('choices',choices,'Reply with a choice',valid?draft:'{choice}')
  }
  if(form)add('fields',fields)
  for(const kind of ['timeline','comparison'] as const){
    const values=listOf(data[kind])
    if(values.length>=2&&!values.every(v=>displayed.has(v)))add(kind,values)
  }
  add('checklist',listOf(data.checklist).filter(v=>!displayed.has(v)),'Checklist')
  const detail=listOf(data.facts).filter(v=>!displayed.has(v)).join(' · ')
  const reply=action==='reply'&&!select&&!form&&!draft.includes('{choice}')?draft:''
  const card:PreparedCard={action,title,detail,draft:reply,blocks}
  const lead=clean(data.lead)
  if(lead&&lead!==title)card.lead=lead
  if(data.primary!==undefined)card.primary=primary
  return {card,...context}
}
