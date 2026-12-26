import {folderItems, getPhase, matchMail, type Letter} from './model.ts'
import {versions,expiredCode} from './versions.ts'
import {chatIndex,type Topic} from './topics.ts'
import {deliveredTo} from './identities.ts'
import type {ContactBook} from './contacts.ts'

export type InboxMode='list'|'topics'|'people'
export function inboxMode(value:unknown):InboxMode{
  return value==='topics'||value==='people'?value:'list'
}
export type InboxFilter='all'|'unread'|'action'|'attachment'|'discussion'
export type InboxRow={
  key:string
  // Only these messages belong to the inbox. Their conversation can include
  // replies from Sent, archived originals and other visible participants.
  members:Letter[]
  discussion?:Topic
  unread:number
}
export function makeInbox(letters:Letter[],book?:ContactBook,account?:string){
  const scoped=account?letters.filter(l=>deliveredTo(l,account)):letters
  const index=chatIndex(scoped,book)
  const rows=new Map<string,InboxRow>()
  const incoming=folderItems(scoped,'all')
  for(const l of incoming){
    const discussion=index.byLetter.get(l.id)
    const key=discussion?.key||'mail:'+l.id
    let row=rows.get(key)
    if(!row){
      row={key,discussion,members:[],unread:0}
      rows.set(key,row)
    }
    row.members.push(l)
    if(!l.read)row.unread++
  }
  return {index,incoming,rows:[...rows.values()],byId:new Map(scoped.map(l=>[l.id,l])),newer:versions(scoped).newer}
}

export type InboxModel=ReturnType<typeof makeInbox>
export function matchesFilter(l:Letter,filter:Exclude<InboxFilter,'discussion'>,now:number,newer:Map<string,Letter>){
  switch(filter){
    case 'all':return true
    case 'unread':return !l.read
    case 'attachment':return l.files?.some((_,i)=>!l.inlineFiles?.includes(i))
    case 'action':return !newer.has(l.id)&&!expiredCode(l,now)&&!l.invitation?.cancelled&&l.kind!=='read'&&
      (l.kind!=='newsletter'||l.result==='Confirmation needed')&&getPhase(l,now)!=='done'
  }
}

export function inboxResults(box:InboxModel,query:string,filter:InboxFilter,now:number){
  const q=query.trim()
  const results:{row:InboxRow,letter:Letter,hit?:Letter}[]=[]
  for(const row of box.rows){
    if(filter==='discussion'&&!row.discussion)continue
    const normal=filter==='all'||filter==='discussion'
    const letter=row.members.find(l=>(normal||matchesFilter(l,filter,now,box.newer))&&(!q||matchMail(l,q)))
    // Search through a discussion only when it has a current inbox entry.
    // Never make retired mail match an inbox-only "Unread" or "Needs action".
    const related=!letter&&normal&&q?row.discussion?.letters.findLast(l=>matchMail(l,q)):undefined
    if(letter||related)results.push({row,letter:letter||row.members[0],hit:related||((q||!normal)?letter:undefined)})
  }
  return results
}
