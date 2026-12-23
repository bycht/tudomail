import { languages, tr, qty } from './i18n.ts'
import { useState } from 'react'
import { Switch } from '@base-ui/react/switch'
import { useData, useDemo, show, dismiss, switchBox, pref, resetBox, stopArchiving } from './store.ts'
import type { Box } from './model.ts'
import { Sheet, Button } from './ui.tsx'
import { Check, ChevronRight, Keyboard, Monitor, Moon, Sun, SmartMail, Tray, ShieldCheck, Trash, Upload, Gear, Keys, Info, RotateCcw, Inbox, Archive } from './icons.ts'
import { AIRow } from './aiSettings.tsx'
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
      <div className="hint-row"><Info size={16}/>{tr('Each inbox keeps its own messages and drafts. You can reset the demo in Settings.')}</div>
    </section>
    <footer className="sheet-foot"><Button onClick={()=>show({type:'settings'})}>{tr('Settings')}</Button><i/><Button tone="main" onClick={()=>show({type:'import'})}><Upload size={16}/>{tr('Import mail')}</Button></footer>
  </Sheet>
}

const shortcuts=[
  ['Search mail',[mod,'K'],['/']],['Compose',['C'],[mod,'N']],['Import mail',[mod,'O']],['Settings',[mod,',']],['Focus mode',['F']],['Previous or next action',['←'],['→']],
  ['Today',['1']],['Inbox',['2']],['Starred',['3']],['Toggle sidebar',['[']],
  ['Send demo or open mail app',[mod,'Enter']],['Close panel',['Esc']],['Show shortcuts',['?']]
] as const
export function Shortcuts(){
  return <Sheet title={tr('Keyboard shortcuts')} headingIcon={<Keys size={32} color="#658ee0"/>} className="shortcut-list">
    <section className="sheet-scroll">
      {shortcuts.map(([action,keys,more])=><div key={action}><span>{tr(action)}</span>{keys.map(k=><kbd key={k}>{k}</kbd>)}{more&&<><small>{tr('or')}</small>{more.map(k=><kbd key={k}>{k}</kbd>)}</>}</div>)}
    </section>
  </Sheet>
}
export function Preferences(){
  const {theme,name,motion,local,lang}=useData()
  const demo=useDemo()
  const [rulesOpen,openRules]=useState(false)
  const [reset,setReset]=useState<Box>()
  const [updated,setUpdated]=useState(name)
  const save=()=>{if(updated.trim())pref({name:updated.trim()});else setUpdated(name)}
  return <Sheet title={tr('Settings')} className="preferences" headingIcon={<Gear size={33} color="#8293b6"/>} onClose={()=>{save();dismiss()}}>
    <section className="sheet-scroll">
      <section className="settings-block">
        <h3>{tr('Preferences')}</h3>
        <label className="setting"><span>{tr('Display name')}</span><input className="name-input" maxLength={24} value={updated} onBlur={save} onKeyDown={ev=>{if(ev.key==='Enter'&&!ev.nativeEvent.isComposing)ev.currentTarget.blur()}} onChange={ev=>setUpdated(ev.target.value)}/></label>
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
      <section className="settings-block">
        <h3>{tr('Inboxes and data')}</h3>
        {window.breeze?.ai&&<AIRow open={()=>show({type:'ai'})}/>}
        <button className="setting" onClick={()=>show({type:'account'})}><Inbox size={17}/><span>{tr('Active inbox')}</span><small>{demo?tr('Demo inbox'):tr('Local inbox')}</small><ChevronRight size={16}/></button>
        <button className="setting" onClick={()=>show({type:'import'})}><Upload size={17}/><span>{tr('Import mail')}</span><ChevronRight size={16}/></button>
        {!!local.rules?.length&&<>
          <button className="setting" aria-expanded={rulesOpen} onClick={()=>openRules(!rulesOpen)}><Archive size={17}/><span>{tr('Auto-archive')}</span><small>{local.rules.length}</small><ChevronRight size={16}/></button>
          {rulesOpen&&<div className="rules-panel">
            <p>{tr('These rules apply to newly imported newsletters. Stopping a rule keeps older messages in Archive.')}</p>
            {local.rules.map(rule=><div className="archive-rule" key={rule.key}>
              <div><b>{rule.title}</b><small>{rule.source}</small></div>
              <Button onClick={()=>stopArchiving(rule.key)} aria-label={tr('Stop auto-archiving {0}',rule.source)}>{tr('Stop')}</Button>
            </div>)}
          </div>}
        </>}
        <button className="setting" onClick={()=>setReset('demo')}><RotateCcw size={17}/><span>{tr('Reset demo inbox')}</span><ChevronRight size={16}/></button>
        {reset==='demo'&&<div className="manual-confirm"><p>{tr('Reset demo messages, drafts and actions? Your local inbox will stay as it is.')}</p><Button onClick={()=>setReset(undefined)}>{tr('Cancel')}</Button><Button tone="main" onClick={()=>resetBox('demo')}>{tr('Reset demo')}</Button></div>}
        {!!(local.letters.length||local.drafts.length||local.rules?.length)&&<button className="setting danger-text" onClick={()=>setReset('local')}><Trash size={17}/><span>{tr('Clear local inbox')}</span><ChevronRight size={16}/></button>}
        {reset==='local'&&<div className="manual-confirm"><p>{tr('Permanently delete {0}, {1} and all rules on this device? This can’t be undone.',qty(local.letters.length,'message'),qty(local.drafts.length,'draft'))}</p><Button onClick={()=>setReset(undefined)}>{tr('Cancel')}</Button><Button tone="danger" onClick={()=>resetBox('local')}>{tr('Delete forever')}</Button></div>}
      </section>
      <div className="hint-row"><ShieldCheck size={16}/>Breeze Mail 1.3 · {window.breeze?'Windows':'Web'}<br/>{[tr('Mail is saved locally.'),window.breeze?.ai&&tr('AI actions share selected text only when connected.'),tr('Keep your original files.')].filter(Boolean).join(lang==='en'?' ':'')}</div>
    </section>
  </Sheet>
}
