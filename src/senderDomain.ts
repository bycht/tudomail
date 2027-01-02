import {parse} from 'tldts'
import freeMail from 'free-email-domains'

// The suffix list separates tenants such as shop.github.io. A mail platform
// can also host unrelated customers in the very same DNS namespace.
const publicMail=new Set(freeMail)
const shared=new Set([
  'substack.com','medium.com','stripe.com','beehiiv.com','ghost.io','groups.io','groups.google.com',
  'mailchimp.com','list-manage.com','mailchi.mp','sendgrid.net','amazonses.com','mandrillapp.com',
  'mailgun.org','sendinblue.com','hubspotemail.net','onmicrosoft.com','shopifyemail.com',
  'mail.feishu.cn','mail.larksuite.com','italent.cn','ibeisen.com','beisen.com','joinus.cc','mokahr.com',
  'hrtools.cn','zhipin.com','51job.com','liepin.com','greenhouse.io','lever.co','smartrecruiters.com',
  'workday.com','myworkday.com','workablemail.com','zendesk.com','intercom-mail.com','freshdesk.com',
  'privaterelay.appleid.com','privaterelay.appleid.apple.com','simplelogin.com','anonaddy.com',
])
// A generic recruiting relay can reuse exactly the same From address
// for unrelated employers. Partition by the visible sender on that relay only.
export function relayId(address:string,from?:string){
  const [local,host]=address.split('@')
  if(!host||!from||from.includes('@')||!/^(?:no[-_.]?reply(?:[-_.]hire)?|notifications?|recruit|hr|jobs|info|mail|service|support)$/.test(local))return
  const name=from.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ').slice(0,150)
  if(!name||name===local)return
  if(shared.has(host)||shared.has(host.slice(host.indexOf('.')+1)))return 'relay:'+address+':'+name
}

export const isFreeMail=(host:string)=>publicMail.has(host)
export function publicSite(host:string){
  if(host.length>253||!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(host))return
  const result=parse(host,{allowPrivateDomains:true,detectSpecialUse:true,extractHostname:false})
  if(!result.domain||result.isSpecialUse||(!result.isIcann&&!result.isPrivate))return
  for(let name=host;;name=name.slice(name.indexOf('.')+1)){
    if(shared.has(name)||publicMail.has(name))return
    if(name===result.domain)break
  }
  return result
}

// Never pass an address, subdomain, private suffix tenant or internal hostname
// to the remote icon service, even if requested directly through the bridge.
export function lookupDomain(value:unknown):value is string{
  if(typeof value!=='string')return false
  const site=publicSite(value)
  return !!site?.isIcann&&site.domain===value
}

/** Two hosts that belong to the same owner, as far as their names tell. */
export function sameSite(a:string,b:string){
  const site=(host:string)=>parse(host.toLowerCase(),{allowPrivateDomains:true}).domain??host.toLowerCase()
  return !!a&&!!b&&site(a)===site(b)
}
