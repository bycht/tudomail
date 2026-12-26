import { latestText } from './brief.ts'
import type { Draft } from './model.ts'

// An inline shortcut while writing. It never blocks submission or looks
// at the received message, the forwarded body, or an existing signature.
export function missingAttachment(draft:Pick<Draft,'text'|'files'>){
  if(draft.files?.length)return false
  const text=latestText(draft.text.normalize('NFKC'))
    .split(/(?:^|\n)\s*(?:-{2,}\s*(?:Forwarded message|转发邮件|原始邮件|Original Message)|(?:From|Sent from my|发自我的|写于|寄件者|送信者)\s*[:： ]|[^\n]{0,120}写道\s*[:：])/im,1)[0]
  if(/(?:https?:\/\/|www\.|(?:[网網]盘|下载|文件|分享)链接)/iu.test(text))return false
  return text.split(/[。！？.!?;\n；]/).some(line=>{
    if(/(?:无[需须]|不[用需必]|没[有带]|未[附加]|并未|不[含附]|[无無]附件|附件(?:不用|无需|稍后|后补|已收到)|稍后.{0,8}附|请(?:你|您)?(?:提供|上传|发送|补发|附上)|收到(?:了)?(?:你的|您的)?附件|(?:能否|可以|麻烦).{0,8}附上|\b(?:no|not|without|isn't|haven't|will|please (?:send|attach|provide)|could you attach)\b|添付(?:不要|なし|しません)|後ほど)/iu.test(line))return false
    return /(?:见|看|在|请查收|随信|随函|参[阅考]|请[阅看])(?:邮件|下方|本信|本邮件|一下|我的|该|本)?附件|附件(?:中|里|内|是|为|请查收|如下)|(?:已|随信|随函|随邮件|给你|给您)(?:经)?(?:附上|附带|添加了?附件)|附上(?:了|我的|一份|文件|简历|报告|材料|报价|本次)|\b(?:please (?:see|find)(?: the| my)? attach(?:ment|ed)|see (?:the |my )?(?:attached|attachment)|(?:I|we)(?:['’]ve| have)? (?:attached|enclosed)|attached (?:is|are|please find)|(?:is|are) attached)\b|添付(?:いたしま|しま|ファイルを(?:ご確認|ご参照))/iu.test(line)
  })
}
