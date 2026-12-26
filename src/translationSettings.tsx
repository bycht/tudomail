import {Switch} from '@base-ui/react/switch'
import {useMemo} from 'react'
import {qty,tr} from './i18n.ts'
import {useAI,useData,useDemo,useView,pref,show} from './store.ts'
import {languageLabel,translationLanguages,type TranslationPreferences} from './translationCore.ts'
import {countHistory,pauseHistoryTranslation,startHistoryTranslation,useTranslationHistory} from './translationHistory.ts'

function TranslationHistory({target}:{target:string}){
  const {status,total,completed,failed}=useTranslationHistory()
  const running=status==='running'
  const letters=useData(s=>s.local.letters)
  const saved=useView(s=>s.saved)
  const remaining=useMemo(()=>running||target==='raw'?0:countHistory(letters,target),[running,letters,target])
  if(target==='raw')return <p>{tr('Choose a reading language to translate older mail.')}</p>
  if(!running&&!remaining)return <p role="status">{tr(status==='done'&&total?'Finished translating older mail.':'No older messages left to translate.')}</p>
  const paused=status==='paused'
  const retry=status==='done'&&failed>0&&remaining<=failed
  return <div className="setting notify-setting translation-history">
    <span>
      <span role="status">
        {paused&&tr('Paused')+' · '}
        {running?tr('Processed {0} of {1}',completed+failed,total):tr('{0} left to translate',qty(remaining,'message'))}
        {failed>0&&(running||retry)&&' · '+tr('{0} failed',failed)}
      </span>
      <small id="translation-history-info">{running?
        tr('You can close Settings. If you pause this batch, the current message may finish and automatic translation stays on.'):
        tr('Send local mail from all accounts to OpenAI, including archived and sent messages. Skip Trash, detected sensitive mail and existing translations.')}</small>
    </span>
    <button className="btn soft" type="button" aria-describedby="translation-history-info" disabled={!running&&!saved}
      onClick={()=>running?pauseHistoryTranslation():startHistoryTranslation()}>
      {tr(running?'Pause':paused?'Resume translation':retry?'Retry translation':'Translate older mail')}
    </button>
  </div>
}

export function TranslationSettings(){
  const settings=useData(s=>s.translation)
  const lang=useData(s=>s.lang)
  const demo=useDemo()
  const {account,busy}=useAI()
  const desktop=!!window.breeze?.ai?.translate
  const connected=desktop&&!!account.provider&&!busy
  const available=connected&&!account.error
  const update=(patch:Partial<TranslationPreferences>)=>pref({translation:{...settings,reading:settings.reading||lang,...patch}})
  const options=translationLanguages.map(code=><option key={code} value={code}>{languageLabel(code)}</option>)
  return <section className="settings-block translation-settings">
    <div className="setting notify-setting">
      <span>{tr('Two-way translation')}<small id="translation-info">{tr('Read email in your language and reply in the sender’s.')}</small></span>
      <Switch.Root className="toggle" checked={settings.enabled} aria-label={tr('Two-way translation')} aria-describedby="translation-info translation-privacy"
        onCheckedChange={enabled=>update({enabled,cloud:enabled&&available})}><Switch.Thumb className="switch-thumb"/></Switch.Root>
    </div>
    {settings.enabled&&<>
      <label className="setting"><span>{tr('Reading language')}</span><select value={settings.reading||lang} onChange={e=>update({reading:e.target.value})}>
        <option value="raw">{tr('Keep original')}</option>{options}
      </select></label>
      <label className="setting"><span>{tr('Reply language')}</span><select value={settings.reply} onChange={e=>update({reply:e.target.value})}>
        <option value="auto">{tr('Match incoming message')}</option><option value="raw">{tr('Use my exact wording')}</option>{options}
      </select></label>
      {!demo&&available&&settings.cloud&&<TranslationHistory target={settings.reading||lang}/>}
    </>}
    <p id="translation-privacy">
      {available?tr('Astra identifies languages and translates new, recent and viewed mail, including older messages, plus reply drafts when you pause. These go to OpenAI using your {0}. Recognized codes stay on this device.',tr(account.provider==='chatgpt'?'ChatGPT plan or credits':'OpenAI API billing')):
        connected?tr('Translation connection paused. Review AI settings.'):desktop?tr('Connect AI in Settings to translate real mail and replies.'):tr('Translate real mail in the Windows app with your AI connection.')}
      {settings.enabled&&desktop&&!available&&<> <button type="button" onClick={()=>show({type:'ai'})}>{tr('AI actions')}</button></>}
      {settings.enabled&&demo&&<small>{tr('Sample mail uses built-in translations. Try Mia’s suggested replies in English, Chinese or Japanese.')}</small>}
    </p>
    {settings.enabled&&available&&!settings.cloud&&<button className="btn soft" type="button" onClick={()=>update({cloud:true})}>{tr('Use my connected AI for translation')}</button>}
  </section>
}
