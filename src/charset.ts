// Mail that names the wrong charset, or none. What can be proved is put right by itself,
// the rest stays as it came until the reader picks another one.
export const charsets=['gb18030','big5','shift_jis','utf-8'] as const
export type Charset=typeof charsets[number]
export const isCharset=(value:unknown):value is Charset=>charsets.includes(value as Charset)

const binary=(bytes:Uint8Array)=>{
  let text=''
  for(let i=0;i<bytes.length;i+=8192)text+=String.fromCharCode(...bytes.subarray(i,i+8192))
  return text
}
const bytesOf=(text:string)=>Uint8Array.from(text,c=>c.charCodeAt(0))
const word=(raw:string,charset:string)=>'=?utf-8?B?'+btoa(binary(new TextEncoder().encode(new TextDecoder(charset).decode(bytesOf(raw)))))+'?='

/** The same message as if it had named this charset. Bytes of the body are left alone. */
export function recode(raw:ArrayBuffer|string,charset:string):Uint8Array<ArrayBuffer>{
  let text=binary(typeof raw==='string'?new TextEncoder().encode(raw):new Uint8Array(raw))
  text=text.replace(/^(content-type:[ \t]*(?:\r?\n[ \t]+)?text\/[\w.+-]+)((?:[^\r\n]|\r?\n[ \t])*)/gim,
    (_,type:string,rest:string)=>type+rest.replace(/;\s*charset\s*=\s*(?:"[^"]*"|[^\s;]+)/gi,'').trimEnd()+`; charset="${charset}"`)
  const end=text.search(/\r?\n\r?\n/),split=end<0?text.length:end
  let head=text.slice(0,split)
  if(!/^content-type:/im.test(head))head+=`\r\nContent-Type: text/plain; charset="${charset}"`
  // Headers written as plain bytes, and encoded words that do not say what they are.
  head=head.replace(/^(subject|from|to|cc|reply-to):((?:[^\r\n]|\r?\n[ \t])*)/gim,(_,key:string,value:string)=>key+': '+
    value.replace(/=\?(?:unknown|unknown-8bit|x-unknown|us-ascii)\?/gi,`=?${charset}?`)
      .replace(/(\s*)([^<>",\r\n]*[\x80-\xff][^<>",\r\n]*?)(?=\s*(?:[<>",\r\n]|$))/g,(__,space:string,part:string)=>space+word(part.trim(),charset)).trim())
  return bytesOf(head+text.slice(split))
}

// UTF-8 read as GBK keeps producing the same few characters, and read as Latin-1 the same pairs.
const wrongHan=/[锟斤拷锛銆鐨鏄鍦涓浠绛鎴浣鍙鍥鍚鏈鎮杩璇缁鑳绗鈥]/g,wrongLatin=/[\u00c2-\u00f4][\u0080-\u00bf\u20ac\u201a-\u203a\u02c6\u02dc\u0152\u0153\u0160\u0161\u0178\u017d\u017e\u0192]/g
const count=(text:string,what:RegExp)=>text.match(what)?.length||0
/** True when the text shows signs of having been read with the wrong charset. */
export function garbled(text:string){
  const sample=text.slice(0,6000),other=count(sample,/[^\x00-\x7f]/g)
  if(other<4)return false
  // Letters with accents hardly ever follow each other. Chinese read as Latin-1 is nothing else.
  const runs=sample.match(/[\u0080-\u00ff\u0152-\u0192\u02c6\u02dc\u2013-\u203a\u20ac\u2122]{4,}/g)?.reduce((n,s)=>n+s.length,0)||0
  return runs/other>.5||count(sample,/\ufffd/g)/other>.03||count(sample,wrongHan)/other>.14||count(sample,wrongLatin)*2/other>.5
}
const common=/[\u3040-\u30ff，。、！？：；「」“”（）的一是不了在有我你他好请這这来來们們为為和要会會可以上下大中小人年月日时時分天公司收到信件邮郵谢謝您回复複已将將到就说說都对對没沒过過看开開发發关關于於与與或如果现現能]/g
/** How much it reads like a language, from 0 to 1. */
export const readable=(text:string)=>{
  const sample=text.slice(0,6000),other=count(sample,/[^\x00-\x7f]/g)
  return other?count(sample,common)/other:0
}
/** The charset that makes sense of these words, if exactly one does so clearly. */
export function betterCharset(read:(charset:Charset)=>string|undefined):Charset|undefined{
  let best:{charset:Charset,score:number}|undefined
  // Bytes that are valid UTF-8 are UTF-8. The others are told apart by how they read.
  for(const charset of ['utf-8','gb18030','big5','shift_jis'] as const){
    const text=read(charset)
    if(!text||garbled(text))continue
    const score=readable(text)+(charset==='utf-8'?.3:0)
    if(score>.18&&(!best||score>best.score))best={charset,score}
  }
  return best?.charset
}
