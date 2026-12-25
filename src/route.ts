import type {Letter} from './model.ts'
import {latestText} from './brief.ts'
import {hasPickupCode,codeText,anotherCodeFollows} from './localCodes.ts'
export {hasPickupCode} from './localCodes.ts'

// High precision only. A receipt plus a request, a changed schedule, or a
// failure deserves individual attention even when the footer says do not reply.
const signedOff=/无需(?:操作|处理|回复|回信)|无须(?:操作|处理|回复)|不(?:需要|必|用)(?:操作|处理|回复)|仅供(?:参考|知悉)|仅作通知|no (?:further )?(?:action|reply|response) (?:is )?(?:required|needed|necessary)|for (?:your )?information only|(?:返信|対応|手続き)(?:は|の必要は)?(?:不要|必要ありません)/iu
const receipt=/^(?:好的?|明白了?|谢谢(?:你|您)?|多谢|收到(?:了)?|已收悉|了解|thanks(?: so much| a lot)?|thank you|got it|noted|ok(?:ay)?|received|了解しました|ありがとうございます)[ !！。.,，]*$|(?:已(?:经)?(?:成功)?(?:收到|收悉|受理|提交|签收|归档|发货|寄出|送达|到账|退款|开票|完成支付|支付成功)|(?:付款|支付|退款|提交|签收|报名|投递|续费|下单)成功|(?:your )?(?:payment|application|order|shipment|parcel|request|message|submission|booking|refund) (?:has been |was |is )?(?:received|confirmed|processed|delivered|shipped|successful|complete[d]?)\b|we(?:'ve| have)? received your|受け付けました|受領しました|お支払いが完了)/iu
const asks=/[?？]|(?<![申邀])请(?!勿回复|不要回复)|需要(?:您|你|在|于)|麻烦|务必|但(?:是)?|还需|待(?:补|确认|处理|缴|付)|补交|补充|逾期|失效|变更|调整为|改至|改为|取消|失败|异常|尚未|未能|截止|截至|到期|(?:天|小时)内(?:完成|确认|提交)|\b(?:please|must|need to|could you|can you|would you|action required|due|before|deadline|expires?|review|verify|change[d]?|cancel(?:led)?|failed|unable|missing|pending|unless|except|however|but)\b|ください|お願い|期限|変更|キャンセル|失敗/iu
const simpleReceipt=/^(?:(?:你好|您好|hi|hello)[\s,，.!！]*)?(?:请(?:您)?(?:回复确认|确认)(?:一下)?(?:是否)?(?:已)?(?:收到|收悉)(?:此邮件|这封邮件|邮件|文件|附件|材料)?|(?:文件|材料|附件)?收到(?:后|请)?(?:麻烦|请)?回复(?:一下|确认)?|(?:please |could you |can you )?(?:confirm (?:receipt|you (?:have )?received (?:it|this))|acknowledge receipt)(?: of (?:this )?(?:e-?mail|message|the attachment))?|受領のご連絡をお願いします)[\s。,，.!！?？]*(?:(?:谢谢|多谢|thanks|thank you)[\s。.!！]*)?$/iu
const shortReply=/^(?:请问)?(?:你|您)?(?:明天|今天|后天|周[一二三四五六日]|下周[一二三四五六日]?)?(?:上午|下午|晚上)?(?:方便|有空|能来|能参加|可以参加|能出席|方便参加|有时间)(?:参加)?(?:今天|明天|周[一二三四五六日])?(?:的)?(?:会议|例会|周会|评审)?(?:吗|么)[?？]?$/u
const englishReply=/^(?:are you (?:free|available)|can you (?:attend|make it|join us)|does (?:this|that) (?:time )?work for you)(?: (?:today|tomorrow|on (?:mon|tues|wednes|thurs|fri|satur|sun)day))?(?: (?:morning|afternoon|evening))?\?$/iu
export type MailRoute='native'|'quiet'|'receipt'|'direct'|'assistant'
// Acknowledgments often come in pairs ("Thanks, got it"). Every clause must
// qualify. A second sentence with a new request must not inherit the first.
const thanks=/^(?:好的?|了解(?:了)?|知道了|明白了?|收到(?:了|啦)?|已收到|没问题|谢谢(?:你|您)?|多谢|感谢(?:分享|告知|提醒|你|您)?|辛苦(?:了|啦)?|ok(?:ay)?|got it|received|noted|thanks(?: so much| a lot)?|thank you(?: so much)?|all good|appreciate it|了解しました|ありがとうございます)$/iu
function justThanks(text:string){
  const phrases=text.split(/[\s]*[。.!！,，、;；]+[\s]*/u).filter(Boolean)
  return phrases.length>0&&phrases.every(p=>thanks.test(p))
}
const remainingTask=/(?:今天|明天|后天|周[一二三四五六日天]|星期[一二三四五六日天]|月底|[0-9一二三四五六七八九十]+[日号点时])(?:之|以)?前|(?:发给我|寄给我|发回|补齐|补发|付清|还款|余款|尚欠|欠款|要提交|需(?:要)?(?:支付|确认|注册|上传|填写|办理)|重新(?:提交|申请)|务求|未完成)|\b(?:by (?:next |this )?(?:today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day|\d)|outstanding|balance owing|action needed|remaining balance|to complete your)\b|(?:^|[.!]\s+)(?:send|submit|attach|upload|complete|pay|reply|provide|sign|return|confirm)\b|までに|支払期限|提出期限/imu
export function routeMail(letter:Pick<Letter,'kind'|'text'|'subject'>):MailRoute{
  if(letter.kind!=='read'&&letter.kind!=='reply')return 'native'
  const body=latestText(letter.text).trim()
  if(!body&&!letter.subject)return 'quiet'
  if(body.length>520)return 'assistant'
  const text=body.replace(/\s+/g,' ')
  const headline=letter.subject.replace(/^(?:re|回复|答复)[:：]\s*/i,'')
  if(headline!==letter.subject&&justThanks(text))return 'quiet'
  if(simpleReceipt.test(text)&&(simpleReceipt.test(headline)||!asks.test(headline))&&!remainingTask.test(headline)&&!/\d/.test(headline))return 'receipt'
  if(letter.kind==='reply'&&(shortReply.test(text)||englishReply.test(text))&&
    (headline===text||(!asks.test(headline)&&!remainingTask.test(headline))))return 'direct'
  // Ignore sign-off phrasing itself, but inspect both subject and body for obligations.
  const rest=(headline+'\n'+text).replace(new RegExp(signedOff,'giu'),'')
    .replace(/(?:请勿直接回复|请勿回复|please do not reply)/gi,'')
  if(!asks.test(rest)&&!remainingTask.test(rest)&&(signedOff.test(text)||justThanks(text)||receipt.test(text)))return 'quiet'
  return 'assistant'
}

// Let people respond while a complex view is being prepared. Tentative asks
// (including mere question marks in marketing copy) wait for the model.
export function explicitReply(text:string){
  return /(?<![申邀])(?:请(?!勿|不要)|麻烦|务必)(?:(?!无需|不用|不必|不要|无法|不能|不会|不可|勿)[^。！？!?\n]){0,34}(?:回复|回信|答复|回传)|\b(?:please|kindly) (?:reply|respond|confirm|let (?:us|me) know)\b|ご返信(?:を)?(?:ください|お願いします)/iu.test(text)
}
export function readyReply(l:Letter){
  if(l.kind!=='reply')return false
  const text=latestText(l.text).slice(0,6000)
  return explicitReply(text)||/(?:请(?:您)?(?:确认|告知|反馈|提供)|麻烦.{0,10}确认|ご返信|ください|\b(?:please (?:send|review)|let me know|could you|can you)\b)/iu.test(text)
}

export function acknowledge(text:string){
  if(/[\u3040-\u30ff]/u.test(text))return '受領しました。ありがとうございます。'
  if(/[\u3400-\u9fff]/u.test(text))return '已收到，谢谢。'
  return 'Received, thank you.'
}

// Pickup PINs are credentials as well as useful references. Keep even
// ambiguous or expired examples out of the model payload.
export function localPickup(input:string){
  const text=codeText(input)
  if(!hasPickupCode.test(text)||/已[经經]?(?:取件|[领領]取|[签簽]收|取[货貨]|取餐|失效|[过過]期|取消|核[销銷])|expired|already (?:collected|picked up)|受け取り済み|期限切れ|請求|(?:[请請]|[务務]必)回[复覆]|please reply|[请請]提供/iu.test(text))return
  const values=Array.from(text.matchAll(new RegExp('('+hasPickupCode.source+')'+
    String.raw`\s*(?:是|[为為]|は|is)?\s*[:：#]?\s*([a-z0-9](?:[a-z0-9-]{1,16}[a-z0-9]))(?![a-z0-9-])`,'giu')))
  if(!values.length||new Set(values.map(v=>v[2])).size!==1)return
  if(values.some(v=>anotherCodeFollows(text.slice(v.index+v[0].length,v.index+v[0].length+36))))return
  const [,label,value]=values[0]
  if(!/\d/.test(value))return
  const title=/取餐/.test(label)?'凭码取餐':/[码碼]/.test(label)?'凭码取件':/受け取り/.test(label)?'コードで受け取る':'Show the pickup code'
  return {action:'complete' as const,title,detail:'',draft:'',blocks:[{type:'copy' as const,label:'',items:[{value,reply:''}]}]}
}
