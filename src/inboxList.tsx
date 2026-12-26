import {tr,language} from './i18n.ts'
import {timeLabel,matchingFile} from './model.ts'
import type {InboxRow} from './inboxView.ts'
import type {Letter} from './model.ts'
import {Avatar,Options,type Choice} from './ui.tsx'
import {RowMenu} from './mail.tsx'
import {MailboxLabel} from './mailboxLabel.tsx'
import {mailIdentity} from './profiles/MailIdentity.tsx'
import {Archive,CheckCheck,Chats,Paperclip,Star,More,MailOpen} from './icons.ts'
import {updateLetters,move,openLetter,useInbox,useView,view} from './store.ts'
import {summaryOf} from './brief.ts'
import {useTranslatedLetter} from './translation.ts'
import {ReadTopic} from './readTranslation.tsx'

function ThreadMenu({row,l}:{row:InboxRow,l:Letter}){
  const items:Choice[]=[{name:tr('View email'),icon:<MailOpen size={15}/>,run:()=>openLetter(l)}]
  const unread=row.members.filter(m=>!m.read)
  if(unread.length)items.push({name:tr('Mark {0} inbox messages as read',unread.length),icon:<CheckCheck size={16}/>,
    run:()=>updateLetters(unread.map(m=>m.id),{read:true},tr('Marked as read'))})
  items.push({name:tr('Archive {0} inbox messages',row.members.length),icon:<Archive size={16}/>,
    run:()=>move(row.members.map(m=>m.id),'archive')})
  return <Options items={items} label={tr('Message options')+' · '+(row.discussion?.name||l.subject)}
    trigger={<button type="button" className="icon-btn"><More size={17}/></button>}/>
}

export function InboxLine({row,letter,hit,active,account,query}:{row:InboxRow,letter:Letter,hit?:Letter,active:boolean,account?:string,query:string}){
  const now=useView(s=>s.now)
  const {discussion}=row
  const file=query?matchingFile(hit||letter,query):undefined
  const sender=mailIdentity(useInbox(),letter,38)
  const name=discussion?.people.map(p=>p.name).join(language()==='en'?', ':'、')||sender.name
  const {letter:display,ref}=useTranslatedLetter(hit||letter)
  const subject=discussion?.name||display.subject
  const summary=summaryOf(display)
  const star=row.members.some(l=>l.star)
  const hasFile=row.members.some(l=>l.files?.some((_,i)=>!l.inlineFiles?.includes(i)))
  function choose(){
    if(file){openLetter(hit||letter,file.index);return}
    if(!discussion&&!letter.read)updateLetters([letter.id],{read:true})
    view({chat:letter.id,anchor:discussion?hit?.id:undefined,chatOrigin:undefined,inboxMode:'topics',fromList:undefined})
  }
  return <div ref={file&&discussion?undefined:ref} className="inbox-entry" data-unread={row.unread>0}>
    <button type="button" className="mail-hit inbox-hit" aria-current={active?'true':undefined} onClick={choose}>
      {discussion&&discussion.people.length>1?<Avatar l={letter} size={38}/>:sender.avatar}
      <span className="inbox-copy">
        <span className="inbox-sender"><b>{name}</b>
          <MailboxLabel mail={letter} selected={account}/>
          {star&&<Star className="saved-star" size={12} variant="fill"/>}
          <time>{timeLabel(row.members[0].time,now)}</time>
        </span>
        <span className="inbox-subject">{discussion?<ReadTopic topic={discussion}/>:<b title={subject}>{subject}</b>}
          {discussion&&<small aria-label={tr('The discussion covers {0} messages',discussion.letters.length)}><Chats size={13}/>{discussion.letters.length}</small>}
          {hasFile&&<Paperclip size={12}/>}
        </span>
        {(file||summary&&summary!==subject)&&<span className="inbox-snippet">{file?file.name:summary}</span>}
      </span>
    </button>
    <div className="inbox-menu">{discussion?<ThreadMenu row={row} l={letter}/>:<RowMenu l={letter} subject={display.subject}/>}</div>
  </div>
}
