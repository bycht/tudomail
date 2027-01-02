import {tr} from '../i18n.ts'
import {Btn} from '../ui/parts.tsx'
import {useView,view} from '../view.ts'
import {closeOver} from '../stage.ts'
import {Over} from './Over.tsx'
import {shutAsk} from './shut.ts'

/** The only question the app asks: before something that cannot be undone. */
export function AskBox(){
  const ask=useView(s=>s.ask)
  if(!ask)return null
  const yes=()=>void closeOver('ask',()=>view({ask:undefined})).then(()=>ask.go())
  return <Over name="ask" shut={tr('Leave it as it is')} onShut={()=>void shutAsk()} z={54}><section className="tk-dialog" role="alertdialog" aria-label={ask.title} data-box=""><h2>{ask.title}</h2><p>{ask.text}</p>
    <footer><Btn data-first="" onClick={()=>void shutAsk()}>{ask.no||tr('Keep')}</Btn><Btn tone="bad" onClick={yes}>{ask.yes}</Btn></footer></section></Over>
}
