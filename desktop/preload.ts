import {contextBridge, ipcRenderer} from 'electron'
import type {MailEvent} from '../src/mailAccounts.ts'
import type {DesktopBridge} from './bridge.ts'

const api: DesktopBridge = {
  mail:{
    onChange:callback=>{
      const handler=(_:Electron.IpcRendererEvent,event:MailEvent)=>callback(event)
      ipcRenderer.on('breeze:mail:changed',handler)
      return ()=>{ipcRenderer.removeListener('breeze:mail:changed',handler)}
    },
    discover:domain=>ipcRenderer.invoke('breeze:mail:discover',domain),
    list:()=>ipcRenderer.invoke('breeze:mail:list'),
    save:input=>ipcRenderer.invoke('breeze:mail:save',input),
    saveAlias:input=>ipcRenderer.invoke('breeze:mail:saveAlias',input),
    change:(id,action)=>ipcRenderer.invoke('breeze:mail:change',id,action),
    cancel:()=>ipcRenderer.send('breeze:mail:cancel'),
    sync:(id,cursor,older)=>ipcRenderer.invoke('breeze:mail:sync',id,cursor,older),
    send:input=>ipcRenderer.invoke('breeze:mail:send',input),
    download:input=>ipcRenderer.invoke('breeze:mail:download',input),
  },
  ai: {
    status: () => ipcRenderer.invoke('breeze:ai:status'),
    checkKey: input => ipcRenderer.invoke('breeze:ai:key',input),
    clearKey: () => ipcRenderer.send('breeze:ai:clear'),
    resume: () => ipcRenderer.invoke('breeze:ai:resume'),
    connect: input => ipcRenderer.invoke('breeze:ai:connect',input),
    disconnect: () => ipcRenderer.invoke('breeze:ai:disconnect'),
    cancel: () => ipcRenderer.send('breeze:ai:cancel'),
    prepare: input => ipcRenderer.invoke('breeze:ai:prepare',input),
  },
  theme: (value,lang) => ipcRenderer.send('breeze:theme',value,lang),
  preview: (email,code) => ipcRenderer.invoke('breeze:preview',{email,code}),
  cancelPreview: () => ipcRenderer.send('breeze:cancel'),
  visit: url => ipcRenderer.invoke('breeze:visit',url),
  compose: draft => ipcRenderer.invoke('breeze:compose',draft),
}
contextBridge.exposeInMainWorld('breeze',api)
