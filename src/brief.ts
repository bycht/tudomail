import { inBriefing,sourceKey, type Letter, type Task } from './model.ts'

// Summaries are derived views. Preserve the unabridged text for the reader,
// quoted replies, search and exports. No extra network request for a briefing.
export function latestText(text:string){
  return text.split(/(?:^|\n)[ \t]*(?:>|On [^\n]{0,200}wrote:|(?:-[- ]*)?(?:Original Message|Forwarded message|原始邮件|转发邮件)[- ]*|(?:发件人|差出人)[:：]|\d{4}年[^\n]{0,120}写道[:：]|-- \r?$)/im,1)[0].trim()
}
const clean=(v:string)=>v.replace(/\s+/g,' ').trim()
const footer=/^(?:[©®]|all rights reserved|copyright\b|manage (?:your )?(?:preferences|subscription)|view (?:this (?:email|newsletter) )?in (?:your )?browser|read more\b|unsubscribe\b|you(?:’|')?re receiving|you (?:are receiving|received this|can unsubscribe)|if you (?:would like to unsubscribe|no longer|have any questions)|follow us\b|sent (?:to|from)\b|best (?:wishes|regards)|regards\b|thanks(?: again)?[!.,，。 ]*$|sincerely|点击(?:此处)?(?:退订|取消订阅)|可在邮件偏好|如(?:果)?(?:有疑问|需退订|不想|您不想)|取消订阅|退订|在浏览器|查看原文|阅读(?:更多|原文)|关注我们|版权所有|祝好|此致|谢谢[!！。 ]*$|配信停止|購読解除|メール設定から|よろしくお願い)/i
const filler=/^(?:thank you (?:for|so much)|thanks for |we(?:'|’)re (?:excited|happy|pleased) to (?:share|announce)|hope (?:all|you)|i hope |欢迎(?:收看|阅读|订阅|来到)|感谢(?:您|你|大家)|很高兴|大家好|本期导读|今週も|いつもお世話|お疲れ様|こんにちは|ご利用ありがとう)/i
const decision=/(?:已(?:经|确认|通过|完成|批准|取消|发放|上线|开通|退款|支付|收到|更新|变更)|获批|失败|延[期迟]|改[为到至]|变更|退回|未通过|截止|到期|生效|上线|发布|新增|推出|开放|支持|修复|提供|调整|上线|确认|提交|反馈|回复|评审|集合|要带|携带|需(?:要|在)|能否|请于|请在|締切|変更|公開|更新|確認|日時|までに|\b(?:approved|declined|confirmed|failed|completed|ready|returned|cancelled|canceled|postponed|moved|changed|instead of|due|deadline|by|expires?|released|available|added|now|launch(?:ed)?|introducing|new|updated|shipped|published|reply|send|submit|confirm|bring|meet|review|payment|refund(?:ed)?)\b)/i
const detail=/(?:\d{1,2}[:：]\d{2}|\d+\s*(?:月|天|日|时|点|万|元|美元|分|%|am\b|pm\b)|周[一二三四五六日天]|[今明后]天|[¥￥$€]\s*\d|\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|today|room|gate|platform)\b)/i
const request=/[?？]|请(?:在|于|确认|你|您|回复|提交|明天|今天|周|下周|本周)|能否|麻烦|ください|お願い|\b(?:please|can you|could you|let me know)\b/i
const outcome=/审核中|待审核|待审批|未(?:通过|获批|生效|完成)|预计|工作日|还需|前提|仅限|取消|失败|拒绝|退款|未能|改到|已改|延迟|延期|到期|退回|无需|申請中|却下|変更|中止|不要|\b(?:only if|unless|pending|denied|not (?:yet |been )?approved|failed|paid|refunded|no (?:upgrade|payment|charge)|expires|instead of|moved|postponed|cancelled|canceled|declined)\b/i
const lead=/^(?:(?:hi|hello|dear|hey)(?: [\p{L}'-]{1,25}){0,2}|(?:[\p{L}]{1,15}[，,、 ]+|[\u3400-\u9fff]{1,4})?(?:你好|您好|大家好|各位好|早上好|下午好)|こんにちは)[！!，,：:、。.\s]+/iu
function condense(value:string){
  return clean(value)
    .replace(/^[-•·*#|—\s]+/u,'')
    .replace(lead,'')
    .replace(/^(?:想跟你(?:同步|分享|说)(?:一下)?|特此通知|温馨提醒|根据最新安排|我们(?:非常)?高兴地(?:宣布|通知您)|本期(?:我们)?(?:将)?(?:为你|为您)?(?:介绍|分享)|这里有一条(?:重要)?消息|为(?:了)?(?:进一步)?(?:优化|提升)(?:您|你)的(?:使用)?体验)[，,：:\s]*/,'')
    .replace(/^(?:we(?:'re|’re| are) (?:excited|happy|pleased|delighted) to (?:share|announce)(?: that)?|(?:just )?a (?:quick |friendly )?reminder(?: that)?|we wanted to let you know(?: that)?|please note(?: that)?)[,:\s]+/i,'')
    .replace(/^(?:我们)?(?:已经|已)收到了?(?:您|你)(?:提交)?的(申请|反馈|请求|材料)/,'$1已收到')
    .replace(/^我们(?:临时)?把(.{1,24}?)(?:的时间)?从(.{1,30}?)(?:改|挪|调)到(?:了)?/,'$1从$2改到')
    .replace(/^(?:由于(?:项目)?(?:时间|排期|日程)紧张，)?(?:麻烦|请)(?:你|您)(?=(?:在|明天|今天|周|下周|本周))/,'请')
    .replace(/^请问(?:您|你)(?=(?:在|明天|今天|周|下周|本周))/,'')
    .replace(/^(?:我们会|我们将会|我们将)在(.{1,20}?(?:个工作日|天|小时))内通知(?:您|你)/,'$1内通知')
    .replace(/^(?:您|你)的(申请|订单|退款|账号|账户|项目)(?=已|仍|尚|未|处于)/,'$1')
    .replace(/，(?:谢谢|多谢|感谢配合)[！!。]?$/,'。')
    .replace(/(?:[,，|·\s]+(?:点击这里|查看详情|了解更多|阅读原文|退订|取消订阅|unsubscribe|read more|learn more|配信停止))[\s.。]*$/i,'').trim()
}
function shorten(value:string,limit:number){
  if(value.length<=limit)return value
  const part=Array.from(value).slice(0,limit-1).join('')
  const stop=Math.max(...['。','，','、',', ',' · ',' '].map(token=>part.lastIndexOf(token)))
  return (stop>limit*.58?part.slice(0,stop):part).trimEnd()+'…'
}
export function cardCopy(l:Letter){
  const authored=l.plan||l.summary||l.stamp||l.reviewed==='manual'
  const title=authored?l.action||l.subject:shorten(l.action&&condense(l.action)||l.subject,100)
  const detail=l.extra&&(authored?l.extra:condense(l.extra))
  let summary=l.summary
  if(!summary&&!l.stamp){
    const text=summaryOf(l)
    // Older AI cards can have a task and facts but no synopsis. Fill only
    // missing context, never repeat the question or dates as another row.
    const context=text.split(/(?<=[。！？!?])\s*|(?<=\.)\s+| · /u)
      .filter(sentence=>sentence!==title&&sentence!==detail).join(' ').replace(/([。！？]) /g,'$1')
    if(context&&context!==l.subject&&!title.includes(context)&&!detail?.includes(context))summary=context
  }
  return {title,summary:summary!==title?summary:undefined,detail:detail&&detail!==l.subject&&!title.includes(detail)&&!summary?.includes(detail)?detail:undefined}
}
// The front has one supporting thought. Keep the full summary, facts and
// structured pieces for the reader, including for cards saved before lead.
export function todayCopy(l:Letter){
  const {title,summary,detail}=cardCopy(l)
  const due=l.plan?.blocks.find(b=>b.type==='deadline')?.items[0]?.value
  const text=[l.plan?.lead,summary,due,detail].find(line=>line&&line!==title)
  return {title,text}
}
function facts(l:Letter){
  const input=latestText(l.text.slice(0,18000))
    .replace(/(?:https?:\/\/|www\.)[^\s，。！？、）]+/gi,' ')
    .replace(/(?:^|\n)[ \t]*(?:[-=*_]{3,}|[A-Za-z0-9+/=]{80,})[ \t]*(?=\n|$)/g,'\n')
    .replace(/(?<!\b(?:Mr|Mrs|Dr|Ms|Prof|Sr|Jr|vs|e\.g|i\.e|[A-Z]))\.(?=\s+[A-Z])/g,'.\n')
  const candidates=input.split(/[\r\n]+|(?<=[。！？!?])\s*/u).map(condense).filter(Boolean).slice(0,100)
  const subject=clean(l.subject)
  const scored=candidates.map((value,i)=>{
    const signal=decision.test(value), specific=detail.test(value)
    let score=Number(signal)*4+Number(specific)*4+Number(request.test(value)&&l.kind==='reply')*5+Number(outcome.test(value))*6
    if(/(?:从|由|\bfrom\b)\s*[\d.$¥￥,]+%?.{0,16}?(?:到|至|为|\bto\b)\s*[\d.$¥￥,]+%?/i.test(value))score+=6
    if(l.kind==='newsletter'&&/\b(?:new|launch|report|limit|quota)|更新|功能|本周|版本|同步|上线|改进|支持|发布|新機能/i.test(value))score+=3
    if(value.length>8&&value.length<=128)score+=2
    if(filler.test(value)||/^(?:we have improved|欢迎回来|welcome back|read on web|这一期|这是.{0,10}简报)/i.test(value))score-=7
    if(value.length>250)score-=2
    return {value,i,score}
  }).filter(({value})=>!footer.test(value)&&value!==subject&&value!==l.from&&value.length>1&&!/^[-\s•=_*|.,，。]+$/.test(value))
  const sorted=scored.sort((a,b)=>b.score-a.score||a.i-b.i)
  const [first]=sorted
  if(!first)return ''
  const next=sorted.find(v=>v!==first&&v.score>=4&&v.value.length+first.value.length<=152&&
    !first.value.includes(v.value)&&!v.value.includes(first.value)&&
    (v.score>first.score-4||v.score>=6&&l.kind==='newsletter'||outcome.test(v.value)||detail.test(v.value)&&(!detail.test(first.value)||request.test(first.value)!==request.test(v.value))||
      decision.test(v.value)&&!decision.test(first.value)))
  const chosen=next?[first,next].sort((a,b)=>a.i-b.i):[first]
  // A later decision carries more information than the acknowledgement.
  const acknowledged=/^(.{1,12})已收到[。！]?$/.exec(chosen[0].value)?.[1]
  if(acknowledged&&chosen[1]?.value.startsWith(acknowledged))return chosen[1].value
  const join=/[。！？]$/.test(chosen[0].value)?'':/[.?!]$/.test(chosen[0].value)?' ':' · '
  return chosen.map(v=>v.value).join(join)
}
const cache=new WeakMap<Letter,string>()
export function summaryOf(l:Letter){
  const cached=cache.get(l)
  if(cached!==undefined)return cached
  const prepared=l.summary?.trim()
  const text=l.kind==='otp'?l.subject:prepared||facts(l)||l.extra||l.action||l.subject
  const value=prepared&&l.kind!=='otp'?prepared:shorten(text,160)
  cache.set(l,value)
  return value
}

export function briefings(letters:Letter[]){
  const groups=new Map<string,Letter[]>()
  for(const l of letters){
    if(!inBriefing(l)||l.folder==='trash'||l.folder==='sent')continue
    const key=sourceKey(l)
    const messages=groups.get(key)
    if(messages)messages.push(l)
    else groups.set(key,[l])
  }
  return Array.from(groups,([key,messages])=>{
    messages.sort((a,b)=>b.time-a.time)
    const latest=messages[0]
    const highlights=[...new Set(messages.slice(0,5).map(summaryOf))].slice(0,2)
    return {key,latest,messages,highlights,unread:messages.filter(l=>!l.read).length}
  }).sort((a,b)=>b.latest.time-a.latest.time)
}

const fingerprints=new WeakMap<Letter,string[]>()
function issueKeys(l:Letter){
  const stored=fingerprints.get(l)
  if(stored)return stored
  const keys=[l.highlight,summaryOf(l),latestText(l.text)].filter((v):v is string=>!!v)
    .map(v=>v.normalize('NFKC').toLowerCase().replace(/https?:\/\/\S+/g,' ').replace(/\s+/g,' ').trim()).filter(Boolean)
  fingerprints.set(l,keys)
  return keys
}
// Keep every issue in the archive. Only the changes since the last issue
// actually read from this list belong in the Today preview.
export function newBriefing(task:Task|undefined,letters:Letter[]):Task|undefined{
  if(!task)return
  const readThrough=new Map<string,number>()
  const seen=new Map<string,Set<string>>()
  const remember=(l:Letter)=>{
    const source=sourceKey(l)
    const known=seen.get(source)||new Set<string>()
    const parts=issueKeys(l)
    const repeated=parts.some(k=>known.has(k))
    parts.forEach(k=>known.add(k))
    seen.set(source,known)
    return repeated
  }
  for(const l of letters){
    if(!l.read||!inBriefing(l)||l.folder==='trash'||l.folder==='sent')continue
    const key=sourceKey(l)
    readThrough.set(key,Math.max(readThrough.get(key)??-Infinity,l.time))
    remember(l)
  }
  const sources=task.sources.slice().sort((a,b)=>b.time-a.time).filter(l=>
    !l.read&&l.highlight!==''&&l.time>(readThrough.get(sourceKey(l))??-Infinity)&&!remember(l))
  if(sources.length)return {...task,item:sources[0],sources}
}
