import {language,tr} from './i18n.ts'
import {now} from './clock.ts'
import {calendarDay} from './schedule.ts'
import {shownInbox,updateLetters,useData} from './store.ts'
import {look,view,type Anchor,type MenuItem} from './view.ts'
import {play} from './design/motion.ts'
import {clockOf,dayWord,weekdayOf} from './when.ts'
import {addToday,canPin,canTick,isNew,isPinned,later,pin,putBack,star,tick,toggleRead,trash} from './done.ts'
import {open} from './nav.ts'
import {isDone,isDraftId,isSelf,isTalk,isTopicId,talkById,within} from './lists.ts'
import {taskOf} from './board.ts'
import {forward,replyTo} from './pen.ts'
import {flipPlain,plainShown,translateAgain} from './reader/state.ts'
import {translateOnce} from './reader/display.ts'
import {foreignTo,writtenLabel} from './translationCore.ts'
import {translationConnected} from './translation.ts'
import {toast} from './toast.ts'
import type {Origin} from './view.ts'

// Menus are data. ui/Menu.tsx draws them next to the thing they belong to.
export const anchor=(el:Element):Anchor=>{const r=el.getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height}}
type Options={width?:number,name?:string,owner?:string,at?:Anchor,keep?:boolean}
export function openMenu(from:Element|Anchor,items:MenuItem[],{width=232,name='',owner,at,keep}:Options={}){
  view({menu:{items,at:at??('getBoundingClientRect' in from?anchor(from):from),width,name,owner},...(keep?{}:{popup:undefined})})
}
export function shutMenu(){
  const {menu}=look()
  if(!menu||menu.leaving)return
  const el=document.querySelector('.tk-float-menu')
  play(el,[{opacity:1,transform:'none'},{opacity:0,transform:'scale(.96)'}],{duration:110,easing:'ease-in'},{fill:'forwards'})
  setTimeout(()=>{if(look().menu===menu)view({menu:undefined})},100)
}
const at=(offset:number,hour:number)=>{const d=new Date(calendarDay(now(),offset));d.setHours(hour);return +d}
const capital=(words:string)=>words.charAt(0).toUpperCase()+words.slice(1)
/** Moments that are worth one click. */
export function moments():{label:string,time:number}[]{
  const t=now(),day=new Date(t).getDay(),list:{label:string,time:number}[]=[]
  if(at(0,20)-t>30*60_000)list.push({label:tr('Tonight'),time:at(0,20)})
  list.push({label:tr('Tomorrow morning'),time:at(1,9)},{label:dayWord(at(2,9),t),time:at(2,9)})
  const monday=(8-day)%7||7
  if(monday>2)list.push({label:capital(tr('next {0}',weekdayOf(at(monday,9)))),time:at(monday,9)})
  return list
}
export function laterMenu(from:Element,ids:string[],owner?:string,where?:Anchor){
  const place=where??anchor(from)
  openMenu(from,[...moments().map(({label,time}):MenuItem=>({label,sub:clockOf(time),go:()=>later(ids,time,language()==='en'?undefined:label+' '+clockOf(time))})),{rule:true},
    {label:tr('Pick a time'),icon:'CalendarDays',go:()=>view({menu:undefined,popup:{kind:'when',at:place,title:tr('See it later'),go:t=>later(ids,t)}})}],
    {width:200,name:tr('Later'),owner,at:place})
}
export function kindMenu(from:Element|Anchor,id:string){
  view({menu:undefined,popup:{kind:'kind',at:'getBoundingClientRect' in from?anchor(from):from,id}})
}
/** Remind when a sent message stays without an answer. */
export function watchMenu(from:Element,id:string){
  const place=anchor(from)
  const set=(due:number)=>{
    updateLetters([id],{followUp:{due}})
    view({menu:undefined,popup:undefined})
    toast(tr('You’ll hear about it if there is no answer by then'),{icon:'Bell'})
  }
  openMenu(from,[...[1,3,7].map((n):MenuItem=>({label:tr(n===1?'No answer in 1 day':'No answer in {0} days',n),sub:dayWord(at(n,17),now()),go:()=>set(at(n,17))})),{rule:true},
    {label:tr('Pick a time'),icon:'CalendarDays',go:()=>view({menu:undefined,popup:{kind:'when',at:place,title:tr('Remind me without an answer'),go:set}})}],{width:200,name:tr('Remind me without an answer')})
}
// Pinning and read state appear in every menu of a line, and say the opposite once set.
function marks(id:string):MenuItem[]{
  const letters=within(shownInbox(),id,now())
  if(letters.length&&letters.every(isDone))return []
  const up=isPinned(id),fresh=isNew(id)
  return [...(canPin(id)?[{label:up?tr('Unpin'):tr('Pin'),icon:up?'BarsArrowDown':'BarsArrowUp',kbd:'P',go:()=>pin(id)} as MenuItem]:[]),
    ...(letters.some(l=>l.folder!=='sent')?[{label:fresh?tr('Mark as read'):tr('Mark as unread'),icon:fresh?'EnvelopeOpen':'Envelope',kbd:'U',go:()=>toggleRead(id)} as MenuItem]:[])]
}
export function moreMenu(from:Element,id:string){
  const box=shownInbox(),s=look()
  if(isTalk(id)){
    const talk=talkById(box,id)
    if(!talk)return
    openMenu(from,[...marks(id),{rule:true},{label:tr('Rename'),icon:'PencilSquare',go:()=>view({person:true,panel:{kind:'name',key:talk.key}})},
      {label:tr('Change picture'),icon:'FaceSmile',go:()=>view({panel:{kind:'face',key:talk.key,name:talk.name}})},{rule:true},
      {label:tr('Merge with someone'),icon:'Users',go:()=>view({panel:{kind:'merge',key:talk.key}})},
      ...(talk.members.length>1?[{label:tr('Split off an address'),icon:'ArrowsPointingOut',go:()=>view({panel:{kind:'split',key:talk.key}})} as MenuItem]:[])],{name:tr('More')})
    return
  }
  const l=box.letters.find(x=>x.id===id)
  if(!l)return
  const {translation,lang}=useData.getState(),reading=translation.reading==='raw'?lang:translation.reading
  const t=now(),card=taskOf({...l,later:undefined},t),place=anchor(from),trashed=l.folder==='trash',sent=l.folder==='sent'
  openMenu(from,[
    {label:tr('Reply'),icon:'ArrowUturnLeft',kbd:'R',go:()=>replyTo(l)},{label:tr('Forward'),icon:'ArrowUturnRight',go:()=>forward(l)},
    ...(sent||trashed?[]:[{label:tr('Later'),icon:'Clock',kbd:'H',stay:true,go:()=>laterMenu(from,[id],s.from==='do'||s.from==='wait'?id:undefined)} as MenuItem]),...marks(id),{rule:true},
    ...(card&&!l.result&&!sent?[{label:tr('Another kind of card'),icon:'ArrowsRightLeft',go:()=>kindMenu(place,id)} as MenuItem]:[]),
    ...(!l.result&&!sent&&!trashed&&(!card||l.added)?[{label:l.added?tr('Take off Today'):tr('Add to Today'),icon:'CheckCircle',go:()=>addToday(id)} as MenuItem]:[]),
    {label:tr('Add to calendar'),icon:'CalendarDays',go:()=>view({popup:{kind:'calendar',at:place,id}})},
    {label:tr('Write a note'),icon:'PencilSquare',go:()=>view({note:id})},
    {label:tr('Make a tool'),icon:'Sparkles',go:()=>view({tool:'ask'})},{rule:true},
    ...(l.translation?.pairs.length?[{label:tr('Translate again'),icon:'Language',go:()=>translateAgain(l)} as MenuItem]:
      !sent&&s.open===id&&translationConnected()&&foreignTo(l.text,reading)?[{label:tr('Translate into {0}',writtenLabel(reading)),icon:'Language',go:()=>void translateOnce(l)} as MenuItem]:[]),
    ...(l.bodyHtml?[{label:plainShown(id)?tr('Show the layout'):tr('Show plain text'),icon:'DocumentText',go:()=>flipPlain(id)} as MenuItem]:[]),
    ...(trashed?[]:[{rule:true},{label:tr('Delete'),icon:'Trash',kbd:'#',bad:true,go:()=>trash(id)}] as MenuItem[]),
  ],{name:tr('More')})
}
export function lineMenu(e:{clientX:number,clientY:number,preventDefault:()=>void},id:string,card=false){
  if(isDraftId(id))return
  e.preventDefault()
  const place={x:e.clientX,y:e.clientY,w:0,h:0},s=look(),box=shownInbox(),l=box.letters.find(x=>x.id===id),group=isTalk(id)||isTopicId(id)
  const from=document.querySelector(card?`[data-f="${CSS.escape('card-'+id)}"]`:`.tk-row[data-row="${CSS.escape(id)}"]`)||document.body
  const origin:Origin=card?s.tab:s.open?s.from:s.place==='today'?s.tab:s.place
  const first:MenuItem={label:card?tr('Read the email'):tr('Open'),icon:group?'ChatBubbleLeftRight':'EnvelopeOpen',kbd:'Enter',go:()=>open(id,origin)}
  const end:MenuItem[]=l&&isDone(l)?[{label:tr('Put back'),icon:'InboxArrowDown',kbd:'E',go:()=>putBack(id)}]:
    within(box,id,now()).some(canTick)?[{label:tr('Finished'),icon:'Check',kbd:'E',go:()=>tick(id)}]:[]
  const wait:MenuItem={label:tr('Later'),icon:'Clock',kbd:'H',stay:true,go:()=>laterMenu(from,[id],card?id:undefined,place)}
  const items:MenuItem[]=group?[first,...(isTalk(id)&&!isSelf(talkById(box,id)!)?[{label:tr('See contact'),icon:'User',go:()=>{open(id,origin);view({person:true})}} as MenuItem]:[]),
    ...end,...(isTalk(id)&&s.place==='inbox'?[wait]:[]),{rule:true},...marks(id)]:
    [first,...(l&&l.folder!=='sent'?[{label:tr('Reply'),icon:'ArrowUturnLeft',kbd:'R',go:()=>replyTo(l)} as MenuItem]:[]),...end,...(l&&!isDone(l)&&l.folder==='inbox'?[wait]:[]),{rule:true},
      ...(card?l?.folder==='inbox'?[{label:tr('Another kind of card'),icon:'ArrowsRightLeft',go:()=>kindMenu(place,id)} as MenuItem]:[]:
        [...marks(id),{label:l?.star?tr('Remove star'):tr('Add star'),icon:'Star',kbd:'S',go:()=>star(id)} as MenuItem]),
      ...(l?.folder==='trash'?[]:[{rule:true},{label:tr('Delete'),icon:'Trash',kbd:'#',bad:true,go:()=>trash(id)}] as MenuItem[])]
  openMenu(place,items,{width:208,name:tr('Actions'),owner:card?id:undefined})
}
/** One of a few values, such as a language. */
export function choiceMenu<T extends string|number>(from:Element,options:{value:T,label:string,sub?:string}[],value:T|undefined,pick:(value:T)=>void,width=148,name=tr('Choose one'),keep=false){
  openMenu(from,options.map(o=>({label:o.label,sub:o.sub,on:o.value===value,go:()=>pick(o.value)})),{width,name,keep})
}
