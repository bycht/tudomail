import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {language,tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {updateLetters,useData} from '../store.ts'
import {needsResponsiveRefresh,type MailBody} from '../mailBody.ts'
import {bindBodyText} from '../bodyTranslation.ts'
import {renderLayout,type Pictures} from '../bodyLayout.ts'
import {markBody} from './marks.ts'
import {Icon} from '../design/icons.tsx'
import {Btn} from '../ui/parts.tsx'
import {Note} from './Strips.tsx'
import {peek} from './Text.tsx'

// The sender's own layout, cleaned and kept inside a shadow root.
/** alone: there is nothing but pictures, so no card could be made. It puts the letter on Today by hand. */
type Props={body:MailBody,words?:Map<string,string>,marks?:string[],hasText:boolean,collect:(fields:string[])=>void,onBlank:()=>void,alone?:()=>void}
const openLink=(event:Event,url:string)=>{
  event.preventDefault()
  const link=event.composedPath().find((el):el is HTMLAnchorElement=>el instanceof HTMLAnchorElement)
  if(link)peek(link,url,link.textContent?.trim()||url)
}
export function Rich({body,words,marks,hasText,collect,onBlank,alone}:Props){
  const host=useRef<HTMLDivElement>(null)
  const current=useRef<ReturnType<typeof renderLayout>|undefined>(undefined)
  const binding=useRef<ReturnType<typeof bindBodyText>|undefined>(undefined)
  const automatic=useData(s=>s.box==='local'&&s.autoMailImages===true)
  const [pictures,setPictures]=useState<Pictures>()
  const [phase,setPhase]=useState<'busy'|'error'|'idle'>('idle')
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
          if(active&&node.clientWidth&&!node.offsetHeight)onBlank()
        })
      }
      const root=node.shadowRoot!,bound=binding.current=bindBodyText(root)
      const scan=()=>{collect(bound.visible());setPictures(pending.visible())}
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
    }catch{onBlank()}
    return ()=>{active=false;current.current=undefined}
  },[body,lang,hasText,collect])
  useLayoutEffect(()=>{
    binding.current?.apply(words)
    return markBody(host.current?.shadowRoot,marks)
  },[body,lang,hasText,collect,words,marks])
  const load=window.breeze?.bodyImages
  async function show(){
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
    const timer=setTimeout(()=>void show(),400)
    return ()=>clearTimeout(timer)
  },[automatic,load,pictures,phase])
  const n=pictures?.size||0,hole=!hasText&&!!n&&phase!=='busy'
  return <>
    {alone&&<Note icon="Sparkles" text={tr('The words are in a picture. AI cannot read them, so there is no card')} acts={[[tr('Add to Today myself'),alone]]}/>}
    {hole?<div className="tk-pic-hole"><Icon name="Photo"/><span>{phase==='error'?tr('The picture did not come through'):tr('The whole email is one picture, and it is not loaded')}</span>{load&&<Btn onClick={()=>void show()}>{phase==='error'?tr('Retry'):tr('Show pictures')}</Btn>}</div>:phase==='busy'?<Note busy text={tr('Loading pictures')}/>:!!n&&phase==='error'?<Note icon="Photo" text={n===1?tr('A picture did not come through'):tr('{0} pictures did not come through',n)} acts={[[tr('Retry'),()=>void show()]]}/>:
      !!n&&!(automatic&&load)&&<Note icon="Photo" text={tr('Pictures are not loaded. The sender does not know you have read this')} acts={load?[[tr('Show pictures'),()=>void show()]]:[]}/>}
    <div className="tk-rich" ref={host} hidden={hole}/>
  </>
}

/** The layout of a letter. Older copies are completed from the mailbox when it is open. */
export function useLayoutOf(l:Letter):MailBody|undefined{
  const body=l.bodyHtml,id=l.id
  const {accountId,validity,uid,sent,limited}={accountId:l.accountId,...l.remote}
  const local=useData(s=>s.box==='local')
  const [saved,setSaved]=useState<{source:Blob,layout:MailBody}>()
  const layout=body instanceof Blob?(saved?.source===body?saved.layout:undefined):body??undefined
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
  return layout
}
