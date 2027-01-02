import {shownSubject} from '../translation.ts'
import type {ReactNode} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {Draft,Inbox,Letter} from '../model.ts'
import type {Conversation} from '../contacts.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Badge,Btn,Ib,News} from '../ui/parts.tsx'
import {Face,talkWho,whoOf,type Who} from '../ui/Face.tsx'
import {canTick,putBack,recover,star,tick,wakeNow} from '../done.ts'
import {open} from '../nav.ts'
import {lineMenu,laterMenu} from '../menus.ts'
import {isAuto,isDone,isSelf,lastOf,snoozed,talkById,talkFor,unreadOf,type Matter} from '../lists.ts'
import {firstLine,taskOf} from '../board.ts'
import {ownGist} from '../gist.ts'
import {plainPreview} from '../plainLinks.ts'
import type {CardKind} from '../cards/spec.ts'
import {ageOf,clockOf,dateOf,daysSince,inText,rowTime} from '../when.ts'
import {spaced,spacedEnd} from '../cards/words.ts'
import {dropDraft,saveDraft,useInbox} from '../store.ts'
import {openPen,useView,type Origin} from '../view.ts'
import {pickable} from '../select.ts'
import {change,slip,useStage} from '../stage.ts'
import {toast} from '../toast.ts'
import {impostorOf} from '../impostor.ts'
import {mailboxName,useMailboxes} from '../mailboxes.ts'

// One line of a list: who, what, the gist, and what can be done without opening it.
type Line={
  id:string
  who:Who
  from:string
  title:string
  gist?:string
  at:string
  kind?:CardKind
  cast?:CardKind
  fresh?:boolean
  /** How many are unread, on lines that can stand for more than one email. */
  news?:number
  faces?:Who[]
  clip?:boolean
  starred?:boolean
  mailbox?:string
  /** How it was finished, with the icon of that. */
  how?:{icon:IconName,text:string}
  late?:string
}
/** Without the assistant, the sentence that says the most, found on this computer. */
export const gistFor=(l:Letter)=>odd(l)??l.summary??(l.kind==='otp'?'':ownGist(l)||plainPreview(firstLine(l)))
/** What is wrong with a letter, in place of its first line. */
function odd(l:Letter){
  const fake=impostorOf(l),files=l.files?.filter((_,i)=>!l.inlineFiles?.includes(i)).length||0
  return fake?tr('The address is not from{0}',spaced(fake)):l.trouble==='locked'?tr('Encrypted, it cannot be opened here'):l.trouble==='garbled'?'':l.remote?.limited&&!l.text?tr('The text has not arrived yet'):
    l.text.trim()||l.folder==='sent'?undefined:files?files===1?tr('No text, only 1 attachment'):tr('No text, only {0} attachments',files):l.bodyHtml?tr('The whole email is a picture'):undefined
}
export const noSubject=()=>tr('(no subject)')
function letterLine(l:Letter,box:Inbox,now:number,{done,mailbox}:{done?:boolean,mailbox?:string}={}):Line{
  const sent=l.folder==='sent',who=whoOf(l,talkFor(box,l),undefined),task=taskOf(done?{...l,folder:sent?'sent':'inbox',result:undefined,finished:undefined,later:undefined}:l,now)
  const from=sent?tr('To{0}',spacedEnd(who.name)):who.name
  const over=done||isDone(l),title=over&&task?task.title:shownSubject(l)||noSubject()
  const kind=l.folder==='trash'?undefined:sent&&!over?l.followUp&&!l.followUp.closed&&!l.followUp.replyId?'waiting' as const:undefined:task?.kind
  const pending=!over&&!l.result
  return {id:l.id,who,from,title,kind:over||pending?kind:undefined,cast:task?.cast,
    gist:over?undefined:gistFor(l),at:snoozed(l,now)?clockOf(l.later!):sent&&!over?sentState(l,box,now):over?doneTime(l.finished??l.time,now):rowTime(l.time,now),
    fresh:!over&&!l.read&&!sent,clip:!over&&!!l.files?.some((_,i)=>!l.inlineFiles?.includes(i)),starred:!over&&l.star,mailbox,
    how:over?{icon:isAuto(l)?'BookOpen':l.result==='Replied'?'PaperAirplane':'Check',text:isAuto(l)?l.unsubscribeStatus==='submitted'?tr('from before you unsubscribed'):tr('put away unread'):howOf(l)}:undefined}
}
/** Groups by day already say which day it was. */
const doneTime=(t:number,now:number)=>ageOf(t,now)==='earlier'?dateOf(t,now):clockOf(t,true)
/** How a letter was finished, in the words used at that moment. */
export function howOf(l:Letter){
  const how=l.how||tr(l.result==='Replied'?'replied':'ticked off by you')
  return l.result==='Replied'&&!/[:：]/.test(how)&&how!==tr('replied')?tr('Replied: {0}',how):how
}
export function answerTo(l:Letter,box:Inbox){
  return box.letters.find(x=>x.folder!=='sent'&&x.previous!=='sent'&&x.time>l.time&&(l.followUp?.replyId===x.id||x.reference===l.id||!!l.messageId&&!!x.replyTargets?.includes(l.messageId)))
}
function sentState(l:Letter,box:Inbox,now:number){
  if(answerTo(l,box))return tr('answered')
  if(l.followUp&&!l.followUp.closed){const n=daysSince(l.time,now);return n?tr('{0} days, no reply',n):tr('reminder set')}
  return now-l.time<3600_000?tr('just sent'):rowTime(l.time,now)
}
function talkLine(talk:Conversation,box:Inbox,now:number):Line{
  const self=isSelf(talk),last=lastOf(talk,now),news=unreadOf(talk.letters,box,now)
  const incoming=talk.letters.findLast(l=>l.folder!=='sent'&&l.previous!=='sent'&&!snoozed(l,now))||last
  return {id:'@'+talk.key,who:talkWho(talk,self),from:self?tr('Notes to self'):talk.name,title:self?firstLine(last):incoming.summary||firstLine(incoming),
    gist:self?tr('{0} notes',talk.letters.length):tr('{0} emails',talk.letters.length),at:rowTime(last.time,now),fresh:news>0,news}
}
function matterLine(m:Matter,box:Inbox,now:number):Line{
  const people=[...new Map(m.letters.filter(l=>l.folder!=='sent'&&l.previous!=='sent').map(l=>{const w=whoOf(l,talkFor(box,l));return [w.name,w]})).values()]
  const first=m.letters.find(l=>l.folder==='inbox')||m.letters[0],news=unreadOf(m.letters,box,now)
  return {id:m.id,who:people[0]||whoOf(first,talkFor(box,first)),from:m.name,title:m.line,at:rowTime(first.time,now),fresh:news>0,news,faces:people.length>1?people.slice(0,4):undefined}
}
export function draftLine(d:Draft,now:number):Line{
  const to=d.to.split(/[,;]/)[0].trim()
  return {id:'draft:'+d.id,who:{name:to||'?',address:to},from:to?tr('To{0}',spacedEnd(d.to.split('@')[0]||to)):tr('No recipient yet'),title:d.subject||tr('No subject yet'),
    gist:d.text.split('\n').filter(s=>s.trim())[1]||d.text.split('\n')[0],at:d.sendAt?tr('goes {0}',inText(rowMoment(d.sendAt,now))):rowTime(d.time,now),late:d.failed}
}
const rowMoment=(t:number,now:number)=>{const day=rowTime(t,now),clock=clockOf(t);return day===clockOf(t,true)?clock:day+' '+clock}
export function useLine(id:string,done?:boolean):Line|undefined{
  const box=useInbox(),now=useView(s=>s.now),mailbox=useView(s=>s.mailbox),people=useView(s=>s.place==='inbox'&&s.mode==='people'),boxes=useMailboxes()
  if(id.startsWith('draft:')){const d=box.drafts.find(x=>'draft:'+x.id===id);return d&&draftLine(d,now)}
  if(id.startsWith('@')){const talk=talkById(box,id);return talk&&talkLine(talk,box,now)}
  const l=box.letters.find(x=>x.id===id)
  const line=l&&letterLine(l,box,now,{done,mailbox:mailbox?undefined:mailboxName(boxes,l.mailboxId||l.accountId)})
  // Someone who wrote once is a conversation of one.
  return line&&people?{...line,news:line.fresh?1:0}:line
}
/** The second line of a row, with the number of unread emails at its end. */
export function Under({news,children}:{news?:number,children:ReactNode}){
  const text=<span className="tk-row-b">{children}</span>
  return news===undefined?text:<span className="tk-row-c">{text}<News n={news}/></span>
}
export function MatterRow({matter}:{matter:Matter}){
  const box=useInbox(),now=useView(s=>s.now)
  return <Shown line={matterLine(matter,box,now)} group/>
}
export function Row({id,done}:{id:string,done?:boolean}){
  const line=useLine(id,done)
  return line?<Shown line={line} group={id.startsWith('@')}/>:null
}
function Shown({line,group}:{line:Line,group?:boolean}){
  const {id}=line,{place,tab,picked}=useView(),phone=useStage(s=>s.width==='phone'),box=useInbox()
  const l=group?undefined:box.letters.find(x=>x.id===id),draft=id.startsWith('draft:')
  const over=!!line.how,here:Origin=place==='today'?tab:place
  const can=(place==='inbox'||place==='star')&&!over||group&&place==='inbox'
  const canPick=!group&&!draft&&(place==='inbox'||place==='star'||place==='done'),chosen=picked.includes(id)
  const openIt=()=>{
    if(!draft){open(id,here);return}
    const d=box.drafts.find(x=>'draft:'+x.id===id)
    if(d)openPen(d)
  }
  const drop=()=>{
    const d=box.drafts.find(x=>'draft:'+x.id===id)
    if(!d)return
    slip([id],()=>change(()=>dropDraft(d.id),'rows'))
    toast(tr('Deleted a draft'),{icon:'Trash',undo:()=>change(()=>saveDraft(d),'rows:back')})
  }
  const act:[string,()=>void]|undefined=draft?[tr('Delete'),drop]:place==='later'?[tr('See it now'),()=>wakeNow(id)]:place==='trash'?[tr('Recover'),()=>recover(id)]:undefined
  const back=over&&l&&isDone(l)&&!isAuto(l)
  return <div className={clsx('tk-row',over?'is-done':line.fresh&&'is-new',chosen&&'is-picked')} data-f={'row-'+id} data-row={id} onContextMenu={e=>lineMenu(e,id)}>
    <button className="tk-hitbox" type="button" aria-label={tr('Open: {0}',line.title)} onClick={openIt}/>
    <span className="tk-row-who"><span className="tk-who" data-f={'who-'+id} data-fit=""><Face who={line.who} size={40}/>{line.kind&&<Badge kind={line.kind} cast={line.cast}/>}</span>
      {canPick&&<input className="tk-box" type="checkbox" checked={chosen} {...pickable(id)} aria-label={tr('Select {0}',line.title)}/>}</span>
    {phone?<span className="tk-row-t"><span className="tk-row-a"><b>{line.from}</b>{line.fresh&&line.news===undefined&&<i className="tk-dot" role="img" aria-label={tr('New')}/>}<time>{line.at}</time></span>
      <Under news={line.news}>{line.title}{line.how&&<span>{tr(', {0}',line.how.text)}</span>}</Under></span>:<>
      <b>{line.from}</b><p><span>{line.title}</span>{line.how?<span className="tk-how"><Icon name={line.how.icon}/>{line.how.text}</span>:<span>{line.gist}</span>}</p>
      <span className="tk-row-end">{line.faces&&<span className="tk-avs">{line.faces.map(w=><Face key={w.name} who={w} size={28}/>)}</span>}
        {line.clip&&<Icon name="PaperClip" size={20}/>}{line.starred&&place!=='star'&&<span className="tk-row-star"><Icon name="Star" size={20} solid/></span>}
        {can&&<span className="tk-row-do">{l&&<Ib icon="Star" className={l.star?'is-star':undefined} solid={l.star} label={tr('Star')} hot="S" aria-pressed={!!l.star} onClick={()=>star(id)}/>}
          {!id.startsWith('topic:')&&<Ib icon="Clock" label={tr('Later')} hot="H" onClick={e=>laterMenu(e.currentTarget,[id])}/>}
          {(!l||canTick(l))&&<Ib icon="Check" className="is-tick" label={tr('Finished')} hot="E" onClick={()=>tick(id)}/>}</span>}
        {back&&<span className="tk-row-do"><Ib icon="InboxArrowDown" className="is-back" label={tr('Put back')} hot="E" onClick={()=>putBack(id)}/></span>}
        {act&&<Btn size="s" style={{position:'relative'}} onClick={act[1]}>{act[0]}</Btn>}
        {line.mailbox&&place==='inbox'&&<small>{line.mailbox}</small>}{line.late&&<span className="tk-tag is-bad">{line.late}</span>}{line.news!==undefined&&<News n={line.news}/>}<time>{line.at}</time></span></>}
  </div>
}
