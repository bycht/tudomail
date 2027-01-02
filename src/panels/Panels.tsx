import {Popups} from './Popups.tsx'
import {AskBox} from './Ask.tsx'
import {SettingsBox} from './Settings.tsx'
import {AliasBox,JoinBox} from './Join.tsx'
import {ConnectBox} from './Connect.tsx'
import {DropHint,ImportBox} from './Import.tsx'
import {FolkBoxes} from './Folk.tsx'
import {HaltBox} from './Halt.tsx'
import {PenPanel} from './Pen.tsx'
import {FindBox} from './Find.tsx'

/** Everything that lies over the page. */
export function Panels(){
  return <><PenPanel/><FindBox/><SettingsBox/><JoinBox/><AliasBox/><ConnectBox/><ImportBox/><FolkBoxes/><Popups/><AskBox/><HaltBox/><DropHint/></>
}
