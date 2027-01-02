import roleAddresses from 'role-based-email-addresses'
import directory from './assets/sender-logos.json' with {type:'json'}
import type {Stamp} from './model.ts'
import {isAddress} from './recipients.ts'
import {publicSite,relayId} from './senderDomain.ts'

// Match the mailbox domain only. Logos are visual cues, never authentication.
// Shared publishing and hosting domains can have a logo without merging authors.
type Brand={name:string,stamp:Stamp,domains:string[],individual?:boolean}
const brands:Brand[]=[
  {name:'Claude',stamp:'claude',domains:['anthropic.com','claude.ai','claude.com','anthropic.example','claude.example']},
  {name:'ChatGPT',stamp:'openai',domains:['openai.com','chatgpt.com','openai.example','chatgpt.example']},
  {name:'Figma',stamp:'figma',domains:['figma.com','figma.example']},
  {name:'GitHub',stamp:'github',domains:['github.com','github.example']},
  {name:'Notion',stamp:'notion',domains:['notion.so','notion.com','notion.example']},
  {name:'Linear',stamp:'linear',domains:['linear.app','linear.example']},
  {name:'Dribbble',stamp:'dribbble',domains:['dribbble.com','dribbble.example']},
  {name:'Product Hunt',stamp:'producthunt',domains:['producthunt.com','producthunt.example']},
  {name:'Apple',stamp:'apple',domains:['apple.com','apple.example']},
  {name:'Raycast',stamp:'raycast',domains:['raycast.com','raycast.example']},
  {name:'Vercel',stamp:'vercel',domains:['vercel.com','vercel.example']},
  {name:'Stripe',stamp:'stripe',domains:['stripe.com','stripe.example'],individual:true},
  {name:'Medium',stamp:'medium',domains:['medium.com','medium.example'],individual:true},
  {name:'Substack',stamp:'substack',domains:['substack.com','substack.example'],individual:true},
]
const canonical=(email:string)=>email.trim().toLowerCase()
export function brandOf(address?:string) {
  if(!address||!isAddress(address)||address.includes('..'))return
  const domain=canonical(address).split('@')[1]
  return brands.find(b=>b.domains.some(d=>domain===d||domain.endsWith('.'+d)))
}

type Service={domain:string,name:string,icon:number}
const catalog=new Map<string,Service>()
const aliases=new Map<string,Service|null>()
for(const [domain,name,icon,...other] of directory.rows as [string,string,number,...string[]][]){
  const service={domain,name,icon}
  catalog.set(domain,service)
  for(const alias of other)aliases.set(alias,aliases.has(alias)?null:service)
}
// Explicit records win. Never guess when two services claim the same alias.
for(const [alias,service] of aliases)if(service&&!catalog.has(alias))catalog.set(alias,service)
export const sheetSide=directory.side
let byName:Map<string,Set<string>>|undefined
/** Where a known service sends from, by its name. */
export function domainsOf(name:string):string[]|undefined{
  if(!byName){
    byName=new Map()
    const put=(title:string,domain:string)=>{const key=title.toLowerCase().trim(),list=byName!.get(key);if(list)list.add(domain);else byName!.set(key,new Set([domain]))}
    for(const b of brands)for(const d of b.domains)put(b.name,d)
    for(const [domain,title,,...other] of directory.rows as [string,string,number,...string[]][])for(const d of [domain,...other])put(title,d)
  }
  const found=byName.get(name.toLowerCase().trim())
  return found&&[...found]
}

const roles=new Set([...roleAddresses.filter(value=>value.length>2), 'hr','pr','it','hi',
  'receipt','messages','notice','campus','zhaopin','xiaozhao','kefu','tongzhi','dingyue','exam'])
const automated=/(?:^|[._-])(?:(?:do[._-]?not|no)[._-]?reply|notifications?|alerts?|receipts?|invoices?|billing|updates?|newsletters?|verification|mailer|support|security|recruitment|careers|jobs|zhaopin)(?:[._-]|$)/
function serviceAccount(local:string){
  const base=local.split('+',1)[0]
  return roles.has(base)||automated.test(base)||/(?:campus(?:hr)?|zhaopin|^ehr|\dhr)\d*$/.test(base)
}
const compact=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,'')
type Sender={
  stamp?:Stamp
  icon?:number
  organization?:{key:string,name?:string}
  // A generated symbol is stable even when a machine has never been online.
  symbol?:string
  lookup?:string
}
const sites=new Map<string,ReturnType<typeof describeHost>>()
function describeHost(host:string){
  const site=publicSite(host)
  if(!site?.domain)return
  let service:Service|undefined
  for(let name=host;;name=name.slice(name.indexOf('.')+1)){
    service=catalog.get(name)
    if(service||name===site.domain)break
  }
  return {domain:site.domain,label:site.domainWithoutSuffix!,service,public:site.isIcann}
}

// A role account or domain-confirmed service name can represent an
// organization. Sharing an employer, a From name or an icon alone cannot.
export function senderIdentity(address?:string,from?:string):Sender{
  if(!address||address.length>254||!isAddress(address)||address.includes('..'))return {}
  const [local,host]=canonical(address).split('@')
  const brand=brandOf(address)
  const relay=relayId(canonical(address),from)
  if(relay)return {symbol:relay}
  if(brand?.individual)return {stamp:brand.stamp}
  if(!sites.has(host)){
    if(sites.size>=2048)sites.clear()
    sites.set(host,describeHost(host))
  }
  const site=sites.get(host)
  if(!site&&!(brand&&host.endsWith('.example'))){
    // Public providers also send their own account notices from dedicated
    // subdomains. A local mark is sufficient. Never combine their users.
    const notice=host.match(/^(?:notify|notice|notifications?|account|accounts|security)\.(.+)$/)?.[1]
    return notice&&serviceAccount(local)?{icon:catalog.get(notice)?.icon}:{}
  }
  const service=site?.service
  const label=brand?.name||service?.name
  const display=from&&!from.includes('@')?compact(from.trim().replace(/,? (?:inc\.?|ltd\.?|llc)$/i,'')):''
  const official=display.length>1&&(display===compact(site?.label||'')||display===compact(label||''))
  const role=serviceAccount(local)
  const user=compact(local.split('+',1)[0])
  if(!role&&!official&&user.length>1&&display&&
    (display===user||from!.toLowerCase().startsWith(local+' ')))return {}
  // Preserve the original hand-curated services, including sent-only messages.
  const organizational=!!brand||role||official||local===site?.label
  const mark=brand?{stamp:brand.stamp}:{icon:service?.icon}
  if(!organizational)return mark
  const domain=service?.domain||site?.domain
  const key=brand?'brand:'+brand.stamp:'org:'+domain
  return {...mark,organization:{key,name:label},
    symbol:domain,lookup:!brand&&!service&&site?.public?site.domain:undefined}
}
