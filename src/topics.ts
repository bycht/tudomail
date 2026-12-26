import {conversations, parties, type ContactBook, type Conversation} from './contacts.ts'
import {moveLetter, type Inbox, type Letter} from './model.ts'
import {versions} from './versions.ts'
import {validMessageId} from './threadHeaders.ts'
import {selfMail} from './selfMail.ts'

export type Topic={
  key:string
  name:string
  people:Conversation[]
  letters:Letter[]
  addresses:string[]
  unread:number
}
export type Chat=Conversation|Topic
export const isTopic=(chat:Chat):chat is Topic=>'people' in chat

const prefix=/^(?:(?:re(?:\[\d{1,3}\])?|回复|回覆|答复|返信|aw|sv|rép|res)\s*[:：]\s*)+/i
export const subjectOf=(subject:string)=>subject.trim().replace(prefix,'').trim()
const mailbox=(l:Letter)=>l.mailboxId||l.accountId||''
const refs=(l:Letter)=>l.threadRefs||l.replyTargets
const scopes=(l:Letter)=>[{accountId:mailbox(l),threadId:l.remote?.threadId||l.sentThreadId},...(l.copies||[])]
const keyFor=(scope:string,id:string)=>scope+'\0'+id

// Only use the subject to recover an otherwise unlinked reply. Recurring
// notices and unrelated conversations with the same title stay separate.
function fallbackSubject(l:Letter){
  if(l.kind==='otp'||l.code||l.kind==='newsletter'||l.listId||l.inBriefing)return
  const name=subjectOf(l.subject).normalize('NFKC').toLowerCase().replace(/\s+/g,' ')
  if(!name||/^(?:\(no subject\)|\(无主题\)|\(件名なし\)|(?:fw|fwd|转发|転送)\s*:)/i.test(name))return
  return name
}

// List rows and action cards need the same people as chat, without having
// to build every discussion thread when opening Today.
function buildContacts(letters:Letter[],book?:ContactBook){
  const self=selfMail(letters)
  const people=conversations(letters,book,self)
  const contacts=new Map<string,Conversation[]>()
  for(const person of people)for(const l of person.letters){
    const list=contacts.get(l.id)
    if(list)list.push(person)
    else contacts.set(l.id,[person])
  }
  for(const [id,visible] of self.aliases){
    const group=contacts.get(visible)
    if(group)contacts.set(id,group)
  }
  return {self,people,contacts}
}

type ContactIndex={book?:ContactBook,index:ReturnType<typeof buildContacts>}
const contactIndices=new WeakMap<Letter[],ContactIndex>()
const trashIndices=new WeakMap<Letter[],ContactIndex>()
function contactIndex(letters:Letter[],book?:ContactBook,trash=false){
  const cache=trash?trashIndices:contactIndices
  const cached=cache.get(letters)
  if(cached&&cached.book===book)return cached.index
  // Resolve trashed mail as it would appear after restoration, without
  // introducing deleted participants into live conversations or counts.
  const visible=trash?letters.map(l=>l.folder==='trash'?moveLetter(l,'restore'):l):letters
  const index=buildContacts(visible,book)
  cache.set(letters,{book,index})
  return index
}

export function groupsForLetter(l:Letter,{letters,contacts}:Pick<Inbox,'letters'|'contacts'>){
  const people=contactIndex(letters,contacts,l.folder==='trash').contacts.get(l.id)
  return people?.filter(group=>group.manual||group.members.length>1)??[]
}

function buildIndex(letters:Letter[],book?:ContactBook){
  const {self,people,contacts}=contactIndex(letters,book)
  const {sentByTurn,turnId}=self
  // A sent message with several recipients is visible under each person,
  // but is a single turn in the discussion.
  const ordered=letters.filter(l=>l.folder!=='trash'&&!self.aliases.has(l.id)&&contacts.has(l.id)).sort((a,b)=>a.time-b.time)
  const parents=new Map(ordered.map(l=>[l.id,l.id]))
  function root(id:string){
    while(parents.get(id)!==id){
      const next=parents.get(id)!
      parents.set(id,parents.get(next)!)
      id=next
    }
    return id
  }
  function link(id:string,other?:string){
    if(!other)return
    other=turnId(other)
    if(!parents.has(other))return
    const a=root(id),b=root(other)
    if(a!==b)parents.set(a,b)
  }

  const ids=new Map<string,string|null>()
  for(const l of ordered){
    if(!validMessageId(l.messageId))continue
    for(const scope of scopes(l)){
      const key=keyFor(scope.accountId,l.messageId)
      // A reused ID cannot identify a particular parent.
      ids.set(key,ids.has(key)&&ids.get(key)!==l.id?null:l.id)
    }
  }
  const native=new Map<string,string>()
  const versionsById=versions(letters).root
  const hasParent=new Set<string>()
  const hasThread=new Set<string>()
  // Use each copy's own headers and account scope with the same visible ID.
  function connect(l:Letter,id:string){
    link(id,l.reference)
    link(id,versionsById.get(id))
    if(l.reference||refs(l)?.length)hasParent.add(id)
    for(const {accountId,threadId} of scopes(l)){
      if(threadId){
        hasThread.add(id)
        const key=keyFor(accountId,threadId)
        link(id,native.get(key))
        native.set(key,id)
      }
      for(const ref of refs(l)||[]){
        if(!validMessageId(ref))continue
        const key=keyFor(accountId,ref)
        const parent=ids.get(key)
        // Sibling replies can arrive before the original has been synced.
        if(parent===undefined)ids.set(key,id)
        else if(parent)link(id,parent)
      }
    }
  }
  for(const l of ordered){
    connect(l,l.id)
    const sent=sentByTurn.get(l.id)
    if(sent&&sent!==l)connect(sent,l.id)
  }

  // A headerless message can complete a thread, but must never bridge two
  // independently identified threads that happen to have the same subject.
  const identified=new Set<string>()
  for(const l of ordered){
    if(hasParent.has(l.id)||hasThread.has(l.id)||versionsById.has(l.id))
      identified.add(root(l.id))
  }
  const last=new Map<string,Letter>()
  for(const l of ordered){
    const title=fallbackSubject(l)
    if(!title)continue
    const keys=contacts.get(l.id)!.map(p=>keyFor(mailbox(l),keyFor(p.key,title)))
    const candidates=new Set<string>()
    for(const key of keys){
      const prior=last.get(key)
      last.set(key,l)
      if(!prior||hasParent.has(l.id)||l.time-prior.time>30*86400_000)continue
      if(!prefix.test(l.subject.trim())&&(sentByTurn.has(l.id)||sentByTurn.has(prior.id)||(l.folder==='sent')===(prior.folder==='sent')))continue
      candidates.add(root(prior.id))
    }
    if(candidates.size!==1)continue
    const [target]=candidates
    const current=root(l.id)
    if(identified.has(current)&&identified.has(target))continue
    if(identified.has(current))identified.add(target)
    link(current,target)
  }

  const groups=new Map<string,Letter[]>()
  for(const l of ordered){
    const key=root(l.id),items=groups.get(key)
    if(items)items.push(l)
    else groups.set(key,[l])
  }
  const topics:Topic[]=[]
  const byLetter=new Map<string,Topic>()
  for(const items of groups.values()){
    if(items.length<2||items.every(l=>l.kind==='otp'||l.code))continue
    if(items.every(l=>l.kind==='newsletter'&&!refs(l)?.length&&!l.replaces))continue
    const participants=new Set<Conversation>()
    const addresses=new Set<string>()
    let unread=0,name=''
    for(const l of items){
      for(const p of contacts.get(l.id)!)participants.add(p)
      for(const address of parties(l))addresses.add(address)
      if(l.folder!=='sent'&&!l.read)unread++
      if(!name&&l.subject!=='(No subject)')name=subjectOf(l.subject)
    }
    const topic={key:'topic:'+items[0].id,name,people:[...participants],letters:items,addresses:[...addresses],unread}
    topics.push(topic)
    for(const l of items)byLetter.set(l.id,topic)
  }
  topics.sort((a,b)=>b.letters.at(-1)!.time-a.letters.at(-1)!.time)
  // Links from Sent and drafts can still point to either local ID.
  for(const [id,visible] of self.aliases){
    const topic=byLetter.get(visible)
    if(topic)byLetter.set(id,topic)
  }
  return {people,topics,byLetter,contacts,turnId,sentByTurn}
}

const indices=new WeakMap<Letter[],{book?:ContactBook,index:ReturnType<typeof buildIndex>}>()
export function chatIndex(letters:Letter[],book?:ContactBook){
  const cache=indices.get(letters)
  if(cache&&cache.book===book)return cache.index
  const index=buildIndex(letters,book)
  indices.set(letters,{book,index})
  return index
}
