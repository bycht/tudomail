import type {Letter} from './model.ts'

export const validMessageId=(id:unknown):id is string=>
  typeof id==='string'&&/^<[^<>\s\x00-\x1f\x7f]{1,250}>$/.test(id)
export const maxReferences=64

// Retain the root as well as the most recent parents of a long discussion.
// A partially synced mailbox may have only the first message and a late reply.
function chain(ids:string[]){
  const values=[...new Set(ids)]
  if(!values.length)return
  return values.length>maxReferences?[values[0],...values.slice(1-maxReferences)]:values
}

// Thread membership is independent of whether this reply can stop a reminder.
// Lists, sent mail and automatic replies may all carry useful References.
export function threadReferences(headers:{key:string,value:string}[]){
  const ancestors:string[]=[],parents:string[]=[]
  for(const {key,value} of headers){
    if(key!=='references'&&key!=='in-reply-to')continue
    const ids=value.match(/<[^<>\s\x00-\x1f\x7f]{1,250}>/g)
    if(ids){
      const target=key==='references'?ancestors:parents
      target.push(...(chain(ids)||[]))
    }
  }
  return chain([...ancestors,...parents])
}

export function referencesFor(parent?:Letter){
  if(!validMessageId(parent?.messageId))return
  const previous=parent.threadRefs||parent.replyTargets||[]
  return chain([...previous.filter(id=>validMessageId(id)&&id!==parent.messageId),parent.messageId])
}
