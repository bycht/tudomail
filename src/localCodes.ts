// Use the same markers for local extraction, the AI boundary and generated
// controls. A label alone keeps a message local, even if extraction is ambiguous.
const verification=new RegExp([
  /認証コード|確認コード|セキュリティコード|ワンタイム(?:パスワード|コード)|ログインコード|認証番号/,
  /(?:[验驗][证證]|[认認][证證]|[动動][态態]|校[验驗]|登[录錄入]|安全|[确確][认認]|核[验驗]|一次性)(?:代)?[码碼]/,
  /(?:一次性|[动動][态態])(?:付款|交易|支付|登[录錄入])?(?:密[码碼]|口令)/,
  /\b(?:otp|passcode|one[ -]?time(?: payment)? (?:password|code|passcode|pin))\b/,
  /\b(?:verif(?:y|ication)|authentication|security|confirmation|sign[ -]?in|log[ -]?in|2fa|mfa)[ -]?(?:code|pin)\b/,
  /\b(?:use|enter) (?:(?:the|this|your) )?code\b(?=[^.!?\n]{0,56}\bto (?:sign[ -]?in|log[ -]?in|verify)\b)/,
  // A product name like Claude Code by itself must not block regular mail.
  /\b(?:chatgpt|openai|apple id|microsoft|google|claude|anthropic) code(?=\s*(?:is\s*)?[:#]?\s*\d{4,8}\b)/,
  /(?<=\b\d{4,8} is your )(?:chatgpt|openai|apple id|microsoft|google|claude|anthropic) code\b/,
].map(pattern=>pattern.source).join('|'),'iu')
export const hasPickupCode=/(?:取件|取[货貨]|自提|取餐|提[货貨])(?:[码碼]|密[码碼])|受け取り(?:コード|番号)|\bpick[ -]?up (?:code|pin)\b/iu

export function codeText(text:string){
  return text.normalize('NFKC').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u00ad\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g,'')
    .replace(/(?<=\p{Script=Han})[ \t]+(?=\p{Script=Han})/gu,'')
}
export function hasSensitiveContent(text:string,additional:RegExp){
  const normalized=codeText(text)
  return verification.test(normalized)||hasPickupCode.test(normalized)||additional.test(normalized)
}

// Two alternatives can share one label. Do not copy the first one by default.
export function anotherCodeFollows(suffix:string){
  const token=suffix.match(/^\s*(?:\/|、|or\b|或(?:者)?|または)\s*([a-z\d-]{3,18})(?![a-z\d-])/iu)?.[1]
  return !!token&&/\d/.test(token)
}

const otherNumber=/(?:注文番号|受付番号|電話番号|[订訂][单單](?:[编編])?[号號]?|工[单單][号號]|[编編][号號]|[热熱][线線]|[电電][话話]|尾[号號]|末[四4][位碼码]|卡[号號]|金[额額]|[账帳]款|ending(?: in)?|last (?:4|four)(?: digits)?|order(?: id| number)?|ticket|phone|usd|hkd|twd|[$¥￥€£])\s*(?:[为為是]|is)?\s*[:#]?\s*$/iu
const digits=/(?<![A-Za-z\d])((?:\d[ \t]){5}\d|\d{3}[- \t]\d{3}|\d{4,8})(?![A-Za-z\d]|\.\d|[ \t]*(?:分[钟鐘]|分|秒|年|月|日|小[时時]|時間|円|元|美元|hours?|minutes?|seconds?|[-/]\d{1,2}[-/]))/giu

export function getCode(input:string){
  const text=codeText(input).replace(/https?:\/\/\S+/gi,' ')
  if(!verification.test(text))return
  // Look at every nearby label. A subject may contain the first label and
  // the body can put a card suffix, date or order number before the actual code.
  const direct=new Set<string>(),nearby=new Set<string>()
  for(const key of text.matchAll(new RegExp(verification.source,'giu'))){
    const end=key.index+key[0].length
    const start=Math.max(0,key.index-52)
    const part=text.slice(start,end+52)
    if(/已[经經]?(?:[过過]期|失效|作[废廢])|\b(?:has|is) (?:already )?expired\b|有効期限切れ/iu.test(part))continue
    for(const match of part.matchAll(digits)){
      const pos=start+match.index,after=pos+match[0].length
      if((pos===start&&start>0)||(after===end+52&&after<text.length))continue
      if(otherNumber.test(text.slice(Math.max(0,pos-44),pos)))continue
      if(/(?:\d[- /])$/.test(text.slice(Math.max(0,pos-2),pos))||/^(?:[- /]\d)/.test(text.slice(after,after+2)))continue
      if(anotherCodeFollows(text.slice(after,after+36)))return
      const gap=(pos>=end?text.slice(end,pos):text.slice(after,key.index)).trim()
      const code=match[1].replace(/[- \t]/g,'')
      if(/^(?:[:=「【(\-]*\s*(?:[为為是は]|is(?: your)?|是您?的?|を入力)?\s*[:=「【(\-]*)$/iu.test(gap))direct.add(code)
      else if(!/[。!！?？]/.test(gap))nearby.add(code)
    }
  }
  const candidates=direct.size?direct:nearby
  return candidates.size===1?[...candidates][0]:undefined
}
/** How long a code is good for, as the email says it. */
export function durationMs(text:string){
  const candidates=text.matchAll(/(?<!\d)(\d{1,3})\s*(分[钟鐘]|小[时時]|秒[钟鐘]?|時間|分|mins?\b|minutes?\b|hours?\b|secs?\b|seconds?\b)/gi)
  for(const m of candidates){
    // A resend cooldown, course length or delivery estimate is not a lifetime.
    const before=text.slice(Math.max(0,m.index-48),m.index).trimEnd()
    const after=text.slice(m.index+m[0].length,m.index+m[0].length+28).trimStart()
    const prefix=/(?:有效(?:期|时间|時間)?|有効期限)(?:是|为|為|[:：]|は)?$|\b(?:valid(?: only)? for|expires? (?:in|after)|(?:enter|use|verify|submit) (?:this |your |the )?(?:code |otp )?within)(?: the next)?$/i
    const suffix=/^(?:(?:以?[内內]|間|之[内內])?\s*(?:有效|有効|使用|输入|輸入|(?:完成|[进進]行)?[验驗][证證]|填[写寫])|(?:[后後]|[内內])?(?:将|將|自动|自動)?(?:[过過]期|失效)|以?内に(?:入力|使用)|before (?:it |the code )?expires)/i
    if(!prefix.test(before)&&!suffix.test(after))continue
    const unit=/^(?:秒|sec)/i.test(m[2])?1000:/^(?:小[时時]|時間|hour)/i.test(m[2])?3600_000:60_000
    return Number(m[1])*unit
  }
}
/** The subject promises a code. */
export const aboutCode=(subject:string)=>verification.test(codeText(subject))
