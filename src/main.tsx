import {createRoot} from 'react-dom/client'
import {App} from './App.tsx'
import {startAssistant} from './assistant.ts'
import {startTranslation} from './translation.ts'
import {receiveAll,startMail} from './sync.ts'
import {startNotices} from './desktopNotices.ts'
import {hydrate,useData,useStorage} from './store.ts'
import {start,view} from './view.ts'
import {now} from './clock.ts'
import {purgeTrash} from './trash.ts'
import {nothingYet,wakeUp} from './wakeUp.ts'
import {completeMail} from './reread.ts'
import {watchSent} from './sentMail.ts'

if(window.breeze)document.documentElement.dataset.desktop='windows'

async function begin(){
  if(window.breeze?.notices)startNotices(window.breeze.notices)
  await Promise.all([startAssistant(),startMail()])
  startTranslation()
  const {box,welcomed}=useData.getState(),{again}=useStorage.getState()
  purgeTrash()
  start(again===undefined&&nothingYet()&&(box==='local'||!!window.breeze&&!welcomed))
  view({now:now()})
  wakeUp()
  if(window.breeze?.mail){completeMail();watchSent()}
  if(again!==undefined)void receiveAll(again)
}
hydrate().then(async()=>{
  const broken=!!useStorage.getState().broken
  if(!broken)await begin()
  createRoot(document.getElementById('root')!).render(<App/>)
  // Nothing starts before the reader has decided what to do about a damaged file.
  if(broken){
    const stop=useStorage.subscribe(s=>{if(!s.broken){stop();void begin()}})
  }
})

if(import.meta.env.PROD&&document.querySelector('link[rel="manifest"]')&&['http:','https:'].includes(location.protocol)&&'serviceWorker' in navigator){
  addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{})},{once:true})
}
