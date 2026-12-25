import {codeText} from './localCodes.ts'
import {latestText} from './brief.ts'
import type {Letter} from './model.ts'
import type {MailExcerpt} from './prepared.ts'

// The inbox has no remote account, billing or authorization connector. Limit what
// can be offered even when the model supplies a convincing form or a success claim.
const grant=/访问权限|訪問權限|存取權限|应用授权|應用授權|授权(?:通知|成功)|已[获獲]得.{0,14}[权權]限|[权權]限(?:已|更新|请求|申请)|\b(?:granted access|access (?:to|permissions?|was granted)|permissions? (?:for|request|change|update)|authorized (?:an? |the )?(?:app|integration))\b|アクセス権|アプリの権限/iu
const event=/已(?:更新|开通|授予|授权|獲得|获得)|授[权權]成功|已批准|granted|authorized|has been updated|access was updated|許可し|更新され/iu
const ifRecognized=/(?:如果|若|如)[^。!？?\n]{0,38}(?:已批准|已授[权權]|你本人|您本人|本人操作)[^。!？?\n]{0,24}(?:[无無]需|[无無]须|不必|不需要)|if (?:this was you|you (?:approved|authorized|recognize))[^.\n]{0,64}(?:no (?:further )?action|ignore|don't need|do not need)|心当たりがある場合.{0,24}不要/iu
const changedRequest=/请求(?:你|您)?批准|請求(?:你|您)?批准|请.{0,10}(?:审[核批]|批准)|(?:requests?|requesting|requested) (?:new |additional |updated |expanded )?permissions?|please (?:approve|review) (?:the |this )?request/iu
const billing=/(?:交易|支付|付款|扣款|扣費|扣费).{0,38}(?:失[败敗]|拒[絕绝]|被拒|未成功|[余餘]額不足)|(?:卡片|[银銀]行卡|[账帳賬][户戶]).{0,24}(?:被|已|暂|暫)?[冻凍][结結]|(?:payment|charge|transaction|renewal).{0,78}(?:failed|declined|unsuccessful|did not go through|was rejected)|(?:update|change|verify) (?:your )?(?:billing (?:information|details)|payment (?:details|method))|(?:card|account).{0,15}(?:frozen|suspended)|お支払い.{0,12}失敗|カード.{0,12}凍結/iu
const unsafeGoal=/(?:撤[销銷]|移除|更改|批准|[删刪]除|更新|取消).{0,12}(?:授[权權]|[权權]限|[账帳賬][户戶]|付款方式|支付方式)|\b(?:grant|remove|revoke|approve|change|update)\b.{0,30}\b(?:authorization|access|permissions?|payment method|billing information)\b/iu
const completedWrite=/(?:我|本人|我们|我們)?(?:已[经經]?|完成了).{0,8}(?:撤[销銷]|移除|解[冻凍]|扣款|支付|付款|充值|入金|批准|退[订訂]|更新.{0,6}(?:卡|支付|付款|[账帳賬][单單]))|\b(?:i|we)(?:(?:'ve| have| already| successfully))* (?:revoked|approved|removed|paid|transferred|unfroze|unsubscribed|updated (?:my |the )?(?:card|billing|payment))\b/iu

export type Notice='conditional-access'|'access'|'billing'
export function noticeFor(mail:Pick<MailExcerpt,'subject'|'text'>):Notice|undefined{
  const s=codeText((mail.subject+'\n'+latestText(mail.text)).slice(0,6400))
  if(grant.test(s)&&event.test(s)||changedRequest.test(s)&&/(?:permission|[权權]限|授[权權]|access)/iu.test(s)){
    if(ifRecognized.test(s)&&!changedRequest.test(s))return 'conditional-access'
    return 'access'
  }
  if(billing.test(s))return 'billing'
}

export function canDesign(mail:Pick<MailExcerpt,'subject'|'text'>,goal=''){
  return !noticeFor(mail)&&!unsafeGoal.test(codeText(goal))
}
export const claimsExternalWrite=(text:string)=>completedWrite.test(codeText(text))

// Do not auto-run programs from a pre-upgrade background review. A user's
// saved, explicit request retains its preview and state. Demos stay offline.
export function visibleView(l:Letter,demo:boolean){
  if(!l.live)return
  if(demo)return l.live
  if(l.live.goal&&canDesign(l,l.live.goal))return l.live
}
