import type {Letter} from './model.ts'
import type {MailAccount} from './mailAccounts.ts'
import {ownerOf} from './identities.ts'
import {addressList,isAddress} from './recipients.ts'
import {validMessageId} from './threadHeaders.ts'

const email=(s:string)=>s.trim().toLowerCase()
function onlySelf(l:Letter,recipients:string[]){
  return isAddress(l.address)&&recipients.length===1&&email(recipients[0])===email(l.address)
}

export function selfSender(l:Letter,accounts:MailAccount[]){
  const owner=ownerOf(accounts,l.mailboxId||l.accountId)
  return owner&&[owner,...owner.aliases||[]].find(a=>email(a.email)===email(l.address))
}

// If only the received copy has arrived, a From header by itself cannot
// identify the user. Check both the connected identity and actual recipients.
export function receivedFromSelf(l:Letter,accounts:MailAccount[]){
  return l.folder!=='sent'&&!!selfSender(l,accounts)&&onlySelf(l,l.remote?.recipients||[...addressList(l.to),...addressList(l.cc)])
}

function sameContent(a:Letter,b:Letter){
  if(a.subject!==b.subject||JSON.stringify(a.files||[])!==JSON.stringify(b.files||[]))return false
  if(a.contentDigest&&b.contentDigest&&a.contentDigest!==b.contentDigest)return false
  // Local SMTP receipts lack a MIME digest and may use different line endings.
  const text=(l:Letter)=>l.text.trim().replace(/\r\n/g,'\n')
  return text(a)===text(b)&&!!(a.text.trim()||a.contentDigest&&b.contentDigest)
}

// Project a pair only in the conversation. The inbox owns read state, actions
// and attachment downloads. Both originals retain their folder and local ID.
export function selfMail(letters:Letter[]){
  const sentByTurn=new Map<string,Letter>()
  const aliases=new Map<string,string>()
  const candidates=new Map<string,Letter|null>()
  function key(l:Letter,account?:string,thread?:string|null){
    if(!account||l.remote?.limited)return
    const scope=account+'\0'+email(l.address)+'\0'
    if(validMessageId(l.messageId))return scope+l.messageId
    // Without a Message-ID require a provider thread, identical timestamp
    // and content. Never pair recurring reports by subject or date alone.
    if(!l.messageId&&thread&&l.text.trim())return scope+JSON.stringify([thread,l.time])
  }
  for(const l of letters){
    if(l.folder!=='sent'||l.bcc||!onlySelf(l,[...addressList(l.to),...addressList(l.cc)]))continue
    sentByTurn.set(l.id,l)
    const k=key(l,l.mailboxId||l.accountId,l.remote?.threadId||l.sentThreadId)
    if(k)candidates.set(k,candidates.has(k)?null:l)
  }
  const received=new Map<Letter,Letter|null>()
  if(candidates.size)for(const l of letters){
    if(l.folder!=='inbox'&&l.folder!=='archive')continue
    const matches:Letter[]=[]
    for(const source of [{accountId:l.accountId,...l.remote},...l.copies||[]]){
      const k=key(l,source.accountId,source.threadId)
      const sent=k&&candidates.get(k)
      if(!sent||source.limited)continue
      const to=source.recipients?.length?source.recipients:[...addressList(l.to),...addressList(l.cc)]
      if((to.length||!l.messageId)&&!onlySelf(l,to))continue
      if(sameContent(sent,l))matches.push(sent)
    }
    // A shared delivery can belong to several accounts. Ambiguity on
    // either side must never hide a second message or redirect its draft.
    for(const sent of matches)received.set(sent,matches.length===1&&!received.has(sent)?l:null)
  }
  for(const [sent,incoming] of received){
    if(!incoming)continue
    sentByTurn.delete(sent.id)
    sentByTurn.set(incoming.id,sent)
    aliases.set(sent.id,incoming.id)
  }
  const turnId=(id:string)=>aliases.get(id)??id
  return {sentByTurn,aliases,turnId}
}
