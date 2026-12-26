import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import {toast} from 'sonner'
import {language,tr} from './i18n.ts'
import {makeDraft,type Letter,type RemoteSource} from './model.ts'
import {show,updateLetters,useData} from './store.ts'
import {needsResponsiveRefresh,type MailBody} from './mailBody.ts'
import {plainLinkLabel,plainLinks} from './plainLinks.ts'
import {bindBodyText} from './bodyTranslation.ts'
import {renderLayout,type Pictures} from './bodyLayout.ts'
import './messageBody.css'

function openLink(event:Pick<MouseEvent,'preventDefault'>,url:string){
  if(url.startsWith('mailto:')){
    event.preventDefault()
    show({type:'compose',draft:{...makeDraft(),to:url.slice(7)}})
  }else if(window.breeze){
    event.preventDefault()
    void window.breeze.openMailLink(url).then(ok=>{
      if(!ok)toast.error(tr('Couldn’t open a browser. Copy the link to continue.'))
    })
  }
}

// Keep the original line breaks and punctuation in text-only messages.
function links(text:string){
  const items:ReactNode[]=[]
  let index=0
  for(const {index:start,lastIndex,url} of plainLinks(text,true)){
    const raw=text.slice(start,lastIndex),label=plainLinkLabel(raw,url)
    items.push(text.slice(index,start),url?<a key={start} href={url} title={label!==raw?raw:undefined} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" onClick={e=>openLink(e,url)}>{label}</a>:
      <span key={start} title={raw}>{label}</span>)
    index=lastIndex
  }
  items.push(text.slice(index))
  return items
}

function PlainBody({text}:{text:string}){
  const split=text.search(/\r?\n[ \t]*(?:On [^\n]{1,200}wrote:|\d{4}年[^\n]{1,120}写道[:：]|-{2,}\s*(?:Original Message|原始邮件)\s*-{2,}|>.*\r?\n>)/i)
  if(split<=0||!text.slice(0,split).trim())return <>{links(text||tr('(No text)'))}</>
  return <>{links(text.slice(0,split).trimEnd())}<details className="mail-quote">
    <summary aria-label={tr('Quoted text')} title={tr('Quoted text')}>•••</summary>
    <div>{links(text.slice(split).trimStart())}</div>
  </details></>
}

type BodyView={words?:Map<string,string>,collect:(fields:string[])=>void,authored:boolean}
function Layout({body,text,view}:{body:MailBody,text:string,view?:BodyView}){
  const host=useRef<HTMLDivElement>(null)
  const current=useRef<ReturnType<typeof renderLayout>|undefined>(undefined)
  const automatic=useData(s=>s.box==='local'&&s.autoMailImages===true)
  const binding=useRef<ReturnType<typeof bindBodyText>|undefined>(undefined)
  const collect=view?.collect
  const hasText=!!text
  const [pictures,setPictures]=useState<Pictures>()
  const [phase,setPhase]=useState<'busy'|'error'|'idle'>('idle')
  const [unreadable,setUnreadable]=useState<MailBody>()
  const lang=language()
  useLayoutEffect(()=>{
    const node=host.current
    if(!node)return
    let active=true
    try{
      const pending=current.current=renderLayout(node,body,openLink)
      setPictures(pending)
      setPhase('idle')
      if(!node.offsetHeight&&!pending.size&&hasText){
        // A message can consist entirely of an image without a declared
        // height. Its first layout is empty until the image is decoded.
        const images=Array.from(node.shadowRoot!.querySelectorAll('img'))
        void Promise.allSettled(images.map(img=>img.decode())).then(()=>{
          if(active&&node.clientWidth&&!node.offsetHeight)setUnreadable(body)
        })
      }
      if(collect){
        const root=node.shadowRoot!
        const bound=binding.current=bindBodyText(root)
        const scan=()=>{
          collect(bound.visible())
          setPictures(pending.visible())
        }
        collect(bound.visible())
        // Re-scan after a quote is expanded or a responsive variant changes.
        let width=node.clientWidth
        const resize=new ResizeObserver(()=>{
          if(width!==node.clientWidth){width=node.clientWidth;scan()}
        })
        resize.observe(node)
        root.addEventListener('toggle',scan,true)
        return ()=>{
          active=false
          current.current=undefined
          binding.current=undefined
          resize.disconnect()
          root.removeEventListener('toggle',scan,true)
        }
      }
    }catch{setUnreadable(body)}
    return ()=>{active=false;current.current=undefined}
  },[body,lang,hasText,collect])
  useLayoutEffect(()=>binding.current?.apply(view?.words),[body,lang,hasText,collect,view?.words])
  const load=window.breeze?.bodyImages
  async function displayImages(){
    const opened=current.current
    if(!load||!opened||phase==='busy')return
    const visible=opened.visible()
    const urls=[...visible.keys()].slice(0,32)
    if(!urls.length){setPictures(visible);return}
    setPhase('busy')
    try{
      const data=await load(urls)
      if(current.current!==opened)return
      urls.forEach((url,i)=>{
        const src=data[i]
        if(src)for(const apply of visible.get(url)!)apply(src)
      })
      const remaining=opened.visible()
      setPictures(remaining)
      setPhase(urls.some(url=>remaining.has(url))?'error':'idle')
    }catch{if(current.current===opened)setPhase('error')}
  }
  useEffect(()=>{
    if(!automatic||!load||!pictures?.size||phase!=='idle')return
    // Don't contact an image host during quick keyboard navigation.
    const timer=window.setTimeout(()=>void displayImages(),400)
    return ()=>window.clearTimeout(timer)
  },[automatic,load,pictures,phase])
  if(unreadable===body)return <PlainBody text={text}/>
  return <>
    {!!pictures?.size&&(!automatic||!load||phase==='error')&&<div className="mail-pictures" role="status">
      <span>{tr(!load?'External images are hidden.':phase==='error'?'Some images couldn’t load.':'Loading pictures may tell the sender you opened this email.')}</span>
      {load&&<button type="button" disabled={phase==='busy'} onClick={displayImages}>
        {tr(phase==='busy'?'Loading images…':phase==='error'?'Retry images':'Show images')}
      </button>}
    </div>}
    <div className="mail-layout" ref={host}/>
  </>
}

type Source=RemoteSource&{accountId?:string}
export function MessageBody({letter,text,source,plain,view}:{letter:Letter,text:string,source?:Source,plain:boolean,view?:BodyView}){
  const body=letter.bodyHtml
  const id=letter.id
  const {accountId,validity,uid,sent,limited}=source||{}
  const local=useData(s=>s.box==='local')
  const [saved,setSaved]=useState<{source:Blob,layout:MailBody}>()
  const layout=body instanceof Blob?(saved?.source===body?saved.layout:undefined):body
  const restore=body===undefined||!!layout&&needsResponsiveRefresh(layout)
  useEffect(()=>{
    if(!(body instanceof Blob))return
    let active=true
    void body.text().then(data=>{
      if(active)setSaved({source:body,layout:JSON.parse(data)})
    }).catch(()=>{/* Keep the text copy if the local body is unreadable. */})
    return ()=>{active=false}
  },[body])
  useEffect(()=>{
    const read=window.breeze?.mail?.readBody
    if(!restore||!local||!accountId||!uid||!validity||limited||!read)return
    // Debounce keyboard navigation. Leave the existing copy readable while
    // waiting, and only cache results for this exact account and message.
    let active=true
    const timer=setTimeout(async()=>{
      try{
        const result=await read({accountId,validity,uid,sent})
        if(!active||result.data===undefined||(body&&!result.data)||useData.getState().box!=='local')return
        updateLetters([id],l=>{
          const same=[{accountId:l.accountId,...l.remote},...l.copies||[]].some(s=>
            s.accountId===accountId&&s.uid===uid&&s.validity===validity&&s.sent===sent)
          return same&&l.bodyHtml===body?{...l,bodyHtml:result.data}:l
        })
      }catch{/* Offline. Try again the next time the message is opened. */}
    },180)
    return ()=>{active=false;clearTimeout(timer)}
  },[id,local,body,restore,accountId,validity,uid,limited,sent])
  return <div className="mail-text" dir="auto">{!plain&&!view?.authored&&layout?<Layout body={layout} text={text} view={view}/>:<PlainBody text={text}/>}</div>
}
