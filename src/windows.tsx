import { tr } from './i18n.ts'
import { useState, useEffect } from 'react'
import { useView, useInbox } from './store.ts'
import { FocusView } from './today.tsx'
import { Sheet } from './ui.tsx'
import { Compose } from './compose.tsx'
import { ContactDetails } from './profiles/ContactDetails.tsx'
import { Sidebar } from './sidebar.tsx'

import { Mailbox, MailReader, Lookup } from './mail.tsx'
import { Snooze } from './snooze.tsx'
import { Application, Subscriptions } from './process.tsx'
import { ImportDialog } from './import.tsx'
import { AISettings } from './aiSettings.tsx'
import { MailSetupDialog, MailAccounts } from './accounts.tsx'
import { Accounts, Preferences, Shortcuts } from './personal.tsx'
export const OtherViews=Mailbox

export function Windows(){
  const {letters}=useInbox()
  const active=useView(s=>s.overlay)
  const [retained,keep]=useState(active)
  useEffect(()=>{
    if(active) {keep(active);return}
    const timer=setTimeout(()=>keep(undefined),250)
    return ()=>clearTimeout(timer)
  },[active])
  const current=active||retained
  if(!current)return null
  switch (current.type) {
    case 'contact':return <ContactDetails key={JSON.stringify([current.id,current.memberId])} {...current}/>
    case 'letter': {
      const letter=letters.find(l=>l.id===current.id)
      return letter?<MailReader key={letter.id} letter={letter} fileIndex={current.file}/>:null
    }
    case 'offer': {
      const letter=letters.find(l=>l.id===current.id)
      return letter?<Application letter={letter}/>:null
    }
    case 'subscriptions':return <Subscriptions ids={current.ids}/>
    case 'snooze':return <Snooze {...current}/>
    case 'account':return window.breeze?.mail?<MailAccounts/>:<Accounts/>
    case 'mailSetup':return <MailSetupDialog id={current.id}/>
    case 'settings':return <Preferences/>
    case 'ai':return <AISettings/>
    case 'help':return <Shortcuts/>
    case 'search':return <Lookup initial={current.query} index={current.index}/>
    case 'import':return <ImportDialog files={current.files}/>
    case 'focus':return <FocusView start={current.id} order={current.order}/>
    case 'compose':return <Compose draft={current.draft} partial={current.partial} key={current.draft.id}/>
    case 'navigation':return <Sheet title={tr('Main menu')} kind="nav-sheet"><Sidebar drawer/></Sheet>
  }
}
