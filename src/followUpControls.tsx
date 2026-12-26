import {tr} from './i18n.ts'
import {intervals,waiting,type FollowDays} from './followUp.ts'
import {makeDraft,timeLabel,type Letter} from './model.ts'
import {openLetter,show,updateLetters,useInbox,useView,useDemo} from './store.ts'
import {useMail} from './sync.ts'
import {ownerOf} from './identities.ts'
import {MailboxLabel} from './mailboxLabel.tsx'
import {mailIdentity} from './profiles/MailIdentity.tsx'
import {Button,Options,IconButton} from './ui.tsx'
import {Clock,Check,ChevronRight,Reply} from './icons.ts'

const labels={1:'In 1 day',3:'In 3 days',7:'In 7 days'} as const
const descriptions={1:'No reply after 1 day',3:'No reply after 3 days',7:'No reply after 7 days'} as const
export function FollowUpPicker({value,disabled,onChange}:{value?:FollowDays,disabled:boolean,onChange:(days?:FollowDays)=>void}){
  const title=tr('Remind me if no reply')
  return <Options label={value?tr(descriptions[value]):title}
    align="start" items={[...intervals.map(days=>({name:tr(labels[days]),checked:value===days,run:()=>onChange(days)})),
      {name:tr('No reminder'),checked:!value,divider:true,run:()=>onChange()}]}
    trigger={<button type="button" className="follow-picker" disabled={disabled} data-set={!!value} title={title}>
      <Clock size={16}/><span>{value?tr(descriptions[value]):title}</span><ChevronRight size={12}/>
    </button>}/>
}

function schedule(l:Letter){
  show({type:'snooze',ids:[l.id]})
}
function cancel(l:Letter){
  updateLetters([l.id],current=>waiting(current)?{...current,followUp:undefined}:current,tr('Reminder canceled'))
}
export function FollowUpStatus({l}:{l:Letter}){
  const now=useView(s=>s.now)
  if(l.folder!=='sent'||!l.followUp)return null
  return <em className={'mail-kind '+(l.followUp.replyId?'complete':'reply')}>
    {l.followUp.replyId?tr('Reply received'):l.followUp.due>now?tr('Waiting for reply'):tr('No reply yet')}
  </em>
}

function FollowUpButtons({l}:{l:Letter}){
  const draft=useInbox().drafts.find(d=>d.parent===l.id)
  return <div className="cta-row">
    {(l.to||draft)&&<Button tone="main" onClick={()=>show({type:'compose',draft:draft||makeDraft(l)})}>
      <Reply size={15}/>{draft?tr('Resume reply'):tr('Follow up')}
    </Button>}
    <Button onClick={()=>cancel(l)}>{tr('Cancel reminder')}</Button>
  </div>
}

function FollowUpTime({l}:{l:Letter}){
  const now=useView(s=>s.now)
  const accounts=useMail(s=>s.accounts)
  const account=ownerOf(accounts,l.mailboxId||l.accountId)
  const offline=useMail(s=>account&&(account.paused||s.status[account.id]?.error||!navigator.onLine))
  if(!waiting(l))return null
  return <span className="follow-time"><Clock size={14}/>
    {l.followUp.due>now?tr('If nobody replies, remind me {0}',timeLabel(l.followUp.due,now,true)):
      offline?tr('Check this mailbox for replies. Sync is paused or unavailable.'):tr('No reply yet')}
  </span>
}

export function SentReminder({l}:{l:Letter}){
  const {letters}=useInbox()
  const accounts=useMail(s=>s.accounts)
  const demo=useDemo()
  if(l.folder!=='sent')return null
  if(l.followUp?.replyId){
    const reply=letters.find(r=>r.id===l.followUp?.replyId)
    return <div className="sent-reminder answered"><Check size={15}/>{tr('Reply received')}
      {reply&&<Button tone="quiet" onClick={()=>openLetter(reply)}>{tr('View reply')}<ChevronRight size={13}/></Button>}</div>
  }
  if(!waiting(l)){
    if(!demo&&(!l.messageId||!ownerOf(accounts,l.mailboxId||l.accountId)))return null
    return <div className="sent-reminder"><Button tone="quiet" onClick={()=>schedule(l)}><Clock size={15}/>{tr('Remind me if no reply')}</Button></div>
  }
  return <div className="sent-reminder active">
    <FollowUpTime l={l}/>
    <IconButton label={tr('Change reminder')} onClick={()=>schedule(l)}><Clock size={16}/></IconButton>
    <FollowUpButtons l={l}/>
  </div>
}

export function FollowUpCard({l,subject=l.subject}:{l:Letter,subject?:string}){
  const now=useView(s=>s.now)
  const recipient=mailIdentity(useInbox(),l,42,{recipient:true})
  return <>
    <button className="card-hit" aria-label={tr('View sent message')+' · '+subject} onClick={()=>openLetter(l)}/>
    {recipient.avatar}
    <div className="card-content">
      <div className="meta"><b>{recipient.name}</b><MailboxLabel mail={l}/><time>{timeLabel(l.time,now)}</time></div>
      <h2>{subject}</h2>
      <FollowUpTime l={l}/>
      <div className="card-footer">
        <FollowUpButtons l={l}/>
        <button className="read-original" aria-label={tr('View sent message')} onClick={()=>openLetter(l)}>
          <span>{tr('View sent message')}</span><ChevronRight size={14}/>
        </button>
      </div>
    </div>
    <div className="corner">
      <IconButton label={tr('Change reminder')} onClick={()=>schedule(l)}><Clock size={16}/></IconButton>
    </div>
  </>
}
