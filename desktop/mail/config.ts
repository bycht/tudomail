import {DomUtils,parseDocument} from 'htmlparser2'
import {isIP} from 'node:net'
import type { ServerHint } from '../../src/mailAccounts.ts'

export function publicName(raw:unknown):raw is string{
  return typeof raw==='string'&&raw.length<=253&&!isIP(raw)&&
    /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/.test(raw)&&
    !/\.(localhost|local|lan|internal|invalid|home|arpa|test|example|onion)$/.test(raw)
}
type Tags=ReturnType<typeof parseDocument>['children']
function values(children:Tags,tag:string){
  return DomUtils.findAll(el=>el.name===tag,children).map(el=>DomUtils.textContent(el).trim())
}
function server(nodes:Tags,type:'imap'|'smtp'){
  const key=type==='imap'?'incomingServer':'outgoingServer'
  const candidates=DomUtils.findAll(el=>el.name===key&&el.attribs.type===type,nodes)
  for(const item of candidates){
    const get=(k:string)=>values(item.children,k)[0]
    const auth=values(item.children,'authentication')
    if(!auth.some(s=>s==='password-cleartext'||s==='plain'||s==='password-encrypted'))continue
    const host=get('hostname')?.toLowerCase()
    const user=get('username')
    const port=Number(get('port')),socket=get('socketType')
    if(!publicName(host)||!['%EMAILADDRESS%','%EMAILLOCALPART%'].includes(user))continue
    const tls=socket==='SSL'&&port===(type==='imap'?993:465)
    const start=socket==='STARTTLS'&&port===(type==='imap'?143:587)
    if(tls||start)return {host,port,local:user==='%EMAILLOCALPART%'}
  }
}

// Thunderbird's XML is data only. Ignore paths, documentation URLs, tokens,
// redirects and literal usernames. No expansion of external entities.
export function parseConfig(xml:string){
  if(xml.length>131072||/<!DOCTYPE|<!ENTITY/i.test(xml))return []
  const doc=parseDocument(xml,{xmlMode:true})
  const configs:{domains:string[],hint:ServerHint}[]=[]
  for(const provider of DomUtils.findAll(el=>el.name==='emailProvider',doc.children)){
    const domains=values(provider.children,'domain').map(s=>s.toLowerCase()).filter(publicName)
    const incoming=server(provider.children,'imap')
    const outgoing=server(provider.children,'smtp')
    if(!domains.length||!incoming||!outgoing)continue
    configs.push({domains,hint:{
      imapHost:incoming.host,imapPort:incoming.port as 993|143,smtpHost:outgoing.host,smtpPort:outgoing.port as 465|587,
      ...(incoming.local?{localLogin:true}:{}),...(outgoing.local?{localSMTP:true}:{}),
    }})
  }
  return configs
}
