import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { startAssistant } from './assistant.ts'
import { startMail } from './sync.ts'
import { hydrate } from './store.ts'

if(window.breeze)document.documentElement.dataset.desktop='windows'

hydrate().then(()=>Promise.all([startAssistant(),startMail()])).then(()=>createRoot(document.getElementById('root')!).render(<App/>))

if (import.meta.env.PROD && document.querySelector('link[rel="manifest"]') && ['http:','https:'].includes(location.protocol) && 'serviceWorker' in navigator) {
  window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{})},{once:true})
}
