import {LinkifyIt} from 'linkify-it'
import {bodyLink} from './mailBody.ts'

// Parse credentials as part of the URL so bodyLink rejects the whole address.
// Use the library's host/path matcher for www links, including newer TLDs.
const matcher=new LinkifyIt({urlAuth:true}).add('www.',{
  validate:(text,pos,self)=>self.testSchemaAt(text,'//',pos),
  normalize:match=>{match.url='https://'+match.raw},
})

// Long delivery URLs often contain a recipient-specific token. Keep their
// destination intact and show the actual host, never a guessed redirect.
export function plainLinkLabel(raw:string,url:string){
  if(url&&(raw.length<=96||url.startsWith('mailto:')))return raw
  try{
    const address=new URL(url||(/^www\./i.test(raw)?'https://'+raw:raw))
    if(address.protocol==='https:'||address.protocol==='http:')return address.host+'/…'+(url?' ↗':'')
  }catch{/* Preserve unrecognized prose. */}
  return raw
}

// Read-only excerpts should lead with the message, not a delivery URL.
// Keep an inline host for context and a fallback for URL-only messages.
export function plainPreview(text:string){
  if(!/(?:https?:\/\/|www\.)/i.test(text))return text
  let value='',cursor=0,fallback=''
  for(const {index,lastIndex,url} of plainLinks(text,true)){
    if(url&&lastIndex-index<=96)continue
    const raw=text.slice(index,lastIndex)
    const label=plainLinkLabel(raw,'')
    if(label===raw)continue
    const start=text.lastIndexOf('\n',index)+1
    const next=text.indexOf('\n',lastIndex)
    const end=next<0?text.length:next+1
    const left=text.slice(start,index).trim(),right=text.slice(lastIndex,end).trim()
    if(!left&&!right||left==='<'&&right==='>'){
      value+=text.slice(cursor,start)
      fallback||=label
      cursor=end
    }else{
      value+=text.slice(cursor,index)+label
      cursor=lastIndex
    }
  }
  return cursor?(value+text.slice(cursor)).trim()||fallback:text
}

// Some text alternatives wrap a long token onto lines of its own. Do not
// navigate to a truncated prefix or invent a URL by joining separate lines.
const continuation=/\r?\n[ \t]*[\w%+/=-]{24,}(?=[ \t]*(?:\r?\n|$|[>，。；？！）】]|[.,;!?](?:\s|$)))/y
export function* plainLinks(text:string,includePlaceholders=false){
  // Keep UTF-16 offsets intact when Chinese prose directly touches a link.
  const scan=text.replace(/[，。：；？！、（）【】]/g,' ')
    .replace(/(^|\s)\p{Script=Han}+(?=https?:\/\/|www\.)/giu,c=>' '.repeat(c.length))
  let count=0,end=0
  for(const match of matcher.match(scan)||[]){
    if(match.index<end)continue
    const checked=bodyLink(match.url)
    const web=/^https?:\/\//i.test(match.url)
    end=match.lastIndex
    if(web&&/[\w%+=-]{24}$/.test(match.raw)){
      continuation.lastIndex=end
      while(continuation.test(text))end=continuation.lastIndex
    }
    const clipped=end!==match.lastIndex||web&&(checked||match.url).length>4096
    if(clipped){
      if(!includePlaceholders)continue
      yield {index:match.index,lastIndex:end,url:''}
    }else if(checked)yield {index:match.index,lastIndex:end,url:checked}
    else continue
    if(++count===500)break
  }
}
