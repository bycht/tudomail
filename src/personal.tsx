import { useState } from 'react'
import { Switch } from '@base-ui/react/switch'
import { useData, useDemo, show, dismiss, switchBox, pref, resetBox, stopArchiving } from './store.ts'
import type { Box } from './model.ts'
import { Sheet, Button } from './ui.tsx'
import { Check, ChevronRight, Keyboard, Monitor, Moon, Sun, SmartMail, Tray, ShieldCheck, Trash, Upload, Gear, Keys, Info, RotateCcw, Inbox, Archive } from './icons.ts'
import { mod } from './sidebar.tsx'

export function Accounts(){
  const {box,demo,local}=useData()
  return <Sheet title="切换邮箱" className="accounts">
    <section className="sheet-scroll">
      {([['demo','示例邮箱',SmartMail,demo],['local','本机邮箱',Tray,local]] as const).map(([id,title,Icon,b])=>
        <button data-kubai-trigger="" key={id} className="account-select" aria-pressed={id===box} onClick={()=>switchBox(id)}>
          <Icon size={36} color={id==='demo'?'#4e90ff':'#67ae91'} trigger="parent"/><span><b>{title}</b>
            <small>{id==='demo'?'体验模拟申请、回复与退订':b.letters.length?`已保存 ${b.letters.length} 封邮件`:'查看你导入的邮件'}</small></span>
          {box===id&&<Check size={19}/>}
        </button>)}
      <div className="hint-row"><Info size={16}/>两套数据相互独立。你可以随时切换，或在设置中恢复示例。</div>
    </section>
    <footer className="sheet-foot"><Button onClick={()=>show({type:'settings'})}>设置</Button><i/><Button tone="main" onClick={()=>show({type:'import'})}><Upload size={16}/>导入邮件</Button></footer>
  </Sheet>
}

const shortcuts=[
  ['搜索邮件',[mod,'K'],['/']],['写邮件',['C']],['专注模式',['F']],['切换专注事项',['←'],['→']],
  ['今日行动',['1']],['收件箱',['2']],['星标邮件',['3']],['收起或展开侧栏',['[']],
  ['发送示例或交给邮件客户端',[mod,'Enter']],['关闭当前窗口',['Esc']],['显示快捷键',['?']]
] as const
export function Shortcuts(){
  return <Sheet title="键盘快捷键" headingIcon={<Keys size={32} color="#658ee0"/>} className="shortcut-list">
    <section className="sheet-scroll">
      {shortcuts.map(([action,keys,more])=><div key={action}><span>{action}</span>{keys.map(k=><kbd key={k}>{k}</kbd>)}{more&&<><small>或</small>{more.map(k=><kbd key={k}>{k}</kbd>)}</>}</div>)}
    </section>
  </Sheet>
}
export function Preferences(){
  const {theme,name,motion,local}=useData()
  const demo=useDemo()
  const [rulesOpen,openRules]=useState(false)
  const [reset,setReset]=useState<Box>()
  const [updated,setUpdated]=useState(name)
  const save=()=>{if(updated.trim())pref({name:updated.trim()});else setUpdated(name)}
  return <Sheet title="设置" className="preferences" headingIcon={<Gear size={33} color="#8293b6"/>} onClose={()=>{save();dismiss()}}>
    <section className="sheet-scroll">
      <section className="settings-block">
        <h3>个人偏好</h3>
        <label className="setting"><span>怎么称呼你</span><input className="name-input" maxLength={8} value={updated} onBlur={save} onKeyDown={ev=>{if(ev.key==='Enter'&&!ev.nativeEvent.isComposing)ev.currentTarget.blur()}} onChange={ev=>setUpdated(ev.target.value)}/></label>
        <div className="setting"><span>外观</span>
          <div className="segments themes">{([['light','浅色',Sun],['dark','深色',Moon],['system','系统',Monitor]] as const).map(([id,title,Icon])=>
            <button key={id} data-kubai-trigger="" aria-pressed={id===theme} onClick={()=>pref({theme:id})}><Icon size={14} trigger="parent"/>{title}</button>)}</div>
        </div>
        <div className="setting">
          <span>界面动效</span>
          <Switch.Root checked={motion} onCheckedChange={motion=>pref({motion})} className="toggle" aria-label="界面动效"><Switch.Thumb className="switch-thumb"/></Switch.Root>
        </div>
        <button className="setting" onClick={()=>show({type:'help'})}><Keyboard size={18}/><span>键盘快捷键</span><ChevronRight size={16}/></button>
      </section>
      <section className="settings-block">
        <h3>邮箱与数据</h3>
        <button className="setting" onClick={()=>show({type:'account'})}><Inbox size={17}/><span>当前邮箱</span><small>{demo?'示例邮箱':'本机邮箱'}</small><ChevronRight size={16}/></button>
        <button className="setting" onClick={()=>show({type:'import'})}><Upload size={17}/><span>导入邮件</span><ChevronRight size={16}/></button>
        {!!local.rules?.length&&<>
          <button className="setting" aria-expanded={rulesOpen} onClick={()=>openRules(!rulesOpen)}><Archive size={17}/><span>订阅自动归档</span><small>{local.rules.length} 项</small><ChevronRight size={16}/></button>
          {rulesOpen&&<div className="rules-panel">
            <p>规则只应用于本机邮箱新导入的订阅。停止后，过去归档的邮件仍会保留。</p>
            {local.rules.map(rule=><div className="archive-rule" key={rule.key}>
              <div><b>{rule.title}</b><small>{rule.source}</small></div>
              <Button onClick={()=>stopArchiving(rule.key)} aria-label={'停止自动归档 '+rule.source}>停止</Button>
            </div>)}
          </div>}
        </>}
        <button className="setting" onClick={()=>setReset('demo')}><RotateCcw size={17}/><span>恢复示例邮件</span><ChevronRight size={16}/></button>
        {reset==='demo'&&<div className="manual-confirm"><p>重置示例邮箱里的邮件、草稿与处理记录？本机导入的邮件不会受影响。</p><Button onClick={()=>setReset(undefined)}>取消</Button><Button tone="main" onClick={()=>resetBox('demo')}>确认恢复</Button></div>}
        {!!(local.letters.length||local.drafts.length||local.rules?.length)&&<button className="setting danger-text" onClick={()=>setReset('local')}><Trash size={17}/><span>清空本机邮箱</span><ChevronRight size={16}/></button>}
        {reset==='local'&&<div className="manual-confirm"><p>将永久删除本机导入的 {local.letters.length} 封邮件和 {local.drafts.length} 份草稿，并清除自动归档规则，无法撤销。</p><Button onClick={()=>setReset(undefined)}>取消</Button><Button tone="danger" onClick={()=>resetBox('local')}>确认删除</Button></div>}
      </section>
      <div className="hint-row"><ShieldCheck size={16}/>信风 1.0 · 本机版<br/>邮件保存在浏览器的 IndexedDB 里，清除网站数据也会清除邮件。请保留原始文件。</div>
    </section>
  </Sheet>
}
