import type {ReactNode} from 'react'
import { Cal, BoxIcon, Gear, Plane, SafeIcon, GoldStar, Shine, Chats, MoonIcon } from '../icons.ts'
import Mail from 'kubai-icons-react/icons/mail'
import FileText from 'kubai-icons-react/icons/file-text'
import Zap from 'kubai-icons-react/icons/zap'
import UsersRound from 'kubai-icons-react/line/icons/users-round'
import { pictureRows, type ContactAvatar, type Conversation, type Member, type PictureTile } from '../contacts.ts'
import type { Letter } from '../model.ts'
import { Avatar, Monogram } from '../ui.tsx'
import { mascotUrl } from './characters/index.ts'
import { COLORS } from '../orca/catalog.ts'

export const icons={
  Mail:{Icon:Mail,color:'#4086ff'}, Cal:{Icon:Cal,color:'#f26572'},
  Plane:{Icon:Plane,color:'#458efa'}, BoxIcon:{Icon:BoxIcon,color:'#399e91'},
  Gear:{Icon:Gear,color:'#708baa'}, FileText:{Icon:FileText,color:'#578dff'},
  SafeIcon:{Icon:SafeIcon,color:'#28ad88'}, Star:{Icon:GoldStar,color:'#f3a632'},
  Zap:{Icon:Zap,color:'#ff8b39'}, Sparkles:{Icon:Shine,color:'#9362f6'},
  Chats:{Icon:Chats,color:'#4f8ef7'}, Moon:{Icon:MoonIcon,color:'#736fe8'}
}
export const memberName=(m:Member)=>m.profile.name||m.from||m.address

export function Picture({avatar,size,children}:{avatar?:ContactAvatar,size:number,children?:ReactNode}){
  const style={width:size,height:size}
  if(avatar?.kind==='image'&&/^data:image\/(webp|png|jpeg);base64,/.test(avatar.src))
    return <img className="avatar" style={style} src={avatar.src} alt="" draggable={false}/>
  if(avatar?.kind==='mascot'){
    const backgroundColor=/^#[0-9a-f]{6}$/i.test(avatar.color)?avatar.color:COLORS[0]
    return <img className="avatar portrait-character" alt="" draggable={false}
      style={{...style,backgroundColor}} src={mascotUrl(avatar.id,avatar.outfit)}/>
  }
  if(avatar?.kind==='icon'&&Object.hasOwn(icons,avatar.id)){
    const {Icon,color}=icons[avatar.id as keyof typeof icons]
    return <span className="avatar portrait-symbol" aria-hidden style={{...style,backgroundColor:avatar.color}}>
      <Icon size={size} color={color} trigger="none"/>
    </span>
  }
  return children
}

export function MemberPortrait({member,size,letter,original=false}:{member:Member,size:number,letter?:Letter,original?:boolean}){
  return <Picture avatar={original?undefined:member.profile.avatar} size={size}>
    <Avatar l={letter||{from:member.from||member.address,address:member.address,stamp:member.stamp}} size={size}/>
  </Picture>
}

export const compactPortrait=(size:number)=>size<=24

function Tile({tile,size}:{tile:PictureTile,size:number}){
  if('more' in tile){
    const count='+'+tile.more
    return <span className="avatar profile-more" dir="ltr" style={{fontSize:Math.min(22,64/count.length)+'cqi'}}>{count}</span>
  }
  const {member,initial}=tile
  return initial?<Monogram seed={member.id} size={size}>{initial}</Monogram>:<MemberPortrait member={member} size={size}/>
}

function MemberStack({members,size}:{members:Member[],size:number}){
  const compact=compactPortrait(size)
  const rows=pictureRows(members,compact)
  const overflow=members.length>4&&!compact
  const unit=Math.round(size*(overflow ? .46 : .4))
  return <span className="avatar profile-stack" aria-hidden data-overflow={overflow||undefined} style={{width:size,height:size}}>
    {rows.map((row,i)=><span className="profile-row" key={i}>
      {row.map(tile=><Tile key={'more' in tile?'more':tile.member.id} tile={tile} size={unit}/>)}
    </span>)}
  </span>
}

function DefaultPortrait({group,size}:{group:Conversation,size:number}){
  if(group.members.length>1)return <MemberStack members={group.members} size={size}/>
  // A mailbox filter can leave just one visible member of a saved group.
  if(group.manual)return <Monogram seed={group.key} size={size}><UsersRound size={size} trigger="none"/></Monogram>
  const {from,address}=group.primary
  return <Avatar l={{from:from||group.defaultName,stamp:group.stamp,address}} size={size}/>
}

export function Portrait({group,size=40}:{group:Conversation,size?:number}){
  const source=group.avatar?.kind==='source'?group.avatar:undefined
  const logo=source&&group.members.find(m=>m.id===source.id)
  if(logo)return <MemberPortrait member={logo} original={!source.follow} size={size}/>
  return <Picture avatar={group.avatar} size={size}>
    <DefaultPortrait group={group} size={size}/>
  </Picture>
}
