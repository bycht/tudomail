import { createHash } from 'node:crypto'
import type { FetchMessageObject, ImapFlow } from 'imapflow'
import PostalMime from 'postal-mime'
import { analyze, parseRaw, parseLimits } from '../../src/parse.ts'
import type { Letter } from '../../src/model.ts'
import type { MailCursor, MailPage, RemoteFile } from '../../src/mailAccounts.ts'
import { epoch, requireMail, validEpoch, validUID } from './settings.ts'

export const sourceLimit=32*1024*1024
const pageSize=50
type Reader=Pick<ImapFlow,'fetchAll'|'fetchOne'>
type Meta=Pick<FetchMessageObject,'uid'|'size'|'flags'|'envelope'|'internalDate'|'seq'>

// Find the last live sequence number at or below a UID. The previously seen
// message may have been expunged. Never use an unbounded UID range on a busy inbox.
async function boundary(client:Reader,uid:number,count:number){
  if(uid<=0)return 0
  const exact=await client.fetchOne(String(uid),{uid:true},{uid:true})
  if(exact&&exact.uid===uid)return exact.seq
  let low=0,high=count
  while(low<high){
    const mid=Math.ceil((low+high)/2)
    const entry=await client.fetchOne(String(mid),{uid:true})
    requireMail(entry&&validUID(entry.uid),'incoming')
    if(entry.uid>uid)high=mid-1
    else low=mid
  }
  return low
}

function fallback(meta:Meta){
  const env=meta.envelope,from=env?.from?.[0]
  const date=env?.date||meta.internalDate
  return analyze({from:from?.name,address:from?.address,replyTo:env?.replyTo?.[0]?.address,messageId:env?.messageId,
    subject:env?.subject?.trim()||'(No subject)',time:date?+new Date(date):undefined,text:''})
}
async function messages(client:Reader,meta:Meta[],accountId:string,validity:string,signal:AbortSignal){
  const letters:Letter[]=[]
  const remaining=[...meta].reverse()
  while(remaining.length){
    signal.throwIfAborted()
    const batch:Meta[]=[]
    const uids:number[]=[]
    let budget=12*1024*1024
    while(remaining.length){
      const entry=remaining[0]
      if(entry.size&&entry.size>0&&entry.size<=sourceLimit){
        if(uids.length&&entry.size>budget)break
        budget-=entry.size
        uids.push(entry.uid)
      }
      batch.push(remaining.shift()!)
    }
    const content=uids.length?await client.fetchAll(uids.join(','),{uid:true,source:true},{uid:true}):[]
    const bodies=new Map(content.map(m=>[m.uid,m.source]))
    for(const entry of batch){
      signal.throwIfAborted()
      const {uid}=entry
      const bytes=bodies.get(uid)
      const recipients:string[]=[]
      let letter:Letter|undefined
      if(bytes?.length&&bytes.length<=sourceLimit){
        try{
          const raw=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer
          letter=await parseRaw(raw,entry.internalDate?+new Date(entry.internalDate):undefined,recipients)
          // Transit headers differ between providers. Compare the full MIME body, including attachments.
          const split=bytes.indexOf('\r\n\r\n')
          if(letter.messageId&&split>=0)letter.contentDigest=createHash('sha256').update(bytes.subarray(split+4)).digest('hex')
        }catch{/* An unreadable body still gets a visible header. */}
      }
      const limited=!letter
      letter??=fallback(entry)
      letters.push({...letter,id:`imap-${accountId}-${validity}-${uid}`,accountId,
        remote:{uid,validity,limited,recipients},read:!!entry.flags?.has('\\Seen'),star:!!entry.flags?.has('\\Flagged')})
    }
  }
  return letters
}
export async function fetchPage(client:Reader,accountId:string,box:{uidValidity:bigint,uidNext:number,exists:number},
  cursor:MailCursor|undefined,older:boolean,signal:AbortSignal,namespace?:string):Promise<MailPage>{
  const {exists,uidNext}=box
  const validity=epoch(box.uidValidity,namespace)
  requireMail(validEpoch(validity)&&Number.isSafeInteger(exists)&&exists>=0,'incoming')
  signal.throwIfAborted()
  const at=cursor?.validity===validity?cursor:undefined
  if(!exists)return {letters:[],cursor:{validity,high:Math.max(at?.high||0,validUID(uidNext)?uidNext-1:0)}}
  const back=!!at&&older
  if(at&&(back?!at.before:validUID(uidNext)&&at.high>=uidNext-1))return {letters:[],cursor:at}
  let last=exists
  if(back)last=await boundary(client,at.before!-1,exists)
  let first=Math.max(1,last-pageSize+1)
  if(at&&!back){
    first=(await boundary(client,at.high,exists))+1
    last=Math.min(exists,first+pageSize-1)
  }
  if(first>last){
    requireMail(at,'incoming')
    return {letters:[],cursor:back?{validity,high:at.high}:at}
  }
  const entries=await client.fetchAll(`${first}:${last}`,{uid:true,flags:true,size:true,envelope:true,internalDate:true})
  const meta=entries.filter(m=>validUID(m.uid)&&(!at||(back?m.uid<at.before!:m.uid>at.high))).sort((a,b)=>a.uid-b.uid)
  requireMail(meta.length<=pageSize,'incoming')
  if(!meta.length&&at)return {letters:[],cursor:at}
  requireMail(meta.length,'incoming')
  const letters=await messages(client,meta,accountId,validity,signal)
  const before=at&&!back?at.before:first>1?meta[0].uid:undefined
  const high=back?at.high:meta.at(-1)!.uid
  return {letters,cursor:{validity,high,before},more:!!at&&!back&&last<exists}
}

export async function fetchFile(client:Reader,validity:string,file:RemoteFile){
  requireMail(validity===file.validity,'file')
  const item=await client.fetchOne(String(file.uid),{uid:true,source:true},{uid:true})
  requireMail(item&&item.uid===file.uid&&item.source?.length&&item.source.length<=sourceLimit,'file')
  const mail=await PostalMime.parse(item.source,parseLimits)
  const attachment=mail.attachments.filter(a=>!a.related)[file.index]
  requireMail(attachment&&typeof attachment.content!=='string','file')
  const name=(attachment.filename||'attachment').replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/^\.+/,'').slice(0,180)
  return {name:name||'attachment',bytes:new Uint8Array(attachment.content)}
}
