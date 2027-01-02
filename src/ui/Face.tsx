import type {ReactNode} from 'react'
import clsx from 'clsx'
import type {Letter,Stamp} from '../model.ts'
import type {ContactAvatar,Conversation} from '../contacts.ts'
import {senderIdentity,sheetSide} from '../senders.ts'
import {isCompany,talkFor} from '../lists.ts'
import {demoAddress} from '../seed.ts'
import {profileName,useData,useInbox} from '../store.ts'
import {tr} from '../i18n.ts'
import {useSenderLogo} from '../SenderMark.tsx'
import paths from '../assets/senders.json'
import figma from '../assets/figma.svg'
import claude from '../assets/claude.svg'
import openai from '@lobehub/icons-static-svg/icons/openai.svg'
import '../assets/sender-logos.css'

// One mark per sender: what the reader chose, then the real logo, then the first letter.
// Companies are square and people round. There are no photos of people.
export type Who={name:string,address?:string,avatar?:ContactAvatar,stamp?:Stamp,company?:boolean,me?:boolean}
export type FaceSize=18|24|28|32|36|40|56|64|72|96
const paints:Record<keyof typeof paths,[string,string]>={
  github:['#20212a','#fff'],notion:['#fff','#151515'],linear:['#6666ed','#fff'],dribbble:['#fd82b2','#a11255'],producthunt:['#ff643c','#fff'],
  medium:['#111','#fff'],substack:['#ff702b','#fff'],apple:['#f3f4f7','#191a1e'],raycast:['#1a1c20','#ff635f'],stripe:['#615cff','#fff'],vercel:['#16181a','#fff'],
}
export const firstLetter=(name:string)=>(name.match(/[\p{L}\p{N}]/u)?.[0]||'?').toUpperCase()
/** What stands for a mail service. */
export const serviceMark=(name:string)=>name==='iCloud'?'i':name==='网易 163'?'易':firstLetter(name)

function Logo({stamp,icon,size}:{stamp?:Stamp,icon?:number,size:number}){
  if(stamp==='figma'||stamp==='claude'||stamp==='openai')return <img className={'tk-logo is-'+stamp} src={{figma,claude,openai}[stamp]} alt=""/>
  if(stamp&&stamp in paints){
    const key=stamp as keyof typeof paths,[background,color]=paints[key]
    return <span className="tk-logo" style={{background,color}}><svg viewBox="0 0 24 24" width={size*.56} height={size*.56} fill="currentColor"><path d={paths[key]}/></svg></span>
  }
  const offset=(n:number)=>(n%sheetSide)*100/(sheetSide-1)+'%'
  return <i className={'tk-logo sender-sheet-'+Math.floor(icon!/(sheetSide**2))} style={{backgroundSize:sheetSide*100+'%',backgroundPosition:offset(icon!)+' '+offset(Math.floor(icon!/sheetSide))}}/>
}
/** The classes and content of a mark that was chosen by hand. */
export function worn(avatar:ContactAvatar|undefined):{className:string,children?:ReactNode,style?:React.CSSProperties}|undefined{
  switch(avatar?.kind){
    case 'mark':return {className:`is-mark mk-${avatar.mark} dy-${avatar.dye}`}
    case 'word':return {className:'is-dye dy-'+avatar.dye,children:avatar.word}
    case 'glyph':return {className:'is-mark dy-'+avatar.dye,style:{'--m':`url("${avatar.src}")`} as React.CSSProperties}
    case 'image':return /^data:image\/(webp|png|jpeg);base64,/.test(avatar.src)?{className:'',children:<img src={avatar.src} alt="" draggable={false}/>}:undefined
  }
}
export function Face({who,size,className,f}:{who:Who,size:FaceSize,className?:string,f?:string}){
  const sender=who.address&&!who.me?senderIdentity(who.address,who.name):{}
  const stamp=who.stamp||sender.stamp
  const logo=useSenderLogo(sender.stamp||sender.icon!==undefined?undefined:sender.lookup)
  const chosen=worn(who.avatar)
  const company=who.company??(!!who.address&&isCompany(who.address,who.name))
  const art=chosen?.children??(stamp||sender.icon!==undefined?<Logo stamp={stamp} icon={sender.icon} size={size}/>:logo?<img src={logo} alt=""/>:firstLetter(who.name))
  return <span className={clsx('tk-av','is-'+size,company&&!who.me&&'is-org',who.me&&!chosen&&'is-me',chosen?.className,className)} style={chosen?.style} data-f={f} aria-hidden="true">
    {chosen?chosen.children:art}
  </span>
}
/** Who a letter is from, or who it went to, with the name the reader gave them. */
export function useWho(l:Letter|undefined):Who{
  const box=useInbox(),mine=useData(s=>s.face)
  if(!l)return {name:''}
  return whoOf(l,talkFor(box,l),mine)
}
export function whoOf(l:Letter,talk:Conversation|undefined,mine?:ContactAvatar,other=true):Who{
  const sent=l.folder==='sent'||l.previous==='sent'
  if(sent&&(!other||l.to===l.address))return {name:l.from,address:l.address,me:true,avatar:mine}
  const member=talk?.members.length===1?talk.members[0]:talk?.members.find(m=>m.address===(sent?l.to||'':l.address).toLowerCase())
  const name=member?.profile.name||talk?.profile.name||(sent?l.toName||member?.from||l.to?.split('@')[0]||'':l.from)
  return {name,address:sent?l.to?.split(/[,;]/)[0].trim():l.address,stamp:l.stamp,company:l.company,
    avatar:member?.profile.avatar||talk?.avatar}
}
export function talkWho(talk:Conversation,self=false,mine?:ContactAvatar):Who{
  const source=talk.avatar?.kind==='source'?talk.avatar:undefined
  const member=source&&talk.members.find(m=>m.id===source.id)
  return self?{name:profileName()||tr('Me'),address:demoAddress,me:true,avatar:mine??useData.getState().face}:
    {name:talk.name,address:(member||talk.primary).address,stamp:(member||talk.primary).stamp||talk.stamp,avatar:member?member.profile.avatar:talk.avatar,
      company:talk.letters.some(l=>l.company)||undefined}
}
