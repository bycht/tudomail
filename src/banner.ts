import {useEffect,useMemo,useState} from 'react'
import {tr} from './i18n.ts'
import type {Notice} from './shell/Banner.tsx'
import {retryStorage,useAI,useData,useInbox,useStorage} from './store.ts'
import {refreshMail,startMail,useMail} from './sync.ts'
import {useMailboxes,webmailOf} from './mailboxes.ts'
import {visit} from './links.ts'
import {toast} from './toast.ts'
import {useView,view,openPen} from './view.ts'
import {showSample} from './nav.ts'
import {aiTrouble} from './aiState.ts'
import {missedSends,sendNow} from './schedulePost.ts'
import {clockOf,dateOf} from './when.ts'
import {isWait,tasksOn} from './board.ts'
import {spaced} from './cards/words.ts'
import {anchor} from './menus.ts'
import {hour,type Inbox,type Letter} from './model.ts'
import {personOf} from './panels/people.ts'

// Only one thing is said at a time, the most serious first.
function online(){return typeof navigator==='undefined'||navigator.onLine!==false}
export function useOnline(){
  const [on,set]=useState(online)
  useEffect(()=>{
    const update=()=>set(online())
    for(const type of ['online','offline'])addEventListener(type,update)
    return ()=>{for(const type of ['online','offline'])removeEventListener(type,update)}
  },[])
  return on
}
/** New mail from several senders "in the future" means this computer's clock is behind. */
export function slowClock(letters:Letter[]){
  const ahead=letters.filter(l=>l.arrived&&Date.now()-l.arrived<6*hour&&l.time-l.arrived>10*60_000)
  return new Set(ahead.map(l=>l.address)).size>1?Math.round(Math.min(...ahead.map(l=>l.time-l.arrived!))/60_000):0
}
/** The first recipient, by the name the reader knows. */
const nameFor=(box:Inbox,to:string)=>{const first=to.split(/[,;，；]/)[0].trim();return first&&(personOf(box,first)?.name??first.split('@')[0])}
export const seen={away:0}
/** After a few days away the overdue things come before everything else, until that was read. */
export const lateFirst=(notes:readonly string[])=>seen.away>=2&&!notes.includes('away')
export function useBanner():Notice|undefined{
  const failed=useStorage(s=>s.failed),problem=useMail(s=>s.error),boxes=useMailboxes(),demo=useData(s=>s.box==='demo')
  const mail=useData(s=>s.local.letters.length>0),connected=useMail(s=>s.accounts.length>0),own=mail||connected
  const {account}=useAI(),box=useInbox(),on=useOnline(),now=useView(s=>s.now),notes=useView(s=>s.notes)
  const hide=(key:string)=>view({notes:[...notes,key]})
  return useMemo(()=>{
    if(failed)return {tone:'is-bad',icon:'ExclamationTriangle',text:tr('This computer can’t save anything. Close now and the last changes are lost'),acts:[{label:tr('Retry'),go:()=>void retryStorage()}]}
    if(demo)return own?{tone:'is-plain',icon:'EnvelopeOpen',text:tr('This is the sample. Every email in it is made up'),acts:[{label:tr('Back to my mail'),go:()=>showSample(false)}]}:undefined
    if(problem==='storage')return {tone:'is-bad',icon:'Key',text:tr('The passwords kept by the system can’t be read, so nothing can be received or sent. Saved mail is still here'),acts:[{label:tr('Retry'),go:()=>void startMail()}]}
    const locked=boxes.find(m=>m.error==='login'&&!m.paused)
    if(locked)return {tone:'is-bad',icon:'Key',text:locked.at?tr('The password of {0} no longer works. No new mail since {1}',locked.provider,dateOf(locked.at,now)):tr('The password of {0} no longer works',locked.provider),
      acts:[{label:tr('Enter it again'),go:()=>view({join:{id:locked.id,why:'login'}})}]}
    if(!on&&boxes.length)return {tone:'is-plain',icon:'Wifi',text:tr('No connection. Here is what was saved. Mail you write goes out once you are back online.'),acts:[{label:tr('Retry'),go:()=>void refreshMail()}]}
    const missed=missedSends(box.drafts,now)[0]
    if(missed)return {tone:'is-bad',icon:'Clock',text:tr('The message to{0} planned for {1} was not sent, the computer was off',spaced(nameFor(box,missed.to)),clockOf(missed.sendAt!)),
      acts:[{label:tr('Send now'),go:()=>void sendNow(missed)},{label:tr('Change the time'),go:(e:React.MouseEvent<HTMLElement>)=>view({popup:{kind:'when',at:anchor(e.currentTarget),title:tr('Change the time'),go:t=>void sendNow(missed,t)}})}]}
    const slow=boxes.find(m=>m.error==='throttled'&&!m.paused&&m.until&&!notes.includes('slow:'+m.until))
    if(slow)return {tone:'is-plain',icon:'Clock',text:tr('{0} wants to be asked less often. Receiving goes on at {1}',slow.provider,clockOf(slow.until!)),acts:[{label:tr('OK'),go:()=>hide('slow:'+slow.until)}]}
    const broken=boxes.find(m=>m.error&&!m.paused&&m.error!=='cancelled'&&m.error!=='busy'&&m.error!=='throttled')
    const fine=broken&&boxes.find(m=>m!==broken&&!m.error&&!m.paused)
    if(broken)return {tone:'is-plain',icon:'Wifi',text:fine?tr('“{0}” did not connect, so here is “{1}”. Trying again in 5 minutes',broken.label,fine.label):tr('{0} did not connect. Trying again in 5 minutes',broken.provider),
      acts:[{label:tr('Try now'),go:()=>void refreshMail(false,false,broken.id)}]}
    const trouble=account.error?aiTrouble(account):undefined
    if(trouble&&!notes.includes('ai:'+account.error))return {tone:trouble.tone,icon:'Sparkles',text:trouble.text,acts:[{label:account.error==='limit'?tr('See usage'):trouble.act,go:()=>view({settings:'ai'})}]}
    const back=box.drafts.find(d=>d.id===notes.find(n=>n.startsWith('back:'))?.slice(5))
    if(back)return {tone:'is-plain',icon:'ArrowUturnLeft',text:tr('The app did not close properly. Your message to{0} is back',spaced(nameFor(box,back.to)||tr('nobody yet'))),acts:[{label:tr('Keep writing'),go:()=>{view({notes:notes.filter(n=>!n.startsWith('back:'))});openPen(back)}}]}
    const full=boxes.find(m=>m.full&&!m.paused&&!notes.includes('full:'+m.id)),web=full&&webmailOf(full.host)
    if(full)return {icon:'Inbox',text:tr('“{0}” is full. What others send will come back to them',full.label),acts:[{label:web?tr('Clean up'):tr('OK'),go:()=>{
      if(web)void visit(web).then(ok=>{if(ok){hide('full:'+full.id);toast(tr('Opened in the browser'),{icon:'ArrowTopRightOnSquare'})}})
      else hide('full:'+full.id)}}]}
    const behind=slowClock(box.letters)
    if(behind&&!notes.includes('clock'))return {icon:'Clock',text:behind>=60?tr('This computer’s clock is {0} hours behind. Codes and reminders will be off',Math.round(behind/60)):tr('This computer’s clock is {0} minutes behind. Codes and reminders will be off',behind),acts:[{label:window.breeze?.system?tr('Set the clock'):tr('OK'),go:()=>{window.breeze?.system?.('clock');hide('clock')}}]}
    if(lateFirst(notes)){
      const late=tasksOn(box.letters,now).filter(t=>!isWait(t)&&(t.doubt?.why==='late'||t.tint==='is-bad')).length
      if(late)return {tone:'is-plain',icon:'CalendarDays',text:seen.away===2&&new Date(now).getDay()===1?tr('You were away for the weekend. {0} things are overdue and come first',late):tr('You were away for {0} days. {1} things are overdue and come first',seen.away,late),acts:[{label:tr('OK'),go:()=>hide('away')}]}
    }
  },[failed,problem,boxes,demo,own,account,box,on,now,notes])
}
