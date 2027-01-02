import PostalMime from 'postal-mime'
import {fileName} from './fileName.ts'
import {invitation} from './invitation.ts'
import {getCode,codeText,durationMs} from './localCodes.ts'
export {getCode} from './localCodes.ts'
import {routeMail,acknowledge,localPickup,explicitReply} from './route.ts'
import { Parser } from 'htmlparser2'
import { safeUrl, isAddress } from './model.ts'
import type { Letter, Kind } from './model.ts'
import { replyTargets } from './followUp.ts'
import { threadReferences, validMessageId } from './threadHeaders.ts'
import { latestText } from './brief.ts'
import { extractBody, type Reading } from './mailBody.ts'
import { betterCharset, garbled, recode, type Charset } from './charset.ts'

export interface Incoming {
  from?: string
  address?: string
  replyTo?: string
  subject?: string
  text: string
  time?: number
  listId?: string
  unsub?: string
  external?: string
  files?: string[]
  messageId?: string
}

const strip = (s:string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'').trim()
const tidy = (s:string) => strip(s).replace(/\s+/g,' ')

// No browser DOM, resource requests, scripts or tracking pixels when parsing HTML mail.
export function fromHtml(html: string) {
  const text: string[]=[]
  const links:{url:string,label:string}[]=[]
  let skip=0
  let a:{url:string,label:string}|undefined
  const ignore = new Set(['script','style','template','head','svg','object','iframe','noscript'])
  const block = new Set(['p','div','br','tr','h1','h2','h3','li','section'])
  const parser=new Parser({
    onopentag(tag,attr) {
      if (ignore.has(tag)) skip++
      if (skip) return
      if (block.has(tag)) text.push('\n')
      if (tag==='a' && attr.href) {
        const url=safeUrl(attr.href)
        if (url) { a={url,label:''}; links.push(a) }
      }
    },
    ontext(s) {
      if(skip) return
      text.push(s)
      if(a) a.label+=s
    },
    onclosetag(tag) {
      if (ignore.has(tag)) skip--
      if(skip) return
      if (block.has(tag)) text.push('\n')
      if(tag==='a') {
        if(a && !a.label.includes(a.url)) text.push(' '+a.url+' ')
        a=undefined
      }
    }
  })
  parser.end(html)
  return { text:text.join('').replace(/[^\S\n]+/g,' ').replace(/\n\s*\n/g,'\n\n').trim(),
    unsub:links.find(u=>/取消订阅|退订|配信停止|購読解除|登録解除|unsubscribe/i.test(u.label))?.url,
    external:links.find(u=>/申请|报名|领取|申請|申し込|応募|apply|claim/i.test(u.label))?.url }
}

function fingerprint(input:string) {
  let first=2166136261, second=0
  for(let i=0;i<input.length;i++) {
    first=Math.imul(first^input.charCodeAt(i),16777619)
    second=Math.imul(second+input.charCodeAt(i),31)
  }
  return 'local-'+(first>>>0).toString(36)+(second>>>0).toString(36)
}
const newsletter=/配信停止|配信解除|購読解除|メールマガジン|メルマガ|ニュースレター|取消订阅|退订|不再订阅|unsubscribe|newsletter|订阅周报|邮件订阅/i
const receipt=/已(?:经)?(?:成功)?(?:提交|受理|获批|通过|批准|拒绝|发放|到账|激活|开通|领取|用完|收到.{0,8}申请)|申请(?:成功|失败|结果|进度|回执|已结束)|(?:申请|额度).{0,10}(?:审核中|审批中|被拒|已截止|已过期)|application.{0,20}(?:submitted|received|approved|denied|pending|unsuccessful)|credits? (?:have been |were )?(?:added|granted|applied|used)/i
const noResponse=/返信(?:は|の必要は)?(?:不要|できません|必要ありません|ありません)|送信専用|返信しないで|请勿(?:直接)?回复|无须回复|无需回复|不(?:需要|必|用)回复|请不要(?:直接)?回复|do not reply|no (?:response|reply|action) (?:is )?(?:needed|required)/i
const amount=/(?:\d[\d,.]*\s*(?:美金|美元|元|[kKmM]?\s*tokens?|积分|额度|次|GB|credits?|USD)|[¥￥$€]\s*[\d,.]+)/i
const timeOrPlace=/会議室|場所|締切|期限|午[前後]|時半|時\d+分|截止|截至|之前|有效期|前(?:申请|提交|领取|回复)|(?:\d{1,2}月\d{1,2}日)|(?:[今明后]天|周[一二三四五六日天]|星期[一二三四五六日天]|下午|上午|晚上|\d{1,2}:\d{2})|会议室|地点|deadline|until|expires|before|tomorrow|today|\b(?:due|apply|submit|respond|reply) by\b|\b\d{1,2}\s?(?:am|pm)\b|\b(?:room|location)\b|(?:mon|tues|wednes|thurs|fri|satur|sun)day/i
function concise(s:string){
  return s.replace(/^(?:(?:hi|hello|hey)(?: [\p{L}'-]{1,30}){0,2}|你好|您好|大家好|各位好|早上好)[！!，,：:]\s*/iu,'').trim() || s
}
const offer=/(?:クレジット|ベータ版|無料体験).{0,25}(?:を申請|に申し込|に応募)|申请.{0,28}(?:额度|试用|资格|试点|内测|名额|福利)|(?:额度|试用|福利|名额|资格|内测|补贴).{0,30}(?:申请|领取|开放)|立即申请|claim (?:your|free)|apply.{0,32}(?:access|credits?|trial|beta)|(?:credits?|trial|beta).{0,30}apply now/i
const ask=/(?:ご(?:確認|返信|回答|連絡|検討)(?:を)?(?:お願い|いただ|ください|下さい)|お知らせください|いただけますか|お願いします|请(?:问|你|您|在|确认|回复|提供|查看|帮忙|查收后|尽快|于|安排|反馈|审核|告知|把|将|发|审阅)|请(?:今天|明天|后天|下周|周[一二三四五六日天]).{0,12}(?:回复|确认|提交|答复|发给)|是否|能否|方便|有空|可否|需要你|麻烦|期待.{0,7}回复|请回信|can you|would you|could you|please (?:reply|confirm|review|send|let me know)|let me know|[?？])/i
export function analyze(raw:Incoming, now=Date.now()):Letter {
  const text=strip(raw.text).slice(0,120_000)
  const subject=tidy(raw.subject||'').slice(0,320)
  const address=tidy(raw.address||'').slice(0,260)
  const from=tidy(raw.from||address.split('@')[0]||'Pasted message').slice(0,120)
  if (!text && !subject) throw new Error('No readable subject or message body found.')
  const clean=latestText(text)
  const full=subject+'\n'+clean
  const relevant=full.replace(/https?:\/\/\S+/gi,' ').slice(0,18_000)
  const code=getCode(full)
  const when=raw.time && Number.isFinite(new Date(raw.time).getTime())?raw.time:now
  const duration=code && durationMs(codeText(relevant))
  const expires=duration ? when+duration:undefined
  // Split English prose at sentence boundaries without breaking decimal amounts,
  // initials, common titles or abbreviations. Quoted replies have already been removed.
  const sentences=relevant.replace(/(?<!\b(?:Mr|Mrs|Dr|Ms|Prof|Sr|Jr|vs|e\.g|i\.e|[A-Z]))\.(?=\s+[A-Z])/g,'.\n')
    .match(/[^。！？!\n?]+[。！？!?]?/g)?.map(tidy).filter(Boolean) || []
  const requests=sentences.filter(s=>!noResponse.test(s)&&!/如有问题|如有疑问|any questions|^why/i.test(s)&&
    (explicitReply(s)||ask.test(s)&&!receipt.test(s)))
  const request=requests.find(s=>s!==subject && /[?？]$/.test(s)) || requests.find(s=>s!==subject) || requests[0]
  const offers=sentences.filter(s=>offer.test(s)&&!receipt.test(s))
  // Acknowledgements often repeat the old invitation in the subject.
  const isReceipt=receipt.test(subject)||sentences.slice(subject?1:0,subject?4:3).some(s=>receipt.test(s)&&/(申请|额度|application|credit)/i.test(s))
  const isOffer=offers.length>0&&!isReceipt
  const isNews=raw.listId || raw.unsub || newsletter.test(relevant)
  const candidate: Kind = code ? 'otp' : isOffer ? 'offer' : isNews ? 'newsletter' : request&&!noResponse.test(relevant) ? 'reply' : 'read'
  const route=routeMail({text,subject,kind:candidate})
  const pickup=!code&&!request&&!isOffer?localPickup(relevant):undefined
  const kind:Kind=pickup?'action':route==='quiet'?'read':route==='receipt'?'reply':candidate
  const line=kind==='reply'?request:kind==='offer'?
    offers.find(s=>amount.test(s))||offers.find(s=>s!==subject&&/申请|领取|claim|apply/i.test(s))||offers[0]:undefined
  const candidates=line?sentences.filter(s=>s!==line && s.length<=108 && !line.includes(s) && !noResponse.test(s) &&
    (timeOrPlace.test(s) || (kind==='offer' && !amount.test(line) && amount.test(s)))):[]
  const specificity=(s:string)=>
    Number(s!==subject)+2*Number(/会议室|地点|地点在|room|location/i.test(s))+
    2*Number(/\d{1,2}[:：]\d{2}|点钟?|上午|下午|截止|前提交|前申请|\d+\s*月\s*\d+\s*日|deadline|by (?:[A-Za-z]+ \d+|\d)|\b\d{1,2}\s?(?:am|pm)\b/i.test(s))+
    3*Number(kind==='offer'&&amount.test(s)&&!amount.test(line||''))
  const context=candidates.sort((a,b)=>specificity(b)-specificity(a))[0]
  const url=full.match(/https:\/\/[^\s<>"'，。）、！】]+/gi)?.map(s=>s.replace(/[.,;)>]+$/,'')) || []
  const link=kind==='newsletter' ? safeUrl(raw.unsub) || safeUrl(url.find(s=>/unsub|opt-out|退订/i.test(s))) :
    kind==='offer' ? safeUrl(raw.external)||safeUrl(url.find(s=>/apply|claim|trial|credit/i.test(s))) : undefined
  return {
    id:fingerprint(raw.messageId ? address+':'+raw.messageId : JSON.stringify([from,address,subject,text,raw.time,raw.listId,raw.unsub,raw.external,raw.files,raw.replyTo])),
    messageId:validMessageId(raw.messageId)?raw.messageId:undefined,
    from,...(!raw.from&&!address?{fallbackSender:true}:{}),address,subject:subject||tidy(text).slice(0,58)||'(No subject)',text,kind,
    action:line?concise(line).slice(0,148):undefined,extra:context?concise(context):undefined,
    ...(route==='receipt'?{plan:{action:'reply' as const,title:clean,detail:'',draft:acknowledge(clean),blocks:[],provisional:true as const},action:clean}:{}),
    ...(pickup?{plan:pickup,action:pickup.title}:{}),
    code,expires, link,listId:raw.listId?tidy(raw.listId).slice(0,400):undefined,files:raw.files, time:when,
    replyTo:raw.replyTo && isAddress(raw.replyTo)?raw.replyTo:undefined, folder:'inbox',
  }
}
export const parseLimits={maxHeadersSize:196608,maxNestingDepth:24,maxPartCount:120,maxRfc822NestingDepth:2}

// A body link is for a human only. A POST also needs a single, unambiguous
// pair of RFC 8058 headers. The desktop process verifies the signature later.
export function oneClickUrl(headers:{key:string,value:string}[]){
  const values=(key:string)=>headers.filter(h=>h.key===key).map(h=>h.value.trim())
  const list=values('list-unsubscribe'),post=values('list-unsubscribe-post')
  if(list.length!==1||post.length!==1||!/^List-Unsubscribe=One-Click$/i.test(post[0]))return
  const entries=list[0].split(/(?<=>)\s*,\s*(?=<)/)
  if(!entries.every(s=>/^<[a-z][a-z0-9+.-]*:[^<>\s\\]+>$/i.test(s)))return
  const web=entries.filter(s=>/^<https?:/i.test(s))
  if(web.length!==1||!/^<https:\/\//i.test(web[0]))return
  const url=safeUrl(web[0].slice(1,-1))
  if(!url||new URL(url).port||url.includes('#'))return
  const covered=values('dkim-signature').some(signature=>{
    const names=signature.match(/(?:^|;)\s*h\s*=\s*([^;]+)/i)?.[1].toLowerCase().split(':').map(s=>s.trim())
    return names?.includes('list-unsubscribe')&&names.includes('list-unsubscribe-post')
  })
  if(covered)return url
}

export function visibleAddresses(entries?:{address?:string}[]){
  return (entries||[]).flatMap(item=>item.address&&item.address.length<=254&&isAddress(item.address)?[item.address]:[]).slice(0,50).join(', ')
}
const wordsOf=(mail:{subject?:string,text?:string,html?:string})=>(mail.subject||'')+'\n'+(mail.text||fromHtml(mail.html||'').text)
// A charset the reader picked wins. Otherwise only mail that came out garbled is read again.
async function readMime(raw:ArrayBuffer|string,charset?:Charset){
  if(charset)return {mail:await PostalMime.parse(recode(raw,charset),parseLimits)}
  const mail=await PostalMime.parse(raw,parseLimits)
  if(!garbled(wordsOf(mail)))return {mail}
  const others=new Map<Charset,typeof mail>()
  for(const name of ['utf-8','gb18030','big5','shift_jis'] as const)
    try{others.set(name,await PostalMime.parse(recode(raw,name),parseLimits))}catch{/* not this one */}
  const better=betterCharset(name=>{const m=others.get(name);return m&&wordsOf(m)})
  return better?{mail:others.get(better)!}:{mail,lost:true}
}
const sealed=/^multipart\/encrypted\b/i,smime=/^application\/(?:x-)?pkcs7-mime\b/i
export type Again={charset?:Charset,roomy?:boolean}
export async function parseRaw(raw: ArrayBuffer|string,fallbackTime?:number,recipients?:string[],keepSource=false,sent=false,again:Again={}) {
  const {mail,lost}=await readMime(raw,again.charset)
  const header=(key:string)=>mail.headers.find(h=>h.key===key)?.value?.trim()
  const html=fromHtml(mail.html || '')
  const first=mail.from || mail.sender
  const replyTo=mail.replyTo?.[0]?.address
  if(recipients){
    for(const item of [...mail.to||[],...mail.cc||[]]){
      if(item.address&&item.address.length<=254&&isAddress(item.address))recipients.push(item.address)
      if(recipients.length===50)break
    }
  }
  const oneClick=oneClickUrl(mail.headers)
  const unsub=header('list-unsubscribe')?.match(/<(https:\/\/[^>]+)>/i)?.[1]||html.unsub
  const how:Reading={roomy:again.roomy},bodyHtml=extractBody(mail,how)
  const text=mail.text?.trim()||html.text,type=header('content-type')||''
  const letter=analyze({
    from:first?.name, address:first?.address, replyTo,subject:mail.subject||(!text&&(bodyHtml||mail.attachments.length)?'(No subject)':undefined), time:Date.parse(mail.date||'') || fallbackTime,
    text, messageId:mail.messageId, listId:header('list-id')?.match(/<([^>]+)>/)?.[1],
    unsub,
    external:html.external,
    files:mail.attachments.filter(a=>!a.related).slice(0,50).map(a=>(fileName(a)||'Unnamed attachment').slice(0,256)),
  })
  const sizes=mail.attachments.filter(a=>!a.related).slice(0,50).map(a=>typeof a.content==='string'?a.content.length:a.content.byteLength)
  if(sizes.length)letter.fileSizes=sizes
  letter.bodyHtml=bodyHtml??null
  const trouble=sealed.test(type)||smime.test(type)&&!/smime-type\s*=\s*"?signed-data/i.test(type)||/^-----BEGIN PGP MESSAGE-----/m.test(text)?'locked' as const:
    lost?'garbled' as const:how.heavy&&text?'heavy' as const:undefined
  if(trouble)letter.trouble=trouble
  const inline=mail.attachments.filter(a=>!a.related).slice(0,50).flatMap((a,i)=>
    a.mimeType.startsWith('image/')&&(a.disposition==='inline'||!!a.contentId&&a.disposition!=='attachment')?[i]:[])
  if(inline.length)letter.inlineFiles=inline
  if(sent||!recipients){
    letter.to=visibleAddresses(mail.to)
    letter.cc=visibleAddresses(mail.cc)||undefined
  }
  const refs=threadReferences(mail.headers)
  if(refs)letter.threadRefs=refs
  if(sent){
    if(/iphone|ipad|android|mobile/i.test(header('x-mailer')||header('user-agent')||''))letter.handheld=true
    return letter
  }
  const event=invitation(mail.attachments)
  if(event&&!letter.code){
    letter.invitation=event
    if(event.cancelled)letter.kind='read'
    else if(letter.kind==='read'&&event.rsvp)letter.kind='reply'
  }
  const targets=replyTargets(mail.headers)
  if(targets)letter.replyTargets=targets
  const url=oneClick||safeUrl(unsub)||(letter.kind==='newsletter'?letter.link:undefined)
  if(url){
    letter.unsubscribe={url,oneClick:!!oneClick}
    const recipient=mail.to?.length===1&&mail.to[0].address
    if(recipient&&isAddress(recipient)&&recipient.length<=254)letter.unsubscribe.recipient=recipient
    // Connected mail can be read again by UID. Only desktop imports without
    // a mailbox need to keep original MIME bytes for on-demand verification.
    if(keepSource&&oneClick)letter.unsubscribe.source=typeof raw==='string'?new TextEncoder().encode(raw):new Uint8Array(raw)
  }
  return letter
}
export async function parseFile(file:File,keepSource=false) {
  if (file.size > 8*1024*1024) throw new Error('Each message must be 8 MB or smaller.')
  if (!file.size) throw new Error('The file is empty.')
  if (/\.txt$/i.test(file.name)) return analyze({subject:file.name.replace(/\.txt$/i,''),text:await file.text()})
  if(!/\.eml$/i.test(file.name)) throw new Error('Choose an .eml or .txt file.')
  return parseRaw(await file.arrayBuffer(),undefined,undefined,keepSource)
}
