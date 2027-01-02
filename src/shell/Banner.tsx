import {tr} from '../i18n.ts'
import {Icon,type IconName} from '../design/icons.tsx'
import {Btn} from '../ui/parts.tsx'
import {useBanner} from '../banner.ts'

// The one line above everything that says what does not work right now.
export type Notice={tone?:'is-plain'|'is-bad',icon:IconName,text:string,acts:{label:string,go:(e:React.MouseEvent<HTMLElement>)=>void}[]}
export function Banner(){
  const notice=useBanner()
  return notice?<div className="tk-note-row"><div className={'tk-note '+(notice.tone||'')} role="status" aria-label={tr('Notice')}><Icon name={notice.icon}/><span>{notice.text}</span>
    {notice.acts.map(a=><Btn key={a.label} size="s" onClick={a.go}>{a.label}</Btn>)}</div></div>:null
}
