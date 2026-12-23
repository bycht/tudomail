import { createRoot } from 'react-dom/client'
import { App } from './App.tsx'
import { hydrate } from './store.ts'

if(window.breeze)document.documentElement.dataset.desktop='windows'

hydrate().then(()=>createRoot(document.getElementById('root')!).render(<App/>))

if (import.meta.env.PROD && ['http:','https:'].includes(location.protocol) && 'serviceWorker' in navigator) {
  window.addEventListener('load',()=>{navigator.serviceWorker.register('./sw.js').catch(()=>{})},{once:true})
}
