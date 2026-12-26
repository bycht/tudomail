import {toast} from 'sonner'
import {tr} from './i18n.ts'
import {waiting} from './followUp.ts'
import {dueInbox,markInboxNotified,pendingInboxNotice} from './inboxReminder.ts'
import {codeAvailable,markCodeCopied,newCodes,type NoticeBridge} from './notices.ts'
import {useData,useView,openLetter,pref,switchBox} from './store.ts'
import {refreshMail,useMail} from './sync.ts'
import type {Letter} from './model.ts'
import {versions} from './versions.ts'

export function startNotices(bridge:NoticeBridge){
  // Correlate native events with the exact local item that created the notice.
  // The demo inbox never publishes OS notifications or consumes real mail.
  const active=new Map<string,{kind:'code'|'follow'|'reminder',due?:number}>()
  const requested=new Map<string,number>()
  function present(l:Letter,kind:'code'|'follow'|'reminder',when?:number){
    const owner=l.mailboxId||l.accountId
    if(!owner||!useMail.getState().accounts.some(a=>a.id===owner&&!a.paused))return
    active.set(l.id,{kind,due:kind==='reminder'?when:l.followUp?.due})
    bridge.show({kind,id:l.id,label:useData.getState().labels[owner]?.label})
  }
  function prune(){
    if(!active.size)return
    const {local,notifyCodes,notifyFollowUps}=useData.getState()
    const {accounts}=useMail.getState()
    const now=Date.now()
    const current=new Map(local.letters.filter(l=>active.has(l.id)).map(l=>[l.id,l]))
    for(const [id,alert] of active){
      const l=current.get(id)
      if(l&&!l.invitation?.cancelled&&!versions(local.letters).newer.has(id)&&accounts.some(a=>a.id===(l.mailboxId||l.accountId)&&!a.paused)&&
        (alert.kind==='code'?notifyCodes&&codeAvailable(l,now):
          alert.kind==='reminder'?notifyFollowUps&&dueInbox(l,now,alert.due):
          notifyFollowUps&&waiting(l)&&l.followUp.due===alert.due&&l.followUp.due<=now))continue
      active.delete(id)
      bridge.dismiss(id)
    }
  }
  function checkDue(){
    const {local,notifyFollowUps}=useData.getState()
    if(!notifyFollowUps||!useView.getState().saved)return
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
  const stopEvents=bridge.onEvent(({id,type})=>{
    const notice=active.get(id)
    active.delete(id)
    if(type==='failed'){
      toast.error(tr('Check Windows notification settings.'),{id:'windows-notice'})
      return
    }
    if(!notice)return
    const {box,local}=useData.getState()
    if(type==='copied'&&notice.kind==='code'){
      const updated=markCodeCopied(local,id,Date.now())
      if(updated!==local)pref({local:updated})
      if(box==='local'&&document.hasFocus())toast.success(tr('Code copied'))
    }
    if(type==='review'&&notice.kind!=='code'){
      const letter=local.letters.find(l=>l.id===id)
      const reminder=notice.kind==='reminder'
      if(!letter||letter.invitation?.cancelled||versions(local.letters).newer.has(id)||
        (reminder?!dueInbox(letter,Date.now(),notice.due):(!waiting(letter)||letter.followUp.due!==notice.due)))return
      const review=()=>{
        if(useMail.getState().sending)return
        if(useData.getState().box!=='local')switchBox('local')
        openLetter(letter)
      }
      if(useView.getState().overlay||useView.getState().editing||useMail.getState().sending){
        toast(reminder?tr('Mail reminder'):tr('No reply yet'),{action:{label:reminder?tr('View email'):tr('View sent message'),onClick:review}})
      }else review()
    }
  })
  const stopData=useData.subscribe((next,prev)=>{
    if(next.local.letters!==prev.local.letters||next.notifyCodes!==prev.notifyCodes||next.notifyFollowUps!==prev.notifyFollowUps)prune()
    if(next.notifyCodes&&next.local.cursors!==prev.local.cursors)
      for(const l of newCodes(prev.local,next.local,Date.now()))present(l,'code')
  })
  const stopMail=useMail.subscribe((next,prev)=>{
    if(next.accounts!==prev.accounts){
      prune()
      for(const owner of requested.keys())if(!next.accounts.some(a=>a.id===owner&&!a.paused))requested.delete(owner)
    }
    if(next.status!==prev.status)checkDue()
  })
  const stopClock=useView.subscribe((next,prev)=>{
    if(next.now!==prev.now){prune();checkDue()}
  })
  return ()=>{
    stopEvents();stopData();stopMail();stopClock()
    for(const id of active.keys())bridge.dismiss(id)
    active.clear()
  }
}
