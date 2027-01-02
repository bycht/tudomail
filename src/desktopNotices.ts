import {toast} from './toast.ts'
import {tr} from './i18n.ts'
import {waiting} from './followUp.ts'
import {dueInbox,markInboxNotified,pendingInboxNotice} from './inboxReminder.ts'
import {codeAvailable,markCodeCopied,newCodes,type NoticeBridge} from './notices.ts'
import {canSave,pref,useData} from './store.ts'
import {useView} from './view.ts'
import {go,inSample,reveal,showSample} from './nav.ts'
import {refreshMail,useMail} from './sync.ts'
import {minute,type Letter} from './model.ts'
import {versions} from './versions.ts'
import {senderIdentity} from './senders.ts'
import {arrived,digestOf,ringsAt,verbOf} from './remind.ts'
import {talkFor} from './lists.ts'

type Kind='code'|'follow'|'reminder'|'task'|'digest'
const digestId='digest',atHalfPast=(8*60+30)*minute
export function startNotices(bridge:NoticeBridge){
  // Correlate native events with the exact local item that created the notice.
  // The demo inbox never publishes OS notifications or consumes real mail.
  const active=new Map<string,{kind:Kind,due?:number}>()
  const requested=new Map<string,number>()
  const named=(l:Letter)=>talkFor(useData.getState().local,l)?.name||(l.folder==='sent'?l.toName||l.to||'':l.from)
  function present(l:Letter,kind:'code'|'follow'|'reminder',when?:number){
    const owner=l.mailboxId||l.accountId
    if(!owner||!useMail.getState().accounts.some(a=>a.id===owner&&!a.paused))return
    active.set(l.id,{kind,due:kind==='reminder'?when:l.followUp?.due})
    const label=useMail.getState().accounts.length>1?useData.getState().labels[owner]?.label:undefined
    bridge.show({kind,id:l.id,...(label?{label}:{}),...(kind==='code'?{name:senderIdentity(l.address,l.from).organization?.name}:
      kind==='follow'?{title:tr('{0} has not answered yet',named(l)),body:l.subject,act:tr('Ask again')}:{title:l.plan?.title||l.subject,body:tr('{0}, you put it off until now',named(l)),act:tr('Have a look')})})
  }
  function prune(){
    if(!active.size)return
    const {local,notifyCodes,notifyFollowUps}=useData.getState()
    const {accounts}=useMail.getState()
    const now=Date.now()
    const current=new Map(local.letters.filter(l=>active.has(l.id)).map(l=>[l.id,l]))
    for(const [id,alert] of active){
      if(alert.kind==='digest')continue
      const l=current.get(id)
      if(l&&!l.invitation?.cancelled&&!versions(local.letters).newer.has(id)&&accounts.some(a=>a.id===(l.mailboxId||l.accountId)&&!a.paused)&&
        (alert.kind==='code'?notifyCodes&&codeAvailable(l,now):
          alert.kind==='task'?l.folder==='inbox'&&!l.result&&!(l.later&&l.later>now):
          alert.kind==='reminder'?notifyFollowUps&&dueInbox(l,now,alert.due):
          notifyFollowUps&&waiting(l)&&l.followUp.due===alert.due&&l.followUp.due<=now))continue
      active.delete(id)
      bridge.dismiss(id)
    }
  }
  function checkDue(){
    const {local,notifyFollowUps}=useData.getState()
    if(!notifyFollowUps||!canSave())return
    const {accounts,status}=useMail.getState()
    const now=Date.now()
    const due=new Set<string>()
    const times=new Map<string,number>()
    const refresh=new Set<string>()
    // On startup, resume and after sleep, check for replies before alerting.
    // Today can still display the local reminder if the provider is offline.
    for(const l of local.letters){
      const next=pendingInboxNotice(l,now)
      if(next!==undefined&&!l.invitation?.cancelled&&!versions(local.letters).newer.has(l.id)){
        if(accounts.some(a=>a.id===(l.mailboxId||l.accountId)&&!a.paused)){due.add(l.id);times.set(l.id,next)}
        continue
      }
      if(!navigator.onLine||!waiting(l)||l.followUp.notified||l.followUp.due>now)continue
      const owner=l.mailboxId||l.accountId
      if(!owner||!accounts.some(a=>a.id===owner&&!a.paused))continue
      const state=status[owner]
      if(state?.busy||state?.error||!state?.at)continue
      if(!state.checkedAt||state.checkedAt<l.followUp.due){
        if((requested.get(owner)||0)<l.followUp.due){
          requested.set(owner,now)
          refresh.add(owner)
        }
      }else due.add(l.id)
    }
    // Starting a sync updates the store synchronously. Finish the current
    // batch before another mailbox can trigger a second notification pass.
    for(const owner of refresh)queueMicrotask(()=>void refreshMail(false,false,owner))
    if(!due.size)return
    const letters=local.letters.map(l=>!due.has(l.id)?l:waiting(l)?{...l,followUp:{...l.followUp,notified:true}}:
      markInboxNotified(l,now))
    pref({local:{...local,letters}})
    for(const letter of letters)if(due.has(letter.id))present(letter,letter.watch?'reminder':'follow',times.get(letter.id))
  }
  // Deadlines, the bell on a card and mail that was put off. Each moment rings once.
  function ring(){
    const {local,ahead,notifyFollowUps,digest,digested}=useData.getState(),{accounts}=useMail.getState()
    if(!canSave()||!accounts.length)return
    const now=Date.now(),open=(l:Letter|undefined)=>!!l&&!l.watch&&accounts.some(a=>a.id===(l.mailboxId||l.accountId)&&!a.paused)
    const byId=new Map(local.letters.map(l=>[l.id,l])),rings=ringsAt(local.letters,now,{ahead,follow:notifyFollowUps}).filter(r=>open(byId.get(r.id)))
    if(rings.length){
      const at=new Map(rings.map(r=>[r.id,r.at]))
      pref(s=>({local:{...s.local,letters:s.local.letters.map(l=>at.has(l.id)?{...l,rang:at.get(l.id),...(l.remindAt&&l.remindAt<=now?{remindAt:undefined}:{})}:l)}}))
      // A pile of notifications helps nobody. The rest is on Today.
      for(const r of rings.slice(0,4)){
        active.set(r.id,{kind:'task'})
        bridge.show({kind:'task',id:r.id,title:r.title,body:r.body,act:r.act})
      }
    }
    const day=new Date(now),today=day.toDateString(),clock=(day.getHours()*60+day.getMinutes())*minute
    if(digest&&digested!==today&&clock>=atHalfPast&&clock<atHalfPast+210*minute){
      pref({digested:today})
      const line=digestOf(local.letters,now)
      if(line){active.set(digestId,{kind:'digest'});bridge.show({kind:'digest',id:digestId,...line})}
    }
  }
  function delivered(before:Letter[],after:Letter[]){
    if(!useData.getState().notifyFollowUps)return
    const known=new Map(before.map(l=>[l.id,l])),since=Date.now()-60*minute
    for(const l of after){
      if(known.get(l.id)===l||!arrived(l)||known.has(l.id)&&arrived(known.get(l.id)!)||(l.arrived||0)<since||l.history||l.result||l.read)continue
      active.set(l.id,{kind:'task'})
      bridge.show({kind:'reminder',id:l.id,title:l.plan!.title,body:[named(l),l.plan!.spec!.place||l.plan!.spec!.note].filter(Boolean).join(tr(', ')),act:verbOf('track')})
    }
  }
  const stopEvents=bridge.onEvent(({id,type})=>{
    const notice=active.get(id)
    active.delete(id)
    if(type==='failed'){
      toast.error(tr('Check Windows notification settings.'),{id:'windows-notice'})
      return
    }
    if(!notice)return
    const {box,local}=useData.getState()
    if(type==='later'){
      pref(s=>({local:{...s.local,letters:s.local.letters.map(l=>l.id===id?{...l,remindAt:Date.now()+30*minute}:l)}}))
      return
    }
    if(type==='copied'&&notice.kind==='code'){
      const updated=markCodeCopied(local,id,Date.now())
      if(updated!==local)pref({local:updated})
      if(box==='local'&&document.hasFocus())toast.success(tr('Code copied'))
    }
    if(type==='review'&&notice.kind==='digest'){
      if(inSample())showSample(false)
      go('today')
      return
    }
    if(type==='review'&&notice.kind!=='code'){
      const letter=local.letters.find(l=>l.id===id)
      const reminder=notice.kind==='reminder'
      if(!letter||letter.invitation?.cancelled||versions(local.letters).newer.has(id)||
        (notice.kind==='task'?!!letter.result||letter.folder==='trash':reminder?!dueInbox(letter,Date.now(),notice.due):(!waiting(letter)||letter.followUp.due!==notice.due)))return
      const review=()=>{
        if(inSample())showSample(false)
        reveal(letter.id)
      }
      const {pen,settings,join,writing}=useView.getState()
      if(pen||settings||join||writing.length){
        toast(notice.kind==='follow'?tr('No reply yet'):letter.plan?.title||letter.subject,{icon:'Bell',action:{label:notice.kind==='follow'?tr('View sent message'):tr('View email'),onClick:review}})
      }else review()
    }
  })
  const stopData=useData.subscribe((next,prev)=>{
    if(next.local.letters!==prev.local.letters||next.notifyCodes!==prev.notifyCodes||next.notifyFollowUps!==prev.notifyFollowUps)prune()
    if(next.notifyCodes&&next.local.cursors!==prev.local.cursors)
      for(const l of newCodes(prev.local,next.local,Date.now()))present(l,'code')
    if(next.local.letters!==prev.local.letters)delivered(prev.local.letters,next.local.letters)
  })
  const stopMail=useMail.subscribe((next,prev)=>{
    if(next.accounts!==prev.accounts){
      prune()
      for(const owner of requested.keys())if(!next.accounts.some(a=>a.id===owner&&!a.paused))requested.delete(owner)
    }
    if(next.status!==prev.status)checkDue()
  })
  const stopClock=useView.subscribe((next,prev)=>{
    if(next.now!==prev.now){prune();checkDue();ring()}
  })
  return ()=>{
    stopEvents();stopData();stopMail();stopClock()
    for(const id of active.keys())bridge.dismiss(id)
    active.clear()
  }
}
