import type { ImapFlow, ImapFlowOptions } from 'imapflow'
import { connectImap, type ResolveProxy } from './imapConnection.ts'
import { isAddress, type Letter } from '../src/model.ts'
import { parseRaw } from '../src/parse.ts'
import { mailPassword, mailProvider, recentLimit } from '../src/providers.ts'

const maxMail = 8 * 1024 * 1024
const maxBatch = 24 * 1024 * 1024
type Source = { uid: number, size?: number, source?: Buffer }
export interface MailboxReader {
  mailbox: { exists: number, readOnly?: boolean } | false
  getMailboxLock(path:string, options:{readOnly:true}):Promise<{release():void}>
  fetchAll(range:string, query:{uid:true,size?:true,source?:true}, options?:{uid:true}):Promise<Source[]>
}

// EXAMINE is used for INBOX, and ImapFlow fetches the source via BODY.PEEK[].
// Pick the newest messages by sequence, then read by UID so that later deliveries
// and concurrent changes to the mailbox cannot shift the selected messages.
export async function readRecent(client:MailboxReader, signal:AbortSignal,keepSource=false) {
  const letters:Letter[]=[]
  let skipped=0
  signal.throwIfAborted()
  const lock=await client.getMailboxLock('INBOX',{readOnly:true})
  try {
    if(!client.mailbox || client.mailbox.readOnly===false) throw new Error('Read-only mailbox unavailable')
    const end=client.mailbox.exists
    if (!end) return {letters,skipped}
    signal.throwIfAborted()
    const headers=await client.fetchAll(`${Math.max(1,end-recentLimit+1)}:${end}`,{uid:true,size:true})
    const valid = new Set<number>()
    let budget = maxBatch
    for (const item of headers.sort((a,b)=>b.uid-a.uid).slice(0,recentLimit)) {
      if (!Number.isSafeInteger(item.uid) || item.uid<=0 || !item.size || item.size<0 ||
          item.size>maxMail || item.size>budget) {skipped++;continue}
      valid.add(item.uid)
      budget-=item.size
    }
    if (!valid.size) return {letters,skipped}
    signal.throwIfAborted()
    const items=await client.fetchAll([...valid].join(','),{uid:true,source:true},{uid:true})
    for (const item of items.sort((a,b)=>b.uid-a.uid)) {
      signal.throwIfAborted()
      if (!valid.delete(item.uid)) continue
      if (!item.source?.length || item.source.length>maxMail) {skipped++;continue}
      try {
        const bytes = item.source
        letters.push(await parseRaw(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength) as ArrayBuffer,undefined,undefined,keepSource))
      } catch { skipped++ }
    }
    return {letters,skipped:skipped+valid.size}
  } finally {
    lock.release()
  }
}

export class MailError extends Error {}
export function connectionOptions(input:unknown):ImapFlowOptions {
  const args=input as {email?:unknown,code?:unknown}
  const user=typeof args?.email==='string'?args.email.trim():''
  const pass=typeof args?.code==='string'?args.code.trim():''
  const provider=mailProvider(user)
  if(!provider||!isAddress(user)||user.length>254) throw new MailError('Enter a Gmail, iCloud, QQ or 163 address.')
  if(!pass||pass.length>256||/[\x00-\x1f\x7f]/.test(pass)) throw new MailError('Enter the app password or authorization code from your mail provider.')
  return {
    host:provider.host, port:993, secure:true,
    tls:{rejectUnauthorized:true,servername:provider.host,minVersion:'TLSv1.2'},
    auth:{user,pass:mailPassword(provider.host,pass)},
    clientInfo:{name:'Tudo Mail', version:'1.4.3', vendor:'Tudo'},
    disableAutoIdle:true, disableCompression:true,
    logger:false, logRaw:false, maxLiteralSize:maxMail, maxResponseSize:maxMail+65536,
    connectionTimeout:12000, greetingTimeout:10000, socketTimeout:18000
  }
}

export async function requestPreview(input:unknown, signal:AbortSignal,resolveProxy?:ResolveProxy,keepSource=false) {
  const options=connectionOptions(input)
  let client:ImapFlow|undefined
  const stopped=AbortSignal.any([signal,AbortSignal.timeout(40_000)])
  const close=()=>client?.close()
  stopped.addEventListener('abort',close,{once:true})
  try {
    stopped.throwIfAborted()
    client=await connectImap(options,stopped,resolveProxy)
    return await readRecent(client,stopped,keepSource)
  } catch(error) {
    if (stopped.aborted) throw new MailError('Fetch stopped. Check your connection and try again.')
    if (error && typeof error==='object' && 'authenticationFailed' in error && error.authenticationFailed)
      throw new MailError('Couldn’t sign in. Enable IMAP and check your app password.')
    throw new MailError('Couldn’t reach the mailbox. Check your connection, IMAP settings and app password, or import files instead.')
  } finally {
    stopped.removeEventListener('abort',close)
    close()
  }
}
