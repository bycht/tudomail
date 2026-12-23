import {contextBridge, ipcRenderer} from 'electron'
import type {DesktopBridge} from './bridge.ts'

const api: DesktopBridge = {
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
