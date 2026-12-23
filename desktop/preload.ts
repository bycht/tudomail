import {contextBridge, ipcRenderer} from 'electron'
import type {DesktopBridge} from './bridge.ts'

const api: DesktopBridge = {
  theme: value => ipcRenderer.send('breeze:theme',value),
  preview: (email,code) => ipcRenderer.invoke('breeze:preview',{email,code}),
  cancelPreview: () => ipcRenderer.send('breeze:cancel'),
  visit: url => ipcRenderer.invoke('breeze:visit',url),
  compose: draft => ipcRenderer.invoke('breeze:compose',draft),
}
contextBridge.exposeInMainWorld('breeze',api)
