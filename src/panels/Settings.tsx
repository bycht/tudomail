import {useEffect,useLayoutEffect,useRef,useState,type ReactNode} from 'react'
import clsx from 'clsx'
import {languageNames,tr,type Language,type Message} from '../i18n.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Btn,Ib,Kbd,Pick,Seg,Spin,Switch,useGlide} from '../ui/parts.tsx'
import {fade} from '../design/motion.ts'
import {serviceMark} from '../ui/Face.tsx'
import {inbox,pref,useAI,useData,useDemo,useProfileName} from '../store.ts'
import {useView,view,type SettingsPart} from '../view.ts'
import {closeOver,useStage} from '../stage.ts'
import {showSample} from '../nav.ts'
import {choiceMenu,openMenu} from '../menus.ts'
import {useMailboxes,type Mailbox} from '../mailboxes.ts'
import {changeAccount,refreshMail,useMail} from '../sync.ts'
import {ahead,inText,rowTime} from '../when.ts'
import {now} from '../clock.ts'
import {figure} from '../cards/words.ts'
import {toast} from '../toast.ts'
import {languageLabel,writtenLabel} from '../translationCore.ts'
import {translationConnected} from '../translation.ts'
import {countHistory,pauseHistoryTranslation,startHistoryTranslation,useTranslationHistory} from '../translationHistory.ts'
import {aiTrouble} from '../aiState.ts'
import {disconnectAI,resumeAI,tryAI,type Trial} from '../assistant.ts'
import {aheads,holdTimes,tones,type Ahead,type Tone} from '../prefs.ts'
import {modifier} from '../shell/Side.tsx'
import {wipe} from '../wipe.ts'
import {visit} from '../links.ts'
import {Over} from './Over.tsx'
import {onShut} from './shut.ts'

// Few choices, each on one line with what it changes.
export const parts:{key:SettingsPart,name:Message,icon:IconName}[]=[{key:'box',name:'Mailboxes',icon:'Envelope'},{key:'look',name:'Looks',icon:'Sun'},{key:'read',name:'Reading mail',icon:'Language'},{key:'reply',name:'Answering',icon:'ArrowUturnLeft'},
  {key:'ai',name:'AI',icon:'Sparkles'},{key:'bell',name:'Reminders',icon:'Bell'},{key:'keys',name:'Shortcuts',icon:'CommandLine'},{key:'about',name:'About',icon:'QuestionMarkCircle'}]
export const shutSettings=()=>closeOver('set',()=>view({settings:undefined,mailboxOpen:undefined}))
export function SettingsBox(){
  const part=useView(s=>s.settings)
  return part?<Box part={part}/>:null
}
function Box({part}:{part:SettingsPart}){
  const phone=useStage(s=>s.width==='phone'),[menu,setMenu]=useState(phone),open=useView(s=>s.mailboxOpen),boxes=useMailboxes(),box=part==='box'?boxes.find(b=>b.id===open):undefined
  const nav=useGlide<HTMLElement>(part),body=useRef<HTMLDivElement>(null),first=useRef(true),name=box?box.provider:tr(parts.find(p=>p.key===part)!.name)
  useEffect(()=>onShut('set',()=>void shutSettings()),[])
  useLayoutEffect(()=>{if(first.current)first.current=false;else fade(body.current,0,8)},[part,open])
  return <Over name="set" shut={tr('Close the settings')} onShut={()=>void shutSettings()}><section className="tk-set" role="dialog" aria-label={tr('Settings')} data-box="" tabIndex={-1}>
    {(!phone||menu)&&<nav aria-label={tr('Settings')} data-glide="" ref={nav}><h2>{tr('Settings')}{phone&&<Ib icon="XMark" size={20} label={tr('Close')} tip={false} style={{float:'right',margin:'-12px -6px 0 0'}} onClick={()=>void shutSettings()}/>}</h2>
      {parts.map(p=><button key={p.key} className="tk-nav-item" type="button" aria-current={p.key===part&&!menu?'page':undefined} onClick={()=>{view({settings:p.key,mailboxOpen:undefined});setMenu(false)}}><Icon name={p.icon} lit/><span>{tr(p.name)}</span></button>)}</nav>}
    {(!phone||!menu)&&<div className="tk-set-in"><header>{phone&&<Ib icon="ArrowLeft" size={20} label={tr('Back')} tip={false} style={{margin:'0 4px 0 -16px'}} onClick={()=>box?view({mailboxOpen:undefined}):setMenu(true)}/>}
      {!phone&&box&&<Ib icon="ArrowLeft" label={tr('Back to the mailboxes')} tip={false} style={{margin:'0 4px 0 -12px'}} onClick={()=>view({mailboxOpen:undefined})}/>}<span style={{flex:1}}>{name}</span><Ib icon="XMark" label={tr('Close')} hot="Esc" onClick={()=>void shutSettings()}/></header>
      <div className="tk-scroll"><div ref={body}>{box?<OneBox key={box.id} box={box}/>:part==='box'?<Boxes/>:part==='look'?<Looks/>:part==='read'?<Reading/>:part==='reply'?<Answering/>:part==='ai'?<Assistant/>:part==='bell'?<Bells/>:part==='keys'?<Keys/>:<About/>}</div></div></div>}
  </section></Over>
}
function Option({name,say,children,tall,className,gap}:{name:ReactNode,say?:ReactNode,children?:ReactNode,tall?:boolean,className?:string,gap?:number}){
  return <div className={clsx('tk-opt',tall&&'is-tall',className)} style={gap?{gap}:undefined}><p>{name}{say&&<span>{say}</span>}</p>{children}</div>
}
const Flip=({name,say,on,flip,className}:{name:string,say?:string,on:boolean,flip:()=>void,className?:string})=><Option name={name} say={say} className={className}><Switch on={on} label={name} onFlip={flip}/></Option>

// ---- mailboxes ----
const many=(n:number)=>n===1?tr('1 email'):tr('{0} emails',figure(n))
const mailOf=(id:string)=>inbox().letters.filter(l=>l.accountId===id||l.mailboxId===id).length
const sampleSizes=[1204,380]
function stateOf(b:Mailbox){
  return b.paused?{text:tr('Paused'),tone:''}:b.error==='login'||b.error==='smtpLogin'?{text:tr('Wrong password'),tone:'is-bad'}:b.error?{text:tr('Not reached'),tone:'is-warn'}:{text:tr('Connected'),tone:'is-ok'}
}
function Boxes(){
  const boxes=useMailboxes(),demo=useDemo(),{letters,drafts}=useData(s=>s.local),error=useMail(s=>s.error),size=useSize()
  const count=(b:Mailbox,i:number)=>demo?sampleSizes[i]:mailOf(b.id),lately=(b:Mailbox)=>b.busy?tr('Receiving'):b.at?tr('last received {0}',ahead(inText(rowTime(b.at,now())))):demo&&!b.error?tr('received just now'):''
  return <>{boxes.map((b,i)=>{const state=stateOf(b);return <div key={b.id} className="tk-opt is-box is-go"><button className="tk-hitbox" type="button" aria-label={tr('Settings of {0}',b.email)} onClick={()=>view({mailboxOpen:b.id})}/><span className="tk-av is-32 is-org" aria-hidden="true">{serviceMark(b.provider)}</span>
      <p>{b.email}<span>{[b.label,many(count(b,i)),lately(b)].filter(Boolean).join(tr(', '))}</span></p><span className={clsx('tk-tag',state.tone)}>{state.text}</span>{b.error==='login'&&!b.paused&&<Btn size="s" style={{position:'relative'}} onClick={()=>view({join:{id:b.id,why:'login'}})}>{tr('Enter it again')}</Btn>}<Icon name="ChevronRight"/></div>})}
    {error&&<div className="tk-note is-bad"><Icon name="LockClosed"/><span>{tr('The passwords kept by the system can’t be read, so nothing can be received or sent. Saved mail is still here')}</span></div>}
    <Option name={boxes.length?tr('Add another mailbox'):tr('Add a mailbox')} say={tr('What they ask of you ends up on one page')}><Btn icon="Plus" onClick={()=>view({join:{}})}>{tr('Add a mailbox')}</Btn></Option>
    <Option name={tr('Import old mail')} say={tr('Takes .eml and .txt, 50 emails at a time')}><Btn icon="ArrowDownTray" onClick={()=>view({drop:[]})}>{tr('Import')}</Btn></Option>
    {demo?<Option name={tr('The sample')} say={tr('You are looking at it. Nothing here touches your mail')}><Btn onClick={()=>{view({settings:undefined});showSample(false)}}>{letters.length||useMail.getState().accounts.length?tr('Back to my mail'):tr('Leave the sample')}</Btn></Option>:
      <Option name={tr('The sample')} say={tr('Try things out with made-up mail. Yours is not touched')}><Btn onClick={()=>{view({settings:undefined});showSample(true)}}>{tr('See the sample')}</Btn></Option>}
    <Option name={tr('Mail on this computer')} say={demo?many(1584)+tr(', ')+'2.1 GB':[many(letters.length),size].filter(Boolean).join(tr(', '))}><Btn tone="bad" disabled={!demo&&!letters.length&&!drafts.length} onClick={wipe}>{tr('Clear')}</Btn></Option></>
}
function useSize(){
  const [size,set]=useState('')
  useEffect(()=>{void navigator.storage?.estimate?.().then(({usage})=>{if(usage&&usage>1e6)set(usage>1e9?(usage/1e9).toFixed(1)+' GB':Math.round(usage/1e6)+' MB')}).catch(()=>{})},[])
  return size
}
const notHere=(what:string)=>toast(what,{icon:'Envelope'})
function OneBox({box:b}:{box:Mailbox}){
  const demo=useDemo(),labels=useData(s=>s.labels),state=stateOf(b),[label,name]=useState(b.label),changing=useMail(s=>s.changing),i=useMailboxes().findIndex(x=>x.id===b.id)
  const save=(value:string)=>{name(value);pref({labels:{...labels,[b.id]:{...labels[b.id],label:value.trim().slice(0,24)||b.provider}}})}
  const n=demo?sampleSizes[i]:mailOf(b.id),first=b.account?.primaryAlias
  const aliasMenu=(el:Element,id:string|undefined,address:string)=>openMenu(el,id===undefined?[{label:tr('Use by default'),icon:'Check',go:()=>demo?notHere(tr('Not in the sample')):void changeAccount(b.id,'default')},{label:tr('Change the name'),icon:'PencilSquare',go:()=>view(demo?{}:{join:{id:b.id}})}]:
    [{label:tr('Use by default'),icon:'Check',go:()=>demo?notHere(tr('Not in the sample')):void changeAccount(id,'default')},{label:tr('Change'),icon:'PencilSquare',go:()=>view({alias:{account:b.id,id}})},{rule:true},{label:tr('Take it off'),icon:'Trash',bad:true,go:()=>demo?notHere(tr('Not in the sample')):void changeAccount(id,'removeAlias')}],{width:152,name:address})
  const bye=()=>view({ask:{title:tr('Take {0} off?',b.email),text:tr('{0} on this computer are deleted. Drafts, sent mail and the mail on the server stay.',many(n)),yes:tr('Take it off'),go:()=>{
    if(demo){notHere(tr('The sample keeps its mailboxes'));return}
    void changeAccount(b.id,'remove').then(ok=>{if(ok)view({mailboxOpen:undefined})})
  }}})
  return <><div className="tk-opt is-box"><span className="tk-av is-40 is-org" aria-hidden="true">{serviceMark(b.provider)}</span><p><b>{b.email}</b><span>{b.paused?tr('{0}, no new mail comes in',many(n)):[many(n),b.at?tr('last received {0}',ahead(inText(rowTime(b.at,now())))):demo&&!b.error?tr('received just now'):''].filter(Boolean).join(tr(', '))}</span></p><span className={clsx('tk-tag',state.tone)}>{state.text}</span></div>
    {b.error&&!b.paused&&<div className="tk-note is-bad" style={{margin:'0 0 8px'}}><Icon name={b.error==='login'?'Key':'ServerStack'}/><span>{b.error==='login'?tr('The password was changed or the code ran out. Enter a new one'):b.error==='smtpLogin'?tr('Receiving works, sending does not. Check the sending login'):tr('Its server did not answer. Trying again by itself')}</span>
      {b.error==='login'||b.error==='smtpLogin'?<Btn size="s" onClick={()=>view({join:{id:b.id,why:'login'}})}>{tr('Enter it again')}</Btn>:<Btn size="s" onClick={()=>void refreshMail(false,false,b.id)}>{tr('Try now')}</Btn>}</div>}
    <Option name={tr('What to call it')} say={tr('Only on this computer, nobody else sees it')}><label className="tk-field" style={{width:148}}><input type="text" value={label} maxLength={24} onChange={e=>save(e.target.value)} aria-label={tr('What to call it')}/></label></Option>
    <Option name={tr('Addresses to send from')} tall gap={10}><ul className="tk-sends"><li><span className="tk-cut">{b.email}</span>{!first&&<span className="tk-tag">{tr('default')}</span>}<Ib icon="EllipsisHorizontal" label={tr('More about {0}',b.email)} tip={false} onClick={e=>aliasMenu(e.currentTarget,undefined,b.email)}/></li>
      {b.aliases.map(a=><li key={a.id}><span className="tk-cut">{a.email}</span><span className="tk-tag">{a.id===first?tr('default'):tr('alias')}</span><Ib icon="EllipsisHorizontal" label={tr('More about {0}',a.email)} tip={false} onClick={e=>aliasMenu(e.currentTarget,a.id,a.email)}/></li>)}</ul>
      <Btn tone="quiet" icon="Plus" style={{marginLeft:-8}} onClick={()=>view({alias:{account:b.id}})}>{tr('Add an address to send from')}</Btn></Option>
    <Flip name={tr('Receive new mail')} say={tr('When it is off, everything you have stays')} on={!b.paused} flip={()=>{
      if(demo){notHere(tr('The sample never receives mail'));return}
      if(!changing)void changeAccount(b.id,b.paused?'resume':'pause').then(ok=>{if(ok)toast(b.paused?tr('Receiving again'):tr('Not receiving for now. Everything you have stays'),{icon:'Inbox'})})
    }}/>
    <Option name={tr('Server and password')} say={b.host}><Btn onClick={()=>demo?notHere(tr('Not in the sample')):view({join:{id:b.id}})}>{tr('Change')}</Btn></Option>
    <Option name={tr('Take this mailbox off')} say={tr('Only what is on this computer. The mail on the server stays')}><Btn tone="bad" onClick={bye}>{tr('Take it off')}</Btn></Option></>
}

// ---- looks ----
function Looks(){
  const {theme,lang,motion,autoNext}=useData()
  const tile=(key:'light'|'dark'|'system',name:string,look:string)=><button className="tk-tile" type="button" role="radio" aria-checked={theme===key} onClick={()=>pref({theme:key})}><span className={'tk-look'+look}><span><i/><i/><i/></span></span>{name}</button>
  return <><Option name={tr('Colours')} tall><div className="tk-tiles" role="radiogroup" aria-label={tr('Colours')}>{tile('light',tr('Light'),'')}{tile('dark',tr('Dark'),' is-dark')}{tile('system',tr('Like the system'),' is-both')}</div></Option>
    <Option name={tr('Language of the app')}><Pick width={148} onClick={e=>choiceMenu(e.currentTarget,(Object.keys(languageNames) as Language[]).map(value=>({value,label:languageNames[value]})),lang,value=>pref({lang:value}),148,tr('Language of the app'))}>{languageNames[lang]}</Pick></Option>
    <Flip name={tr('Motion')} say={tr('When it is off, cards disappear without flying')} on={motion} flip={()=>pref({motion:!motion})}/>
    <Flip name={tr('On to the next one')} say={tr('Finish a card while reading and the next one opens')} on={autoNext} flip={()=>pref({autoNext:!autoNext})}/></>
}

// ---- reading ----
const readable=['zh-CN','en','ja','ko'] as const
function Reading(){
  const {translation,lang,marks,autoMailImages,onlineLogos}=useData(),demo=useDemo(),reading=translation.reading||lang,off=!translation.enabled&&!demo||reading==='raw'
  const label=(code:string)=>code==='zh-CN'?writtenLabel(code):languageLabel(code)
  const set=(code:string)=>pref({translation:{...translation,reading:code==='raw'?'raw':code,enabled:code!=='raw',cloud:code!=='raw'}})
  return <><Option name={tr('Translate into')} say={tr('The original is always one click away')}><Pick width={148} onClick={e=>choiceMenu(e.currentTarget,[...readable.map(value=>({value:value as string,label:label(value)})),{value:'raw',label:tr('No translation')}],off?'raw':reading,set,148,tr('Translate into'))}>{off?tr('No translation'):label(reading)}</Pick></Option>
    {!off&&<OldMail target={reading}/>}
    <Flip name={tr('Mark what matters')} say={tr('The lines a card was made from are marked in yellow')} on={marks} flip={()=>pref({marks:!marks})}/>
    <Flip name={tr('Load pictures from outside')} say={tr('When it is off, senders can’t tell whether you read their mail')} on={autoMailImages===true} flip={()=>pref({autoMailImages:autoMailImages!==true})}/>
    <Flip name={tr('Look up company logos')} say={tr('Only the domain of the company is sent')} on={onlineLogos} flip={()=>pref({onlineLogos:!onlineLogos})}/></>
}
function OldMail({target}:{target:string}){
  const {status,total,completed}=useTranslationHistory(),letters=useData(s=>s.local.letters),demo=useDemo(),left=demo?0:countHistory(letters,target)
  const going=status==='running',stopped=status==='paused'
  const say=going?tr('At email {0} of {1}',completed,total):stopped?tr('Stopped at email {0} of {1}',completed,total):status==='done'?total===1?tr('1 email translated'):tr('{0} emails translated',total):left?left===1?tr('1 email is not translated yet'):tr('{0} emails are not translated yet',figure(left)):tr('Everything is translated')
  const go=()=>{if(going)pauseHistoryTranslation();else if(translationConnected())void startHistoryTranslation();else view({ai:true})}
  return <Option className="is-old" name={tr('Translate older mail too')} say={say}>{(going||stopped||left>0)&&<Btn onClick={go}>{going?tr('Stop'):stopped?tr('Go on translating'):tr('Translate')}</Btn>}{(going||stopped)&&<div className="tk-prog"><i style={{width:Math.round(completed/Math.max(1,total)*100)+'%'}}/></div>}</Option>
}

// ---- answering ----
const toneName=(t:Tone)=>t==='casual'?tr('Casual'):t==='plain'?tr('Plain'):tr('Formal')
function Answering(){
  const {hold,tone,signature,translation}=useData(),name=useProfileName()
  return <><Option name={tr('Wait before sending')} say={tr('During this time you can take it back')}><Seg label={tr('Wait before sending')} value={hold} onPick={value=>pref({hold:value})} options={holdTimes.map((ms,i)=>({key:i as 0|1|2,label:tr('{0} s',ms/1000)}))}/></Option>
    <Option name={tr('Tone of AI drafts')}><Seg label={tr('Tone of AI drafts')} value={tone} onPick={value=>pref({tone:value})} options={tones.map(key=>({key,label:toneName(key)}))}/></Option>
    <Flip name={tr('Translate into their language')} say={tr('You see what they will get before it goes')} on={translation.reply!=='raw'} flip={()=>pref({translation:{...translation,reply:translation.reply==='raw'?'auto':'raw'}})}/>
    <Option name={tr('Name')} say={tr('What the other side sees as the sender')}><label className="tk-field" style={{width:200}}><input type="text" value={name} maxLength={80} placeholder={tr('Only the address')} onChange={e=>pref({name:e.target.value,named:true})} aria-label={tr('Name')}/></label></Option>
    <Option name={tr('Your signature')}><label className="tk-field" style={{width:200}}><input type="text" value={signature} maxLength={200} onChange={e=>pref({signature:e.target.value})} aria-label={tr('Signature')}/></label></Option></>
}

// ---- assistant ----
export const AiWays=({pick}:{pick:(way:'plan'|'key')=>void})=><div className="tk-ways"><button type="button" onClick={()=>pick('plan')}><span className="tk-doc"><Icon name="ChatBubbleLeftRight"/></span><span><b>{tr('ChatGPT account')}</b><small>{tr('Uses your plan and stops when it is used up')}</small></span><Icon name="ChevronRight" size={14}/></button>
  <button type="button" onClick={()=>pick('key')}><span className="tk-doc"><Icon name="Key"/></span><span><b>OpenAI API key</b><small>{tr('Paid by use, the bill is with OpenAI')}</small></span><Icon name="ChevronRight" size={14}/></button></div>
function Assistant(){
  const {account,busy}=useAI(),{autoRead,readToday}=useData(),[trial,setTrial]=useState<Trial|'busy'>(),wrong=aiTrouble(account),plan=account.provider==='chatgpt',today=new Date().toDateString(),n=readToday.day===today?readToday.n:0
  if(!account.provider)return <><p className="tk-dim" style={{padding:'2px 0 14px'}}>{tr('Once connected, it reads new mail for you and turns what needs doing into cards. Codes and pickups are recognised without it.')}</p><AiWays pick={way=>view({ai:true,aiStep:way})}/>
    <p className="tk-sub" style={{marginTop:12}}>{tr('Only the subject and the first 6,000 characters are sent, and mail in another language in full to translate it. Attachments, codes and pickup numbers never are.')}</p></>
  const mend=()=>{if(wrong?.way==='retry')void resumeAI();else view({ai:true,aiStep:plan?'plan':'key'})}
  const unplug=()=>view({ask:{title:tr('Disconnect AI?'),text:tr('New mail no longer turns into cards. The cards and drafts you have stay.'),yes:tr('Disconnect'),go:()=>void disconnectAI().then(()=>toast(tr('Disconnected'),{icon:'Sparkles'}))}})
  const used=n===1?tr('1 email'):tr('{0} emails',n)
  return <>{wrong&&<div className={clsx('tk-note',wrong.tone)} style={{marginBottom:6}}><Icon name="ExclamationTriangle"/><span>{wrong.text}</span><Btn size="s" onClick={mend}>{wrong.act}</Btn></div>}
    <Option name={plan?tr('ChatGPT account'):account.provider==='openai'?'OpenAI API key':account.base||tr('the AI service')} say={plan?account.account||tr('your plan'):tr('paid by use')}><span className={clsx('tk-tag',wrong?'is-warn':'is-ok')}>{wrong?tr('Paused'):tr('Connected')}</span><Btn size="s" disabled={!!busy} onClick={unplug}>{busy==='disconnecting'?tr('Disconnecting'):tr('Disconnect')}</Btn></Option>
    <div className="tk-opt is-tall" style={{gap:8}}><p className="tk-line" style={{width:'100%'}}><b style={{flex:1}}>{tr('Used today')}</b><span className="tk-sub">{account.error==='limit'?tr('{0}, used up',used):plan?used:tr('{0}, the cost is on your OpenAI bill',used)}</span></p>{account.error==='limit'&&<div className="tk-prog" style={{width:'100%'}}><i style={{width:'100%'}}/></div>}
      <button className="tk-link" type="button" style={{alignSelf:'flex-start'}} onClick={()=>void visit(plan?'https://chatgpt.com/settings/usage':'https://platform.openai.com/usage')}>{tr('See all usage at OpenAI')}</button></div>
    <Flip name={tr('Read new mail by itself')} say={tr('Picks out what needs doing and puts it on Today')} on={autoRead} flip={()=>pref({autoRead:!autoRead})}/>
    <Option name={tr('Model')} say={tr('GPT-6.3 Astra, only this one. It never switches by itself')}>{trial==='busy'?<span className="tk-state"><Spin/>{tr('Reading a sample email')}</span>:trial?<span className={clsx('tk-tag',trial==='card'?'is-ok':'is-warn')}>{trial==='card'?tr('It made a card'):trial==='none'?tr('It answered, but made no card'):tr('No answer')}</span>:<Btn disabled={!!wrong} onClick={()=>{setTrial('busy');void tryAI().then(setTrial)}}>{tr('Try one')}</Btn>}</Option>
    <Option name={tr('Codes and pickup numbers')} say={tr('Recognised on this computer, never sent to AI')}><span className="tk-tag">{tr('on this computer')}</span></Option></>
}

// ---- reminders ----
const aheadName=(a:Ahead)=>a==='hour'?tr('1 hour before'):a==='three'?tr('3 hours before'):a==='day'?tr('1 day before'):tr('No reminder')
function Bells(){
  const {ahead,notifyCodes,notifyFollowUps,digest}=useData(),[muted,mute]=useState(false)
  useEffect(()=>{
    const look=()=>void window.breeze?.notices?.muted?.().then(mute).catch(()=>{})
    look()
    addEventListener('focus',look)
    return ()=>removeEventListener('focus',look)
  },[])
  const dim=muted?'is-mute':undefined
  return <>{muted&&<div className="tk-note"><Icon name="BellSlash"/><span>{tr('The system has notifications from Tako Mail turned off, so nothing can pop up')}</span><Btn size="s" onClick={()=>window.breeze?.notices?.settings?.()}>{tr('Turn them on')}</Btn></div>}
    <Option name={tr('Due today')} say={tr('A reminder while it is not done yet')} className={dim}><Pick width={148} onClick={e=>choiceMenu(e.currentTarget,aheads.map(value=>({value,label:aheadName(value)})),ahead,value=>pref({ahead:value}),148,tr('Due today'))}>{aheadName(ahead)}</Pick></Option>
    <Flip className={dim} name={tr('A code arrives')} say={tr('One click on the notification copies it. The digits are not shown there')} on={notifyCodes} flip={()=>pref({notifyCodes:!notifyCodes})}/>
    <Flip className={dim} name={tr('Put off, or without an answer')} say={tr('A notification when the time comes. Without it, they still show up on Today')} on={notifyFollowUps} flip={()=>pref({notifyFollowUps:!notifyFollowUps})}/>
    <Flip className={dim} name={tr('A summary every morning')} say={tr('At 8:30, what is due today in one notification')} on={digest} flip={()=>pref({digest:!digest})}/></>
}

// ---- keys ----
const keyRows:[Message,string][]=[['Write','C'],['Search','/'],['Next email','J'],['Previous email','K'],['Open','Enter'],['Back or close','Esc'],['Finished','E'],['Later','H'],['Star','S'],['Pin','P'],['Reply','R'],['Mark as unread','U'],['Delete','#'],['Select this one','X'],['Select all','Ctrl A'],['Send','Ctrl Enter'],['First thing to do','F'],['Today, inbox, subscriptions','1 2 3'],['Settings','Ctrl ,'],['This table','?']]
const Keys=()=><ul className="tk-keys">{keyRows.map(([say,keys])=><li key={say}><span>{tr(say)}</span><span><Kbd keys={keys.replace('Ctrl',modifier)}/></span></li>)}</ul>

// ---- about ----
function About(){
  return <><Option name="Tako Mail" say={tr('Version {0}',__VERSION__)}/>
    <Option name={tr('Source code')} say="github.com/bycht/tako-mail"><Btn icon="ArrowTopRightOnSquare" onClick={()=>void visit('https://github.com/bycht/tako-mail')}>{tr('Open')}</Btn></Option>
    <Option name={tr('Fonts and icons')} say={tr('HarmonyOS Sans by Huawei, Heroicons by Tailwind Labs, animated after heroicons-animated. Used under their licences')}/></>
}

