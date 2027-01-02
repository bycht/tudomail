import {tr} from '../i18n.ts'
import {Btn} from '../ui/parts.tsx'
import {IdleOctopus} from '../brand/Octopus.tsx'
import {showSample} from '../nav.ts'
import {view} from '../view.ts'

/** The first launch: add a mailbox, or look at the sample. */
export function Hello(){
  return <main className="tk-view"><div className="tk-hello"><IdleOctopus size={200}/><h1>{tr('First things first')}</h1><p>{tr('What your mail asks of you becomes a card, and is done right there.')}</p>
    <div className="tk-line" style={{gap:10}}><Btn tone="pri" size="l" icon="Plus" onClick={()=>view({join:{}})}>{tr('Add a mailbox')}</Btn><Btn size="l" onClick={()=>showSample(true)}>{tr('See the sample first')}</Btn></div>
    <p className="tk-sub">{tr('Passwords stay on this computer, encrypted by the system.')}</p></div></main>
}
