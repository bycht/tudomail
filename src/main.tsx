import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { startAssistant } from './assistant.ts'
import { startTranslation } from './translation.ts'
import { startMail } from './sync.ts'
import { startNotices } from './desktopNotices.ts'
import { hydrate } from './store.ts'
import { sampleInbox } from './live/examples.ts'
import {nativeInbox} from './nativeExamples.ts'

if(window.breeze)document.documentElement.dataset.desktop='windows'

hydrate(document.documentElement.dataset.preview==='native'?nativeInbox:sampleInbox).then(()=>{
  if(window.breeze?.notices)startNotices(window.breeze.notices)
  return Promise.all([startAssistant(),startMail()])
}).then(()=>{
  startTranslation()
  createRoot(document.getElementById('root')!).render(<App/>)
})

if (import.meta.env.PROD && document.querySelector('link[rel="manifest"]') && ['http:','https:'].includes(location.protocol) && 'serviceWorker' in navigator) {
  window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{})},{once:true})
}
