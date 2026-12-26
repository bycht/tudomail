import { languages, tr, qty } from './i18n.ts'
import { useState } from 'react'
import { Switch } from '@base-ui/react/switch'
import { useProfileName, useData, useDemo, show, dismiss, switchBox, pref, resetBox, stopArchiving } from './store.ts'
import type { Box } from './model.ts'
import { Sheet, Button } from './ui.tsx'
import { Check, ChevronRight, Keyboard, Monitor, Moon, Sun, SmartMail, Tray, Trash, Upload, Gear, Keys, RotateCcw, Inbox, Archive } from './icons.ts'
import { AIRow } from './aiSettings.tsx'
import { TranslationSettings } from './translationSettings.tsx'
import { useMail } from './sync.ts'
import { mod } from './sidebar.tsx'

export function Accounts(){
  const {box,demo,local}=useData()
  return <Sheet title={tr('Switch inbox')} className="accounts">
    <section className="sheet-scroll">
      {([['demo','Demo inbox',SmartMail,demo],['local','Local inbox',Tray,local]] as const).map(([id,title,Icon,b])=>
        <button data-kubai-trigger="" key={id} className="account-select" aria-pressed={id===box} onClick={()=>switchBox(id)}>
          <Icon size={36} color={id==='demo'?'#4e90ff':'#67ae91'} trigger="parent"/><span><b>{tr(title)}</b>
            <small>{id==='demo'?tr('Try out replies, offers and subscriptions'):b.letters.length?tr('{0} on this device',qty(b.letters.length,'message')):tr('Your imported messages')}</small></span>
          {box===id&&<Check size={19}/>}
        </button>)}
    </section>
    <footer className="sheet-foot"><Button onClick={()=>show({type:'settings'})}>{tr('Settings')}</Button><i/><Button tone="main" onClick={()=>show({type:'import'})}><Upload size={16}/>{tr('Import mail')}</Button></footer>
  </Sheet>
}

const shortcuts=[
  ['Search mail',[mod,'K'],['/']],['Compose',['C'],[mod,'N']],['Import mail',[mod,'O']],['Settings',[mod,',']],['Focus mode',['F']],['Previous or next action',['←'],['→']],
  ['Today',['1']],['Inbox',['2']],['Starred',['3']],['Toggle sidebar',['[']],
  ['Send',[mod,'Enter']],['Close panel',['Esc']],['Show shortcuts',['?']]
] as const
export function Shortcuts(){
  return <Sheet title={tr('Keyboard shortcuts')} headingIcon={<Keys size={32} color="#658ee0"/>} className="shortcut-list">
    <section className="sheet-scroll">
      {shortcuts.map(([action,keys,more])=><div key={action}><span>{tr(action)}</span>{keys.map(k=><kbd key={k}>{k}</kbd>)}{more&&<><small>{tr('or')}</small>{more.map(k=><kbd key={k}>{k}</kbd>)}</>}</div>)}
    </section>
  </Sheet>
}
export function Preferences(){
  const {theme,motion,local,lang,notifyCodes,notifyFollowUps,onlineLogos,autoMailImages}=useData()
  const name=useProfileName()
  const demo=useDemo()
  const {accounts,status,error,sending}=useMail()
  const attention=!!error||accounts.some(a=>!a.paused&&status[a.id]?.error)
  const [rulesOpen,openRules]=useState(false)
  const [reset,setReset]=useState<Box>()
  const [updated,setUpdated]=useState(name)
  const save=()=>{if(updated.trim()&&updated.trim()!==name)pref({name:updated.trim(),named:true});else setUpdated(name)}
  return <Sheet title={tr('Settings')} className="preferences" headingIcon={<Gear size={33} color="#8293b6"/>} onClose={()=>{save();dismiss()}}>
    <section className="sheet-scroll">
      <section className="settings-block">
        <label className="setting"><span>{tr('Display name')}</span><input className="name-input" placeholder={tr('Optional')} maxLength={24} value={updated} onBlur={save} onKeyDown={ev=>{if(ev.key==='Enter'&&!ev.nativeEvent.isComposing)ev.currentTarget.blur()}} onChange={ev=>setUpdated(ev.target.value)}/></label>
        <div className="setting language-setting">
          <span id="language-label">{tr('Language')}</span>
          <div className="segments languages" role="group" aria-labelledby="language-label">
            {languages.map(({id,name})=>
              <button key={id} type="button" lang={id} aria-pressed={lang===id} onClick={()=>pref({lang:id})}>{name}</button>)}
          </div>
        </div>
        <div className="setting"><span>{tr('Appearance')}</span>
          <div className="segments themes">{([['light','Light',Sun],['dark','Dark',Moon],['system','System',Monitor]] as const).map(([id,title,Icon])=>
            <button key={id} data-kubai-trigger="" aria-pressed={id===theme} onClick={()=>pref({theme:id})}><Icon size={14} trigger="parent"/>{tr(title)}</button>)}</div>
        </div>
        <div className="setting">
          <span>{tr('Animations')}</span>
          <Switch.Root checked={motion} onCheckedChange={motion=>pref({motion})} className="toggle" aria-label={tr('Animations')}><Switch.Thumb className="switch-thumb"/></Switch.Root>
        </div>
        <button className="setting" onClick={()=>show({type:'help'})}><Keyboard size={18}/><span>{tr('Keyboard shortcuts')}</span><ChevronRight size={16}/></button>
      </section>
      <TranslationSettings/>
      {window.breeze?.notices&&<section className="settings-block">
        <h3>{tr('Desktop notifications')}</h3>
        <div className="setting notify-setting">
          <span>{tr('Sign-in codes')}<small id="codes-hint">{tr('Click a Windows notification to copy a code. The digits stay hidden in the notification.')}</small></span>
          <Switch.Root checked={notifyCodes} onCheckedChange={notifyCodes=>pref({notifyCodes})} className="toggle" aria-label={tr('Sign-in codes')} aria-describedby="codes-hint"><Switch.Thumb className="switch-thumb"/></Switch.Root>
        </div>
        <div className="setting notify-setting">
          <span>{tr('Mail reminders and follow-ups')}<small id="follow-hint">{tr('Reminders still appear in Today when notifications are off.')}</small></span>
          <Switch.Root checked={notifyFollowUps} onCheckedChange={notifyFollowUps=>pref({notifyFollowUps})} className="toggle" aria-label={tr('Mail reminders and follow-ups')} aria-describedby="follow-hint"><Switch.Thumb className="switch-thumb"/></Switch.Root>
        </div>
      </section>}
      <section className="settings-block">
        <h3>{tr('Mail')}</h3>
        {window.breeze?.bodyImages&&<div className="setting notify-setting">
          <span>{tr('Automatically show external images')}<small id="mail-images-hint">{tr('Loading images directly can reveal your IP address and when you open mail to the sender.')}</small></span>
          <Switch.Root checked={autoMailImages===true} onCheckedChange={autoMailImages=>pref({autoMailImages})} className="toggle" aria-label={tr('Automatically show external images')} aria-describedby="mail-images-hint"><Switch.Thumb className="switch-thumb"/></Switch.Root>
        </div>}
        {window.breeze?.senderLogo&&<div className="setting notify-setting">
          <span>{tr('Look up missing logos')}<small id="sender-logo-hint">{tr('Only the organization domain is sent to Twenty.')}</small></span>
          <Switch.Root checked={onlineLogos} onCheckedChange={onlineLogos=>pref({onlineLogos})} className="toggle" aria-label={tr('Look up missing logos')} aria-describedby="sender-logo-hint"><Switch.Thumb className="switch-thumb"/></Switch.Root>
        </div>}
        {window.breeze?.mail&&<button className="setting" onClick={()=>show({type:accounts.length||error?'account':'mailSetup'})}>
          <Inbox size={17}/><span>{tr('Mail accounts')}</span>{attention?<small className="danger-text">{tr('Check connection')}</small>:<small>{accounts.length||tr('Add account')}</small>}<ChevronRight size={16}/></button>}
        {window.breeze?.ai&&<AIRow open={()=>show({type:'ai'})}/>}
        {!window.breeze?.mail&&<button className="setting" onClick={()=>show({type:'account'})}><Inbox size={17}/><span>{tr('Active inbox')}</span><small>{demo?tr('Demo inbox'):tr('Local inbox')}</small><ChevronRight size={16}/></button>}
        <button className="setting" onClick={()=>show({type:'import'})}><Upload size={17}/><span>{tr('Import mail')}</span><ChevronRight size={16}/></button>
        {!!local.rules?.length&&<>
          <button className="setting" aria-expanded={rulesOpen} onClick={()=>openRules(!rulesOpen)}><Archive size={17}/><span>{tr('Auto-archive')}</span><small>{local.rules.length}</small><ChevronRight size={16}/></button>
          {rulesOpen&&<div className="rules-panel">
            {local.rules.map(rule=><div className="archive-rule" key={rule.key}>
              <div><b>{rule.title}</b><small>{rule.source}</small></div>
              <Button onClick={()=>stopArchiving(rule.key)} aria-label={tr('Stop auto-archiving {0}',rule.source)}>{tr('Stop')}</Button>
            </div>)}
          </div>}
        </>}
        {demo&&<button className="setting" onClick={()=>setReset('demo')}><RotateCcw size={17}/><span>{tr('Reset demo inbox')}</span><ChevronRight size={16}/></button>}
        {reset==='demo'&&<div className="manual-confirm"><p>{tr('Reset demo messages, drafts and actions? Your local inbox will stay as it is.')}</p><Button onClick={()=>setReset(undefined)}>{tr('Cancel')}</Button><Button tone="main" disabled={!!sending} onClick={()=>resetBox('demo')}>{tr('Reset demo')}</Button></div>}
        {!accounts.length&&!!(local.letters.length||local.drafts.length||local.rules?.length)&&<button className="setting danger-text" onClick={()=>setReset('local')}><Trash size={17}/><span>{tr('Clear local inbox')}</span><ChevronRight size={16}/></button>}
        {reset==='local'&&<div className="manual-confirm"><p>{tr('Permanently delete {0}, {1} and all rules on this device? This can’t be undone.',qty(local.letters.length,'message'),qty(local.drafts.length,'draft'))}</p><Button onClick={()=>setReset(undefined)}>{tr('Cancel')}</Button><Button tone="danger" disabled={!!sending} onClick={()=>resetBox('local')}>{tr('Delete forever')}</Button></div>}
      </section>
    </section>
  </Sheet>
}
