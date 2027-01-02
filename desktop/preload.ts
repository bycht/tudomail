import {contextBridge, ipcRenderer} from 'electron'
import type {MailEvent} from '../src/mailAccounts.ts'
import type {DesktopBridge} from './bridge.ts'
import type {NoticeEvent} from '../src/notices.ts'

const api: DesktopBridge = {
  avatars:{
    agents:()=>ipcRenderer.invoke('breeze:avatars:agents'),
    generate:request=>ipcRenderer.invoke('breeze:avatars:generate',request),
    cancel:requestId=>ipcRenderer.invoke('breeze:avatars:cancel',requestId)
  },
  senderLogo:domain=>ipcRenderer.invoke('breeze:sender-logo',domain),
  bodyImages:urls=>ipcRenderer.invoke('breeze:body-images',urls),
  saveText:text=>ipcRenderer.invoke('breeze:saveText',text),
  saveCalendar:item=>ipcRenderer.invoke('breeze:saveCalendar',item),
  openCalendar:items=>ipcRenderer.invoke('breeze:openCalendar',items),
  system:page=>ipcRenderer.send('breeze:system',page),
  notices:{
    muted:()=>ipcRenderer.invoke('breeze:notice:muted'),
    settings:()=>ipcRenderer.send('breeze:notice:settings'),
    show:input=>ipcRenderer.send('breeze:notice:show',input),
    dismiss:id=>ipcRenderer.send('breeze:notice:dismiss',id),
    onEvent:callback=>{
      const handler=(_:Electron.IpcRendererEvent,event:NoticeEvent)=>callback(event)
      ipcRenderer.on('breeze:notice:event',handler)
      return ()=>ipcRenderer.removeListener('breeze:notice:event',handler)
    },
  },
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
    sync:(id,cursor,older,sent)=>ipcRenderer.invoke('breeze:mail:sync',id,cursor,older,sent),
    threadInfo:query=>ipcRenderer.invoke('breeze:mail:threadInfo',query),
    readBody:input=>ipcRenderer.invoke('breeze:mail:readBody',input),
    readAgain:input=>ipcRenderer.invoke('breeze:mail:readAgain',input),
    async send(input,committing){
      const commit=(_:Electron.IpcRendererEvent,id:string)=>{if(id===input.id)committing?.()}
      ipcRenderer.on('breeze:mail:committing',commit)
      try{return await ipcRenderer.invoke('breeze:mail:send',input)}
      finally{ipcRenderer.removeListener('breeze:mail:committing',commit)}
    },
    undoSend:id=>ipcRenderer.invoke('breeze:mail:undo',id),
    unsubscribe:input=>ipcRenderer.invoke('breeze:mail:unsubscribe',input),
    download:input=>ipcRenderer.invoke('breeze:mail:download',input),
    reveal:key=>ipcRenderer.invoke('breeze:mail:reveal',key),
  },
  ai: {
    status: () => ipcRenderer.invoke('breeze:ai:status'),
    checkKey: input => ipcRenderer.invoke('breeze:ai:key',input),
    clearKey: () => ipcRenderer.send('breeze:ai:clear'),
    resume: () => ipcRenderer.invoke('breeze:ai:resume'),
    allowEarlier: () => ipcRenderer.invoke('breeze:ai:earlier'),
    connect: input => ipcRenderer.invoke('breeze:ai:connect',input),
    disconnect: () => ipcRenderer.invoke('breeze:ai:disconnect'),
    cancel: () => ipcRenderer.send('breeze:ai:cancel'),
    prepare: input => ipcRenderer.invoke('breeze:ai:prepare',input),
    translate: input => ipcRenderer.invoke('breeze:ai:translate',input),
    cancelTranslation: () => ipcRenderer.send('breeze:ai:cancel-translation'),
    cancelReplyTranslation: () => ipcRenderer.send('breeze:ai:cancel-reply-translation'),
  },
  leave:later=>ipcRenderer.send('breeze:leave',later===true),
  onClose:callback=>{
    const handler=()=>callback()
    ipcRenderer.on('breeze:close',handler)
    return ()=>{ipcRenderer.removeListener('breeze:close',handler)}
  },
  theme: (value,lang) => ipcRenderer.send('breeze:theme',value,lang),
  preview: (email,code) => ipcRenderer.invoke('breeze:preview',{email,code}),
  cancelPreview: () => ipcRenderer.send('breeze:cancel'),
  visit: url => ipcRenderer.invoke('breeze:visit',url),
  openMailLink: url => ipcRenderer.invoke('breeze:mail-link',url),
  compose: draft => ipcRenderer.invoke('breeze:compose',draft),
}
contextBridge.exposeInMainWorld('breeze',api)
