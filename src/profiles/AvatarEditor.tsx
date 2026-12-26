// Adapted from stablyai/orca @ 74da4904af1e04cdeaad44a70a9176225fd363ba
// Copyright (c) 2026 Lovecast Inc. MIT, see ../orca/LICENSE.txt.
// Adapted from BotPicturePicker, BotPictureLook and AvatarGenerateFace for a mail profile.
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Popover } from '@base-ui/react/popover'
import Grid from 'kubai-icons-react/line/icons/layout-grid'
import { toast } from 'sonner'
import { pictureSources, type ContactAvatar, type Conversation, type Member, type PictureSource } from '../contacts.ts'
import { tr, type Message } from '../i18n.ts'
import { useData } from '../store.ts'
import { Button } from '../ui.tsx'
import { Pencil, Plus, Sparkles, Upload, RotateCcw } from '../icons.ts'
import { COLORS, OUTFITS, wornBotOutfit } from '../orca/catalog.ts'
import { MASCOTS, mascotBackground, mascotId } from './characters/index.ts'
import type { Character } from './characters/characters.ts'
import { icons, MemberStack, Picture, Portrait, MemberPortrait } from './Portrait.tsx'
import { AvatarCarousel } from './AvatarCarousel.tsx'
import { ACCEPT_IMAGES, BOT_AVATAR_TOO_SMALL, squareImage } from './avatarImage.ts'
import { pictureJobs as jobs, ideaFor, type Photo } from './pictureJobs.ts'

const outfits:Message[]=['No outfit','Tie','Detective','Hard hat','Reviewer','Night shift','Artist','Scientist','Party','Security guard']
const symbols=Object.keys(icons)
const characterNames:Record<Character,Message>={
  mail:'Tudo envelope',tabby:'Orange tabby',bot:'Pocket robot',penguin:'Penguin in a scarf',
  sprout:'Little sprout',cloud:'Sunny cloud',pup:'Floppy-eared puppy',ghost:'Little ghost',
  frog:'Green frog',bunny:'Pink bunny',star:'Winking star',otter:'Sea otter',planet:'Ringed planet',
  whale:'Blue whale',berry:'Sweet strawberry',panda:'Giant panda',cocoa:'Hot cocoa',
  octopus:'Pink octopus',chick:'Yellow chick',fox:'Red fox'
}
const agentLabel=(id:string)=>id==='codex'?'Codex':id==='grok'?'Grok':id
type Props={group:Conversation,member?:Member,label:string,value?:ContactAvatar,onChange:(value?:ContactAvatar)=>void}
const useJob=(owner:string)=>useSyncExternalStore(jobs.subscribe,()=>jobs.get(owner))

export function AvatarEditor(props:Props){
  const {group,member,value,label}=props
  const box=useData(s=>s.box)
  const personal=member?.id||(!group.manual&&group.members.length===1?group.primary.id:undefined)
  const owner=JSON.stringify([box,personal?'sender':'group',personal||group.key])
  const pending=useJob(owner)
  const job=value&&pending?.preview===value&&!pending.requestId?undefined:pending
  const [open,toggle]=useState(false)
  const active=!!job?.requestId
  const status=active?tr('Generating picture…'):job?.preview?tr('Picture ready for {0}',label):tr('Edit picture')
  return <Popover.Root open={open} onOpenChange={toggle}>
    <Popover.Trigger type="button" className="profile-pencil" aria-label={status} title={status}>
      {member?<MemberPortrait member={{...member,profile:{avatar:value}}} size={64}/>:<Portrait group={{...group,avatar:value}} size={64}/>}
      <span data-pending={!!job}>{job?<Sparkles size={15} className={active?'spinner':''}/>:<Pencil size={14}/>}</span>
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Positioner side="bottom" align="start" sideOffset={6} collisionPadding={10} className="picture-anchor">
        <Popover.Popup className="picture-picker" aria-label={tr('Edit picture')}>
          <Picker {...props} owner={owner} onChange={v=>{props.onChange(v);toggle(false)}}/>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  </Popover.Root>
}

function Picker({group,member,value,owner,onChange,label}:Props&{owner:string}){
  const api=window.breeze?.avatars
  const job=useJob(owner)
  const [page,setPage]=useState<'mascot'|'icon'|'image'|'generate'|'default'>(job?'generate':
    value?.kind==='source'||value?.kind==='stack'?'default':value?.kind??'mascot')
  const [id,setId]=useState(value?.kind==='mascot'?mascotId(value.id):MASCOTS[0])
  const [icon,setIcon]=useState(value?.kind==='icon'?value.id:symbols[0])
  const [customColor,tint]=useState(()=>{
    if(!value||!('color' in value)||!/^#[0-9a-f]{6}$/i.test(value.color))return
    if(value.kind==='mascot'&&value.color===mascotBackground(value.id))return
    return value.color
  })
  const [outfit,dress]=useState<string|undefined>(value?.kind==='mascot'?wornBotOutfit(value.outfit)??undefined:undefined)
  const [wardrobe,openWardrobe]=useState(false)
  const [gallery,showGallery]=useState(false)
  const browse=useRef<HTMLButtonElement>(null)
  const [photo,setPhoto]=useState<Photo|undefined>(value?.kind==='image'?value:undefined)
  const [error,warn]=useState('')
  const [reading,read]=useState(false)
  const [drag,setDrag]=useState(false)
  const [description,describe]=useState(job?.description||photo?.description||tr(ideaFor(label)))
  const input=useRef<HTMLInputElement>(null)
  const [agents,setAgents]=useState<string[]>()
  const [choice,choose]=useState('')
  const agent=choice||agents?.[0]||''
  const generating=page==='generate'
  const running=!!job?.requestId
  const current=generating?job?.preview:photo
  const mascot=page==='mascot'
  const colorFor=(key:string)=>customColor??(mascot?mascotBackground(key):COLORS[0])
  const color=colorFor(id)
  const stacked=!member&&group.members.length>1
  const [origin,setOrigin]=useState<PictureSource|'stack'|undefined>(
    value?.kind==='source'?value:stacked&&(value?.kind==='stack'||group.manual)?'stack':undefined)
  const image=page==='image'
  const nature=page==='default'
  const faces=mascot?MASCOTS:symbols
  const index=Math.max(0,faces.indexOf(mascot?id:icon))
  const original:ContactAvatar|undefined=origin==='stack'?group.manual?undefined:{kind:'stack'}:origin
  const avatar:ContactAvatar|undefined=generating||image?current:nature?original:
    mascot?{kind:'mascot',id,color,outfit}:{kind:'icon',id:icon,color}
  const stamp=useRef(0)
  useEffect(()=>{
    if(!api||!generating)return
    let mounted=true
    api.agents().then(list=>{if(mounted)setAgents(list)}).catch(()=>{if(mounted)setAgents([])})
    return ()=>{mounted=false}
  },[api,generating])
  async function upload(file?:File){
    if(!file||running)return
    const turn=++stamp.current
    read(true);warn('')
    try{
      const src=await squareImage(file)
      if(turn===stamp.current){setPhoto({kind:'image',src});setPage('image')}
    }catch(e){
      if(turn===stamp.current)warn(tr(e instanceof Error&&e.message===BOT_AVATAR_TOO_SMALL?'Use an image at least 128 px wide and tall.':'Choose a PNG, JPEG, WebP, AVIF or GIF up to 10 MB.'))
    }finally{if(turn===stamp.current)read(false)}
  }
  useEffect(()=>{
    function paste(event:ClipboardEvent){
      const file=event.clipboardData?.files[0]
      if(file){event.preventDefault();void upload(file)}
    }
    document.addEventListener('paste',paste)
    return ()=>document.removeEventListener('paste',paste)
  })
  const start=()=>{
    if(!api||!agent||!description.trim()||running||reading)return
    void jobs.run(api,owner,description.trim(),agent,ok=>{
      if(useData.getState().box!==JSON.parse(owner)[0])return
      if(ok)toast.success(tr('Picture ready for {0}',label))
      else toast.error(tr('Could not generate a picture.'))
    })
  }
  const failure=job?.error
  const trouble=failure==='usage-limit'?'Image generation limit reached. Try again later.':
    failure==='unavailable'||failure==='signed-out'?'Sign in to Codex or Grok on this computer.':
    failure==='timed-out'?'Generation timed out. Try again.':'Could not generate a picture.'
  const select=(mode:typeof page)=>{setPage(mode);openWardrobe(false);showGallery(false);warn('')}
  function chooseCharacter(next:Character){
    setId(next)
    showGallery(false)
    requestAnimationFrame(()=>browse.current?.focus({preventScroll:true}))
  }
  return <div className="picker-content" data-drag={drag}
    onDragOver={e=>{e.preventDefault();setDrag(true)}}
    onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node|null))setDrag(false)}}
    onDrop={e=>{e.preventDefault();e.stopPropagation();setDrag(false);void upload(e.dataTransfer.files[0])}}>
    <div className="picture-tabs">
      <button type="button" aria-pressed={mascot} onClick={()=>select('mascot')}>{tr('Characters')}</button>
      <button type="button" aria-pressed={page==='icon'} onClick={()=>select('icon')}>{tr('Icons')}</button>
      <button type="button" aria-pressed={nature} onClick={()=>select('default')}>{tr('Default picture')}</button>
      {photo&&<button type="button" aria-pressed={image} onClick={()=>select('image')}>{tr('Image')}</button>}
    </div>
    {nature?<div className="picture-defaults">
      {(!group.manual||member||!stacked)&&<button type="button" onClick={()=>setOrigin(undefined)} aria-pressed={!origin}>
        {member?<MemberPortrait member={member} original size={82}/>:<Portrait group={{...group,avatar:undefined}} size={82}/>}
        {tr('Original picture')}
      </button>}
      {stacked&&<button type="button" onClick={()=>setOrigin('stack')} aria-pressed={origin==='stack'}>
        <MemberStack members={group.members} size={82}/>{tr('Combined picture')}
      </button>}
      {stacked&&<div className="picture-logos">{pictureSources(group.members).map(({member:m,source})=>{
        const who=m.id===m.address?m.address:`${m.from} · ${m.address}`
        const title=tr(source.follow?'Current picture for {0}':'Original picture for {0}',who)
        const chosen=origin!=='stack'&&origin?.id===m.id&&(!m.profile.avatar||origin.follow===source.follow)
        return <button type="button" key={(source.follow?'current:':'original:')+m.id} aria-pressed={chosen}
          title={title} aria-label={title} onClick={()=>setOrigin(source)}>
          <MemberPortrait member={m} original={!source.follow} size={36}/>
        </button>
      })}</div>}
    </div>:generating||image?<div className="picture-preview">
      {running?<Button tone="quiet" onClick={()=>api&&jobs.cancel(api,owner)}><RotateCcw className="spinner" size={16}/>{tr('Cancel generation')}</Button>:
        current?<Picture avatar={current} size={112}/>:<Sparkles size={40}/>}
    </div>:<>
      {mascot&&gallery?<div className="outfit-options character-gallery" role="group" aria-label={tr('All characters')}
        onKeyDown={e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();chooseCharacter(id)}}}>
        {MASCOTS.map(key=><button key={key} type="button" aria-label={tr(characterNames[key])} title={tr(characterNames[key])}
          autoFocus={key===id} aria-pressed={key===id} onClick={()=>chooseCharacter(key)}>
          <Picture avatar={{kind:'mascot',id:key,color:colorFor(key),outfit}} size={48}/>
        </button>)}
      </div>:<AvatarCarousel faces={faces} index={index} onIndexChange={i=>mascot?setId(MASCOTS[i]):setIcon(symbols[i])}
        description={(mascot?tr(characterNames[id])+' · ':'')+tr('Picture {0} of {1}',index+1,faces.length)}
        render={key=><Picture avatar={mascot?{kind:'mascot',id:key,color:colorFor(key),outfit}:{kind:'icon',id:key,color}} size={112}/>}
        badge={mascot&&<>
          <button type="button" className="outfit-badge browse-characters" ref={browse}
            aria-label={tr('All characters')} title={tr('All characters')} onClick={()=>showGallery(true)}>
            <Grid size={16} trigger="none"/>
          </button>
          <button type="button" className="outfit-badge" aria-label={tr('Outfit')} title={tr('Outfit')} aria-expanded={wardrobe}
          onClick={()=>openWardrobe(!wardrobe)}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M9.5 6a2.5 2.5 0 1 1 4 2L12 9v1l9 6a1.1 1.1 0 0 1-.5 2H3.6a1.1 1.1 0 0 1-.6-2l9-6"/>
          </svg>
        </button></>}/>}
      <div className="picture-colors" role="group" aria-label={tr('Background color')}>
        {COLORS.map(swatch=><button key={swatch} type="button" aria-pressed={swatch===color}
          aria-label={swatch} style={{backgroundColor:swatch}} onClick={()=>tint(swatch)}/>)}
        <label title={tr('Custom color')} style={COLORS.includes(color)?undefined:{backgroundColor:color}}><Plus size={14}/>
          <input type="color" value={color} aria-label={tr('Custom color')} onChange={e=>tint(e.target.value)}/></label>
      </div>
      {mascot&&!gallery&&wardrobe&&<div className="outfit-options">
        {[undefined,...OUTFITS].map((item,i)=><button type="button" key={i} aria-pressed={outfit===item} aria-label={tr(outfits[i])}
          title={tr(outfits[i])} onClick={()=>dress(item)}><Picture size={43} avatar={{kind:'mascot',id,color,outfit:item}}/></button>)}
      </div>}
    </>}
    {generating&&<div className="picture-ai">
      <textarea autoFocus aria-label={tr('Describe the picture')} maxLength={500} value={description} readOnly={running}
        onChange={e=>describe(e.target.value)} onKeyDown={e=>{
          if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();start()}
        }}/>
      <div className="picture-run">
        {agent?<select aria-label={tr('Image generator')} value={agent} disabled={running} onChange={e=>choose(e.target.value)}>
          {agents?.map(a=><option value={a} key={a}>{agentLabel(a)}</option>)}</select>:
          <small>{tr(!api?'AI pictures require the desktop app.':agents?'Sign in to Codex or Grok on this computer.':'Checking available tools…')}</small>}
        {agent&&<Button tone="soft" busy={running} disabled={!description.trim()||reading} onClick={start}>
          {tr(running?'Generating picture…':current?'Generate again':'Generate picture')}
        </Button>}
      </div>
      {failure&&failure!=='canceled'&&<small role="alert">{tr(trouble)}</small>}
      {agent&&<small>{tr('Only the description is sent to {0}.',agentLabel(agent))}</small>}
    </div>}
    {error&&<small role="alert">{error}</small>}
    <input ref={input} type="file" accept={ACCEPT_IMAGES} hidden onChange={e=>{void upload(e.target.files?.[0]);e.target.value=''}}/>
    <div className="picture-tools">
      {generating&&current&&!running?<Button tone="quiet" onClick={()=>{jobs.discard(owner);select('mascot')}}>{tr('Discard')}</Button>:
        <Button tone="quiet" disabled={running} busy={reading} title={tr('Upload, paste or drop an image')} onClick={()=>input.current?.click()}><Upload size={16}/>{tr('Upload')}</Button>}
      {!generating&&<Button tone="quiet" className="ai-picture-btn" onClick={()=>select('generate')}><Sparkles size={16}/>{tr(job?'View result':'Generate')}</Button>}
      <i/>
      {(!generating||current)&&<Button tone="main" disabled={reading||running} onClick={()=>{
        if(!job?.preview)jobs.discard(owner)
        onChange(avatar)
      }}>{tr(nature&&!avatar?'Restore default':'Use picture')}</Button>}
    </div>
  </div>
}
