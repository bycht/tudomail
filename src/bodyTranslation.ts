import {translationLiteral,translationSensitive} from './translationApi.ts'
import type {SavedTranslation} from './translationCore.ts'

const address=/^(?:https?:\/\/|www\.|mailto:)\S+$|^\S+@\S+$/i
const literals=(s:string)=>JSON.stringify(s.match(translationLiteral)||[])
const trailingLink=/\s+(https?:\/\/\S+)$/i

// Old caches contain a translation of the text alternative. Use a line only
// if both sides still have the same boundaries and protected values. Never
// redistribute a paragraph across links or table cells by position.
export function bodyDictionary(saved?:SavedTranslation){
  const words=new Map<string,string>()
  const ambiguous=new Set<string>()
  function add(raw:string,translated:string){
    const key=raw.trim(),value=translated.trim()
    if(!key||!value||address.test(key)||ambiguous.has(key)||literals(key)!==literals(value))return
    if(words.has(key)&&words.get(key)!==value){words.delete(key);ambiguous.add(key)}
    else words.set(key,value)
  }
  for(const [source,result] of saved?.pairs||[]){
    const a=source.split(/\r?\n/),b=result.split(/\r?\n/)
    if(a.length!==b.length)continue
    a.forEach((s,i)=>{
      add(s,b[i])
      // fromHtml surrounds a link with spaces even at a line boundary.
      // The two translations need not use the same amount of whitespace.
      const from=s.trimEnd().match(trailingLink),to=b[i].trimEnd().match(trailingLink)
      if(from&&to&&from[1]===to[1])add(s.slice(0,from.index),b[i].slice(0,to.index))
    })
  }
  for(const [raw,value] of saved?.pairs||[]){
    const key=raw.trim()
    if(key&&value.trim()&&!address.test(key)&&literals(key)===literals(value.trim()))words.set(key,value.trim())
  }
  return words
}

export function bodyPhrases(texts:string[]){
  if(translationSensitive(texts.join(''))||translationSensitive(texts.join(' ')))return []
  return [...new Set(texts.map(s=>s.trim()).filter(s=>/\p{L}/u.test(s)&&!address.test(s)))]
}

// Retain the original text nodes. Switching language never recreates the
// sanitized document, changes a destination or resets an opened quotation.
export function bindBodyText(root:ShadowRoot){
  const nodes=new Map<Text,string>()
  const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
  for(let node=walker.nextNode() as Text|null;node;node=walker.nextNode() as Text|null){
    if(!node.data.trim()||node.parentElement?.closest('[data-alt],summary,pre,code,kbd,samp,[translate=no]'))continue
    nodes.set(node,node.data)
  }
  return {
    visible(){
      const texts:string[]=[]
      for(const [node,raw] of nodes){
        const parent=node.parentElement
        if(!parent||parent.closest('details:not([open])'))continue
        if(parent.checkVisibility&&!parent.checkVisibility({checkOpacity:true,checkVisibilityCSS:true}))continue
        texts.push(raw)
      }
      return bodyPhrases(texts)
    },
    apply(words?:Map<string,string>){
      for(const [node,raw] of nodes){
        const key=raw.trim(),translated=words?.get(key)
        const value=translated?raw.replace(key,()=>translated):raw
        if(node.data!==value)node.data=value
      }
    },
  }
}
