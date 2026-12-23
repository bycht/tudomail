import type { Language } from './i18n.ts'
import type { Letter, Inbox } from './model.ts'

// The model supplies data for a card. Only the client owns interactions and destinations.
export type PieceKind = 'choices' | 'checklist' | 'change' | 'copy'
export type Piece = { type:PieceKind, label:string, items:{value:string,reply:string}[] }
export type PreparedCard = {
  action:'reply'|'complete'
  title:string
  detail:string
  draft:string
  blocks:Piece[]
}
export type MailExcerpt = {subject:string,text:string,arrived?:number,lang?:Language}
export type Preparation = {card:PreparedCard|null} | {error:'invalid'|'offline'|'limit'|'login'|'disabled'|'cancelled'|'unavailable'}
export type APIProvider = 'openai'|'claude'|'compatible'
export type Provider = 'chatgpt'|APIProvider
export const providerNames:Record<Provider,string>={
  chatgpt:'ChatGPT',openai:'OpenAI',claude:'Anthropic',compatible:'OpenAI-compatible',
}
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
  error?:'denied'|'expired'|'login'|'scope'|'limit'|'storage'|'offline'|'connection'|'unconfirmed'|'unavailable'
}

const secrets = /認証コード|確認コード|セキュリティコード|ワンタイム|暗証番号|パスワード|秘密鍵|ログインコード|認証番号|リカバリーコード|验证码|口令|验证代码|动态码|校验码|登录码|重置密码|密钥|助记词|(?:sign[ -]?in|security|login|verification|authentication|access|backup|confirm(?:ation)?|reset|recovery|one[ -]?time|2fa|mfa)[ -]?(?:codes?|pins?|links?|tokens?|passwords?)\b|\b(?:otp|passcode|password|one[ -]?time|api[ -]?key|private key|magic link|seed phrase|bearer\s+\S+)\b|(?:sk-|ghp_|github_pat_|xox[baprs]-)[\w-]{12,}|(?:\d[ -]?){13,19}\b/iu
const hideContacts = (s:string) => s.replace(/(?:https?:\/\/|www\.|mailto:)\S+/gi,'[link]')
  .replace(/[^\s<>]+/g,word=>word.includes('@')?'[address]':word)
  .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'')
  .trim()

// Build a fresh allowlisted payload on both sides of IPC. Never forward the Letter object.
export function excerpt(raw:unknown):MailExcerpt|undefined {
  if(!raw || typeof raw!=='object')return
  const {subject,text}=raw as MailExcerpt
  if(typeof text!=='string'||typeof subject!=='string'||subject.length>320||text.length>120_000)return
  const current=text.split(/(?:\n\s*>|\nOn .{0,160}wrote:|\n[- ]*Original Message[- ]*|\n发件人[:：]|\n差出人[:：]|\n-- \r?\n)/im,1)[0]
  const input={subject:hideContacts(subject).slice(0,300),text:hideContacts(current).slice(0,6000)}
  if(!input.text && !input.subject || secrets.test(subject+'\n'+current))return
  return input
}

export function eligible(l:Letter,box:Inbox) {
  return l.folder==='inbox' && (l.kind==='read'||l.kind==='reply') && !l.reviewed && !l.plan &&
    !l.result && !l.later && !l.code && !box.drafts.some(d=>d.parent===l.id) && !!excerpt(l)
}

const string={type:'string'}
const list={type:'array',items:string}
const fields={
  action:{type:'string',enum:['reply','complete','none']},title:string,facts:list,choices:list,
  checklist:list,change:list,reference:string,draft:string,
}
export const cardSchema={type:'object',properties:fields,required:Object.keys(fields),additionalProperties:false}
const defaults={facts:[],choices:[],checklist:[],change:[],reference:'',draft:''}
const invalid={error:'invalid'} as const
const compact=(s:string)=>s.trim().replace(/\s+/g,' ')

function plain(v:unknown,max:number):v is string {
  return typeof v==='string' && v.length<=max &&
    !/[\x00-\x1f\x7f\u200b-\u200f\u202a-\u202e\u2066-\u2069<>]|(?:\b\w+:\/\/|www\.|mailto:|javascript:|data:|@\w|\[(?:address|link)\])/i.test(v)
}
function strings(v:unknown,max:number,size:number):v is string[]{
  return Array.isArray(v)&&v.length<=max&&v.every(item=>plain(item,size))
}
// A quoted "1 PM" cannot be cut out of "11 PM". Words in unspaced languages
// can still be matched as written. A copy action additionally needs an identifier.
function quoted(source:string,value:string){
  if(!value)return false
  let at=source.indexOf(value)
  while(at>=0){
    const left=source[at-1]||'',right=source[at+value.length]||''
    if(!(/[a-z0-9]/i.test(left)&&/^[a-z0-9]/i.test(value))&&
      !(/[a-z0-9]/i.test(right)&&/[a-z0-9]$/i.test(value)))return true
    at=source.indexOf(value,at+1)
  }
  return false
}

function qualifyChoice(source:string,value:string) {
  if(!/^\d{1,2}(?::\d{2}|\s?[ap]m)/i.test(value))return value
  const at=source.indexOf(value)
  if(at<0||source.indexOf(value,at+1)>=0)return value
  // Keep "Tuesday at 9:30" together when several days are proposed.
  const day=source.slice(0,at).match(/\b(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)(?:\s+at)?\s+$/i)?.[0]
  return day?day+value:value
}

// Keep the complete identifier when a provider extracted only one segment.
function identifier(source:string,value:string) {
  if(!/^[\p{L}\p{N}][\p{L}\p{N} ._#/-]{0,63}$/u.test(value)||!/\d/.test(value)||!quoted(source,value))return
  const tokens=source.match(/[A-Z0-9]+(?:[-_/][A-Z0-9]+)+/gi)||[]
  const matches=new Set(tokens.filter(id=>id.split(/[-_/]/).includes(value)))
  if(!matches.size)return value
  if(matches.size===1){
    const [match]=matches
    if(match.length<=64)return match
  }
}

// The wire format has no recipients, URLs, component names or executable fields.
// Transform verified data into native controls once, before it leaves the main process.
export function checkCard(raw:unknown,mail:MailExcerpt):Preparation {
  if(!raw||typeof raw!=='object'||Array.isArray(raw)||Object.keys(raw).some(key=>!Object.hasOwn(fields,key)))return invalid
  const {action,title,facts,choices,checklist,change,reference,draft}={...defaults,...raw} as Record<string,unknown>
  if(!plain(title,110)||!plain(draft,500)||!plain(reference,64)||!strings(choices,5,60)||
    !strings(checklist,6,100)||!strings(facts,4,100)||!strings(change,6,100))return invalid
  if(change.length>2&&!change.every(value=>checklist.includes(value)))return invalid
  if(action==='none')return !title&&!reference&&!choices.length&&!checklist.length&&!facts.length&&!change.length?{card:null}:invalid
  if((action!=='reply'&&action!=='complete')||!title.trim())return invalid
  const source=compact(mail.subject+' '+mail.text)
  const numbers=new Set(source.match(/\d+/g))
  const grounded=(s:string)=>(s.match(/\d+/g)||[]).every(n=>numbers.has(n))
  if(!grounded(title)||/[{}]/.test(title))return invalid
  const verified=(items:string[])=>[...new Set(items.map(compact))].filter(v=>quoted(source,v))
  const blocks:Piece[]=[]
  const used:string[]=[]
  const add=(type:PieceKind,label:string,values:string[],template='')=>{
    blocks.push({type,label,items:values.map(value=>({value,reply:template.replace('{choice}',()=>value)}))})
    used.push(...values)
  }
  const different=(s:string)=>!used.some(v=>v.includes(s)||s.includes(v))
  const delta=verified(change)
  if(delta.length===2&&!delta.includes(mail.subject)&&delta.every(v=>quoted(compact(mail.text),v)))
    add('change','',delta)
  const code=identifier(source,reference)
  if(code)add('copy','Reference',[code])
  const options=verified(choices)
  const template=draft.trim()
  const alternative=/\b(?:or|choose|choice|which|prefer|pick|select|either|one of|options?)\b|选|或|还是|哪(?:个|天|一)|二者其一|どちら|いずれ|どれ|または|あるいは|もしくは|を選|から選/iu.test(source)
  const combined=!alternative&&options.length>1&&options.some((v,i)=>{
    const next=options[i+1]
    if(!next)return false
    const gap=source.slice(source.indexOf(v)+v.length,source.indexOf(next))
    return /^[\s,]*(?:and|&|plus|以及|和|与|及|、)\s*(?:(?:the|a|an|your|our)\s+)?$/i.test(gap)
  })
  const canChoose=action==='reply'&&alternative&&options.length>=2&&options.length===choices.length&&options.every(different)
  if(canChoose){
    // Each option becomes its own draft. Only the exact quoted value is substituted.
    const safe=grounded(template)&&template.includes('{choice}')&&!/[{}]/.test(template.replace('{choice}',''))
    add('choices','Reply with a choice',options.map(v=>qualifyChoice(source,v)),safe?template:'{choice}')
  }
  const remaining=verified(combined?[...checklist,...options]:checklist).filter(different)
  const isTime=(v:string)=>/^\d{1,2}(?::\d{2})?\s*(?:am|pm)$/i.test(v)
  const tasks=remaining.filter(v=>!isTime(v)&&!(code&&/^(?:booking |reservation |tracking )?(?:number|reference|id)$/i.test(v))).slice(0,6)
  if(tasks.length)add('checklist','Checklist',tasks)
  const detail=verified([...facts,...remaining.filter(isTime)]).filter(v=>different(v)&&!title.includes(v)&&v!==mail.subject)
    .reduce((line,v)=>{const next=line?line+' · '+v:v;return next.length>150?line:next},'')
  // An echoed subject with no grounded control or context gives the recipient nothing to do.
  if(action==='complete'&&!blocks.length&&!detail&&compact(title)===mail.subject)return invalid
  const reply=action==='reply'&&!choices.length&&grounded(template)&&!/[{}]/.test(template)?template:''
  return {card:{action,title:title.trim(),detail,draft:reply,blocks}}
}
