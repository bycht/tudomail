import type {MouseEvent} from 'react'
import clsx from 'clsx'
import {tr} from '../i18n.ts'
import type {Letter} from '../model.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Btn,Spin} from '../ui/parts.tsx'
import {shownInbox,useInbox} from '../store.ts'
import {useView,view} from '../view.ts'
import {doneAt,isAuto,isDone} from '../lists.ts'
import {versions} from '../versions.ts'
import {waiting} from '../followUp.ts'
import {ageOf,clockOf,dayWord,daysSince,inText,moment,rowTime} from '../when.ts'
import {junk,putBack,recover,finishCard,vouch,wakeNow} from '../done.ts'
import {impostorOf} from '../impostor.ts'
import {reread} from '../reread.ts'
import {mailProblem} from '../sync.ts'
import {toast} from '../toast.ts'
import type {Charset} from '../charset.ts'
import {laterMenu,openMenu,watchMenu} from '../menus.ts'
import {open} from '../nav.ts'
import {daysToGo,deleteForever} from '../trash.ts'
import {answerTo,howOf} from '../views/Row.tsx'
import {shortName} from '../board.ts'
import {firstLine} from '../board.ts'
import {spaced,spacedEnd} from '../cards/words.ts'
import {stopWaiting} from '../waitFor.ts'
import type {Strip} from './display.ts'

type Act=[string,(e:MouseEvent<HTMLElement>)=>void]
export function Note({icon,text,acts=[],tone='is-plain',busy}:{icon?:IconName,text:string,acts?:Act[],tone?:''|'is-plain'|'is-ok'|'is-bad',busy?:boolean}){
  return <div className={clsx('tk-note',tone)} data-strip="">{busy?<Spin/>:icon&&<Icon name={icon}/>}<span>{text}</span>
    {acts.map(([label,go])=><Btn key={label} size="s" onClick={go}>{label}</Btn>)}</div>
}
export function LanguageStrip({strip}:{strip:Strip}){
  return <div className={clsx('tk-trans',strip.bad&&'is-bad')}>{strip.busy?<Spin/>:<Icon name="Language"/>}<span>{strip.text}</span>
    {strip.act&&<button className="tk-link" type="button" onClick={strip.go}>{strip.act}</button>}</div>
}
async function roomy(l:Letter){
  const problem=await reread(l,{roomy:true})
  if(problem)toast.error(mailProblem(problem))
  else if(shownInbox().letters.find(x=>x.id===l.id)?.trouble)toast(tr('It is too large to show here'),{icon:'DocumentText'})
}
/** Read the same bytes as another character set. */
function charsetMenu(from:Element,l:Letter){
  const pick=(charset?:Charset)=>()=>{
    view({menu:undefined})
    void reread(l,{charset}).then(problem=>{if(problem)toast.error(mailProblem(problem))})
  }
  openMenu(from,[{label:tr('Automatic'),on:true,go:pick()},{label:tr('Simplified Chinese'),sub:'GB18030',go:pick('gb18030')},{label:tr('Traditional Chinese'),sub:'Big5',go:pick('big5')},
    {label:tr('Japanese'),sub:'Shift_JIS',go:pick('shift_jis')},{label:tr('Universal'),sub:'UTF-8',go:pick('utf-8')}],{width:200,name:tr('Character set')})
}
/** What is worth knowing about this letter besides its text. Two lines at most, the important one first. */
export function Strips({l,old}:{l:Letter,old?:boolean}){
  const box=useInbox(),now=useView(s=>s.now),out:React.ReactNode[]=[]
  const put=(icon:IconName,text:string,acts?:Act[],tone?:'is-ok'|'is-bad'|'')=>out.push(<Note key={text} icon={icon} text={text} acts={acts} tone={tone}/>)
  const sent=l.folder==='sent',done=isDone(l),fake=l.folder==='trash'?undefined:impostorOf(l)
  if(fake)put('ShieldExclamation',tr('The name says{0}, but the address is not from{1}. The links are off',spacedEnd(fake),spaced(fake)),[[tr('Mark as junk'),()=>junk(l.id)],[tr('It is real'),()=>vouch(l.id)]],'is-bad')
  if(l.trouble==='garbled')put('Language',tr('The character set is unknown, so here it is as it came'),[[tr('Another character set'),e=>charsetMenu(e.currentTarget,l)]],'')
  if(l.trouble==='heavy'&&!l.bodyHtml)put('DocumentText',tr('The layout of this one is too complex. Here are the words'),[[tr('See it as sent'),()=>void roomy(l)]])
  if(l.folder==='trash')put('Trash',daysToGo(l,now)===1?tr('Gone for good in 1 day'):tr('Gone for good in {0} days',daysToGo(l,now)),[[tr('Recover'),()=>recover(l.id)],[tr('Remove for good'),()=>deleteForever(l)]])
  if(done&&!old){
    const t=doneAt(l),day=ageOf(t,now)==='today'?clockOf(t):inText(dayWord(t,now)+' '+clockOf(t))
    put('CheckCircle',isAuto(l)?tr('Put away without being read, {0}',day):tr('Finished, {0}, {1}',day,howOf(l)),isAuto(l)?[]:[[tr('Put back'),()=>putBack(l.id)]])
  }
  if(l.later!==undefined&&l.later>now&&l.folder==='inbox')put('Clock',tr('Back {0}',inText(moment(l.later,now))),[[tr('Change the time'),e=>laterMenu(e.currentTarget,[l.id])],[tr('Do it now'),()=>wakeNow(l.id)]])
  const newer=versions(box.letters).newer.get(l.id)
  if(newer)put('ArrowPath',newer.invitation?.cancelled?tr('{0} called this off, {1}',shortName(newer.from),inText(rowTime(newer.time,now))):tr('There is a newer one, {0}',inText(rowTime(newer.time,now))),[[tr('See the new one'),()=>open(newer.id)]],newer.invitation?.cancelled?'is-bad':'')
  else if(l.invitation?.cancelled)put('XCircle',tr('Called off, no need to go'),done||sent?[]:[[tr('OK'),()=>finishCard(l.id,tr('called off'))]],'is-bad')
  if(l.replyTo&&l.replyTo.toLowerCase()!==l.address.toLowerCase()&&!old&&!sent)put('ArrowUturnLeft',tr('Your answer goes to {0}, not to the address this came from',l.replyTo))
  if(sent&&!done){
    const answer=answerTo(l,box)
    if(answer)put('ChatBubbleLeftRight',tr('{0} replied at {1}: {2}',shortName(answer.from),clockOf(answer.time),firstLine(answer)),[[tr('See the answer'),()=>open(answer.id)]],'is-ok')
    else if(waiting(l)){
      const n=daysSince(l.time,now),when=inText(moment(l.followUp.due,now))
      put('Bell',n?tr('{0} days without an answer. You’ll hear about it {1}',n,when):tr('If there is no answer by {0}, you’ll hear about it',when),
        [[tr('Change'),e=>watchMenu(e.currentTarget,l.id)],[tr('Stop waiting for it'),()=>stopWaiting(l.id)]])
    }else if(!old&&l.to!==l.address)put('Bell',tr('Want to hear about it if there is no answer?'),[[tr('Remind'),e=>watchMenu(e.currentTarget,l.id)]])
  }
  return <>{out.slice(0,2)}</>
}
/** Words for a name inside a sentence. */
export const named=(name:string)=>spacedEnd(name)
