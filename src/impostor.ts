import type {Letter} from './model.ts'
import {domainsOf} from './senders.ts'
import {isFreeMail,publicSite} from './senderDomain.ts'

// A name that belongs to a known service on an address that does not. Only clear cases count:
// a warning that is often wrong would soon be ignored.
const compact=(s:string)=>s.toLowerCase().replace(/[^\p{L}\d]/gu,'')
const suffix=/[\s·・|｜,，-]*(?:account|accounts|billing|security|support|team|service|services|customer service|help|helpdesk|notifications?|alerts?|安全中心|安全团队|客服|官方|通知|サポート|セキュリティ)$/i
const bait=/(?:^|[-.])(?:log-?in|sign-?in|verify|verification|secure|security|account|accounts|support|service|update|billing|alert|auth|confirm|unlock|recover|help|id|safe|protect)(?:$|[-.])/
const pressure=/verif|confirm your|unlock|suspend|restricted|limited|unusual|locked|expire|re-?activate|sign[ -]?in|log[ -]?in|password|payment|验证|驗證|异常|異常|停用|冻结|凍結|锁定|鎖定|密码|密碼|重新登录|重新登錄|付款|逾期|確認|停止|不正|ログイン|パスワード/i
// Letters that are made to look like others.
const lookalike=(label:string)=>label.replace(/0/g,'o').replace(/1/g,'l').replace(/rn/g,'m').replace(/vv/g,'w')

const known=new WeakMap<Letter,string|null>()
/** The service a letter pretends to come from. */
export function impostorOf(l:Letter):string|undefined{
  if(l.vouched||l.folder==='sent'||l.previous==='sent'||!l.address)return
  let found=known.get(l)
  if(found===undefined)known.set(l,found=check(l)??null)
  return found??undefined
}
function check(l:Letter){
  let name=l.from.trim().replace(/[™®]/g,'')
  const host=l.address.split('@').at(-1)!.trim().toLowerCase()
  let domains=domainsOf(name)
  for(let i=0;!domains&&i<2&&suffix.test(name);i++){name=name.replace(suffix,'').trim();domains=domainsOf(name)}
  if(!domains||domains.some(d=>host===d||host.endsWith('.'+d)))return
  const text=l.subject+'\n'+l.text.slice(0,2000)
  if(isFreeMail(host))return pressure.test(text)?name:undefined
  if(domains.some(d=>host.startsWith(d+'.')||host.includes('.'+d+'.')))return name
  const site=publicSite(host),label=site?.domainWithoutSuffix||host.split('.').at(-2)||'',plain=compact(name)
  if(!plain||compact(label)===plain)return
  if(domains.some(d=>{const own=d.split('.').at(-2)||'';return own.length>3&&label!==own&&lookalike(label)===own}))return name
  return compact(label).includes(plain)&&bait.test(label.replace(new RegExp(name.replace(/[^\p{L}\d]+/gu,'-').replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'i'),''))&&pressure.test(text)?name:undefined
}
