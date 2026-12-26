import type {Inbox,RemoteSource} from './model.ts'
import type {ThreadInfo,ThreadQuery} from './mailAccounts.ts'

export const threadBatchSize=100
export function missingThreads(box:Inbox,accountId:string){
  const pending:[Set<number>,Set<number>]=[new Set(),new Set()]
  const add=(source:RemoteSource)=>{
    if(source.threadId!==undefined)return
    const sent=!!source.sent
    const cursor=(sent?box.sentCursors:box.cursors)?.[accountId]
    if(source.validity===cursor?.validity)pending[+sent].add(source.uid)
  }
  for(const l of box.letters){
    if(l.folder==='trash')continue
    if(l.accountId===accountId&&l.remote)add(l.remote)
    for(const copy of l.copies||[])if(copy.accountId===accountId)add(copy)
  }
  const queries:ThreadQuery[]=[]
  for(const sent of [true,false]){
    const validity=(sent?box.sentCursors:box.cursors)?.[accountId]?.validity
    if(!validity)continue
    const uids=[...pending[+sent]].sort((a,b)=>b-a)
    for(let i=0;i<uids.length;i+=threadBatchSize)queries.push({accountId,sent,validity,uids:uids.slice(i,i+threadBatchSize)})
  }
  return queries
}

// Recheck UIDVALIDITY on return. The account could have been removed, or a
// copy in another mailbox could now be the primary source of the same email.
export function addThreadInfo(box:Inbox,query:ThreadQuery,rows:ThreadInfo[]):Inbox{
  const {accountId,validity,sent}=query
  if((sent?box.sentCursors:box.cursors)?.[accountId]?.validity!==validity)return box
  const requested=new Set(query.uids)
  const result=new Map(rows.map(row=>[row.uid,row]))
  let changed=false
  const matches=(s:RemoteSource)=>s.threadId===undefined&&s.validity===validity&&!!s.sent===sent&&requested.has(s.uid)
  const letters=box.letters.map(l=>{
    const primary=l.accountId===accountId&&l.remote&&matches(l.remote)
    const source=primary?l.remote:l.copies?.find(c=>c.accountId===accountId&&matches(c))
    if(!source)return l
    const item=result.get(source.uid)
    const threadId=item?.threadId??null
    changed=true
    return {...l,threadRefs:l.threadRefs||item?.refs,...(primary?{remote:{...source,threadId}}:
      {copies:l.copies!.map(copy=>copy===source?{...copy,threadId}:copy)})}
  })
  return changed?{...box,letters}:box
}
