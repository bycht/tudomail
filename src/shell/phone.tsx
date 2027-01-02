import {tr} from '../i18n.ts'
import {Octopus} from '../brand/Octopus.tsx'
import {useStage} from '../stage.ts'
import {look,view} from '../view.ts'

/** On a narrow screen the octopus opens the sidebar. */
export function SideButton(){
  return useStage(s=>s.width==='phone')?<button className="tk-octo-btn" type="button" aria-label={tr('Open the sidebar')} onClick={()=>view({side:!look().side})}><Octopus/></button>:null
}
