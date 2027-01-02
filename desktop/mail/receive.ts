import { createHash } from 'node:crypto'
import type { FetchMessageObject, ImapFlow, MessageStructureObject } from 'imapflow'
import PostalMime from 'postal-mime'
import { analyze, fromHtml, parseRaw, parseLimits, visibleAddresses } from '../../src/parse.ts'
import { extractBody } from '../../src/mailBody.ts'
import { threadReferences } from '../../src/threadHeaders.ts'
import type { Letter } from '../../src/model.ts'
import type { MailCursor, MailPage, RemoteFile, RemoteMessage, Rereading, ThreadInfo, ThreadQuery } from '../../src/mailAccounts.ts'
import { fileName } from '../../src/fileName.ts'
import { isCharset } from '../../src/charset.ts'
import { epoch, requireMail, validEpoch, validUID } from './settings.ts'

export const sourceLimit=32*1024*1024
const pageSize=50
const providerId=(id?:string)=>id&&typeof id==='string'&&id.length<=256?id:null
type Reader=Pick<ImapFlow,'fetchAll'|'fetchOne'>
type Meta=Pick<FetchMessageObject,'uid'|'size'|'flags'|'envelope'|'internalDate'|'seq'|'threadId'>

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

function fallback(meta:Meta,text=''){
  const env=meta.envelope,from=env?.from?.[0]
  const date=env?.date||meta.internalDate
  return analyze({from:from?.name,address:from?.address,replyTo:env?.replyTo?.[0]?.address,messageId:env?.messageId,
    subject:env?.subject?.trim()||'(No subject)',time:date?+new Date(date):undefined,text})
}
async function messages(client:Reader,meta:Meta[],accountId:string,validity:string,signal:AbortSignal,sent:boolean){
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
          letter=await parseRaw(raw,entry.internalDate?+new Date(entry.internalDate):undefined,recipients,false,sent)
          // Transit headers differ between providers. Compare the full MIME body, including attachments.
          const split=bytes.indexOf('\r\n\r\n')
          if(letter.messageId&&split>=0)letter.contentDigest=createHash('sha256').update(bytes.subarray(split+4)).digest('hex')
        }catch{/* An unreadable body still gets a visible header. */}
      }
      const limited=!letter
      letter??=fallback(entry)
      if(!letter.threadRefs&&entry.envelope?.inReplyTo)
        letter.threadRefs=threadReferences([{key:'in-reply-to',value:entry.envelope.inReplyTo}])
      const threadId=providerId(entry.threadId)
      if(sent){
        const {address,from,subject,text,bodyHtml,time,messageId,threadRefs,files,inlineFiles,contentDigest,handheld}=letter
        letters.push({
          id:'imap-sent-'+accountId+'-'+validity+'-'+uid,accountId,mailboxId:accountId,folder:'sent',kind:'read',
          from,address,subject,text,bodyHtml,time,messageId,threadRefs,files,inlineFiles,contentDigest,read:true,star:!!entry.flags?.has('\\Flagged'),...(handheld?{handheld}:{}),
          to:letter.to||visibleAddresses(entry.envelope?.to),cc:letter.cc||visibleAddresses(entry.envelope?.cc)||undefined,
          remote:{sent:true,uid,validity,limited,threadId},
        })
        continue
      }
      letters.push({...letter,id:`imap-${accountId}-${validity}-${uid}`,accountId,
        remote:{uid,validity,limited,recipients,threadId},read:!!entry.flags?.has('\\Seen'),star:!!entry.flags?.has('\\Flagged')})
    }
  }
  return letters
}
export async function fetchPage(client:Reader,accountId:string,box:{uidValidity:bigint,uidNext:number,exists:number},
  cursor:MailCursor|undefined,older:boolean,signal:AbortSignal,namespace?:string,sent=false):Promise<MailPage>{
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
  const entries=await client.fetchAll(`${first}:${last}`,{uid:true,flags:true,size:true,envelope:true,threadId:true,internalDate:true})
  const meta=entries.filter(m=>validUID(m.uid)&&(!at||(back?m.uid<at.before!:m.uid>at.high))).sort((a,b)=>a.uid-b.uid)
  requireMail(meta.length<=pageSize,'incoming')
  if(!meta.length&&at)return {letters:[],cursor:at}
  requireMail(meta.length,'incoming')
  const letters=await messages(client,meta,accountId,validity,signal,sent)
  const before=at&&!back?at.before:first>1?meta[0].uid:undefined
  const high=back?at.high:meta.at(-1)!.uid
  return {letters,cursor:{validity,high,before},more:!!at&&!back&&last<exists}
}

// Older versions discarded Sent references. Upgrade only the two headers
// and the provider's thread key, without fetching bodies or changing flags.
export async function fetchThreadInfo(client:Reader,validity:string,query:ThreadQuery){
  requireMail(query.validity===validity,'incoming')
  const ids=new Set(query.uids)
  const entries=await client.fetchAll([...ids].join(','),{
    uid:true,threadId:true,headers:['References','In-Reply-To'],
  },{uid:true})
  const result:ThreadInfo[]=[]
  for(const {uid,threadId,headers} of entries){
    if(!ids.delete(uid))continue
    const item:ThreadInfo={uid,threadId:providerId(threadId)}
    if(headers?.length&&headers.length<=parseLimits.maxHeadersSize){
      try{item.refs=threadReferences((await PostalMime.parse(headers,parseLimits)).headers)}
      catch{/* A malformed field still leaves a usable provider thread ID. */}
    }
    result.push(item)
  }
  return result
}

export async function fetchSource(client:Reader,validity:string,file:RemoteMessage){
  requireMail(validity===file.validity,'file')
  const item=await client.fetchOne(String(file.uid),{uid:true,source:true},{uid:true})
  requireMail(item&&item.uid===file.uid,'gone')
  requireMail(item.source?.length&&item.source.length<=sourceLimit,'file')
  return item.source
}
const whole=(source:Buffer)=>source.buffer.slice(source.byteOffset,source.byteOffset+source.byteLength) as ArrayBuffer

// The words of a message that is too large to fetch, and the names of its files.
const wordLimit=1024*1024
function partsOf(node:MessageStructureObject,found:{words:MessageStructureObject[],files:{name:string,size:number}[]}={words:[],files:[]}){
  if(node.childNodes?.length){for(const child of node.childNodes)partsOf(child,found);return found}
  const name=node.dispositionParameters?.filename||node.parameters?.name
  if(/^text\/(?:plain|html)$/i.test(node.type)&&node.disposition!=='attachment'&&!name)found.words.push(node)
  // The size counts base64 lines. A third less is what the file has.
  else if(node.disposition==='attachment'||!node.id)found.files.push({name:fileName({filename:name,mimeType:node.type})||'Unnamed attachment',size:Math.round((node.size||0)*(/base64/i.test(node.encoding||'')?.73:1))})
  return found
}
async function fetchWords(client:Reader,meta:Meta&{bodyStructure?:MessageStructureObject}):Promise<Letter>{
  const {words,files}=partsOf(meta.bodyStructure||{type:'text/plain'}),read:{text?:string,html?:string}={}
  for(const node of words.slice(0,6)){
    const part=node.part||'1',html=/html$/i.test(node.type)
    if(read[html?'html':'text'])continue
    const item=await client.fetchOne(String(meta.uid),{uid:true,bodyParts:[{key:part,start:0,maxLength:wordLimit}]},{uid:true})
    const bytes=item?item.bodyParts?.get(part):undefined
    if(!bytes?.length)continue
    const head=`Content-Type: ${node.type}; charset="${node.parameters?.charset||'utf-8'}"\r\nContent-Transfer-Encoding: ${node.encoding||'7bit'}\r\n\r\n`
    const mail=await PostalMime.parse(Buffer.concat([Buffer.from(head),bytes]),parseLimits)
    if(html)read.html=mail.html
    else read.text=mail.text
  }
  const letter=fallback(meta,read.text?.trim()||fromHtml(read.html||'').text)
  letter.bodyHtml=read.html?extractBody({html:read.html,attachments:[]})??null:null
  letter.large=true
  if(files.length){letter.files=files.map(f=>f.name.slice(0,256));letter.fileSizes=files.map(f=>f.size)}
  return letter
}
export async function fetchAgain(client:Reader,validity:string,input:Rereading):Promise<Letter>{
  requireMail(validity===input.validity,'gone')
  const meta=await client.fetchOne(String(input.uid),{uid:true,size:true,envelope:true,internalDate:true,bodyStructure:true},{uid:true})
  requireMail(meta&&meta.uid===input.uid,'gone')
  if((meta.size||0)>sourceLimit)return fetchWords(client,meta)
  return parseRaw(whole(await fetchSource(client,validity,input)),meta.internalDate?+new Date(meta.internalDate):undefined,[],false,input.sent===true,
    {charset:isCharset(input.charset)?input.charset:undefined,roomy:input.roomy===true})
}
// Restore only the display body for a message synced by a text-only version.
// The original MIME and unrelated attachments stay in the main process.
export async function fetchBody(client:Reader,validity:string,input:RemoteMessage){
  const mail=await PostalMime.parse(await fetchSource(client,validity,input),parseLimits)
  return extractBody(mail)??null
}
export async function fetchFile(client:Reader,validity:string,file:RemoteFile){
  const source=await fetchSource(client,validity,file),mail=await PostalMime.parse(source,parseLimits)
  const named=(name:string)=>name.replace(/[\\/:*?"<>|\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'_').replace(/^\.+/,'').slice(0,180)||'attachment'
  // The message itself, for a program that can open what this one cannot.
  if(file.index===-1)return {name:named((mail.subject||'').trim()||'mail')+'.eml',bytes:new Uint8Array(source)}
  const attachment=mail.attachments.filter(a=>!a.related)[file.index]
  requireMail(attachment&&typeof attachment.content!=='string','file')
  return {name:named(fileName(attachment)||'attachment'),bytes:new Uint8Array(attachment.content)}
}
