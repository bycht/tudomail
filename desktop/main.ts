import {app,BrowserWindow,dialog,ipcMain,Menu,net,protocol,screen,session,shell} from 'electron'
import type {IpcMainEvent,IpcMainInvokeEvent,MenuItemConstructorOptions} from 'electron'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import { createAssistant } from './ai/service.ts'
import { writeFile } from 'node:fs/promises'
import { protectedStore } from './protected.ts'
import { createMailbox } from './mail/service.ts'
import { discover } from './mail/discover.ts'
import { readAccounts } from './mail/settings.ts'
import { mailTransport } from './mail/transport.ts'
import { vault } from './ai/vault.ts'
import {MailError,requestPreview} from '../server/imap.ts'
import {origin,assetPath,policy,externalUrl,mailto,restoreWindow} from './policy.ts'
import {language, setLanguage, tr, validLanguage} from '../src/i18n.ts'
import type {PreviewResult} from './bridge.ts'

app.setName('Breeze Mail')
// Use the last selected language for native Chromium controls on startup.
const windowState=join(app.getPath('userData'),'window.json')
try {setLanguage(validLanguage(JSON.parse(readFileSync(windowState,'utf8')).lang))} catch { /* first launch */ }
app.commandLine.appendSwitch('lang',language()==='en'?'en-US':language())
app.setAppUserModelId('app.breezemail.desktop')
app.enableSandbox()
protocol.registerSchemesAsPrivileged([{scheme:'breeze',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,
}}])

let main:BrowserWindow|undefined
let reading:AbortController|undefined
let mail:Awaited<ReturnType<typeof createMailbox>>
let ai:Awaited<ReturnType<typeof createAssistant>>
function foreground(){
  if(!main || main.isDestroyed())return
  if(main.isMinimized())main.restore()
  main.show()
  main.focus()
}

function trusted(e:IpcMainEvent|IpcMainInvokeEvent) {
  return !!main && !main.isDestroyed() && e.sender===main.webContents &&
    e.senderFrame===main.webContents.mainFrame && e.senderFrame?.url===origin
}
function controls(dark:boolean){
  return {height:34,color:'#00000000',symbolColor:dark?'#EBF2FF':'#19334E'}
}

async function handoff(e:IpcMainInvokeEvent,uri?:string){
  if(!trusted(e) || !uri || !main?.isFocused())return false
  try {await shell.openExternal(uri);return true} catch {return false}
}
function rememberWindow(win:BrowserWindow){
  if(win.isDestroyed()||win.isMinimized())return
  try{
    writeFileSync(windowState,JSON.stringify({...win.getNormalBounds(),maximized:win.isMaximized(),lang:language()}))
  }catch{ /* Window preferences are optional. */ }
}

async function setupBridge(){
  ai=await createAssistant(vault(),url=>shell.openExternal(url))
  const focused=(e:IpcMainInvokeEvent)=>trusted(e)&&main?.isFocused()
  mail=await createMailbox(protectedStore('mailboxes.bin',readAccounts),mailTransport(async(name,bytes)=>{
    if(!main||main.isDestroyed())return false
    const saved=await dialog.showSaveDialog(main,{defaultPath:join(app.getPath('downloads'),name)})
    if(saved.canceled||!saved.filePath)return false
    await writeFile(saved.filePath,bytes)
    return true
  },undefined,event=>{
    if(main&&!main.isDestroyed()&&main.webContents.getURL()===origin)main.webContents.send('breeze:mail:changed',event)
  }))
  const denied={error:'unavailable'}
  ipcMain.handle('breeze:mail:discover',(e,domain)=>focused(e)?discover(domain):undefined)
  ipcMain.handle('breeze:mail:list',e=>trusted(e)?mail.api.list():denied)
  ipcMain.handle('breeze:mail:saveAlias',(e,input)=>focused(e)?mail.api.saveAlias(input):denied)
  ipcMain.handle('breeze:mail:save',(e,input)=>focused(e)?mail.api.save(input):denied)
  ipcMain.handle('breeze:mail:change',(e,id,action)=>focused(e)?mail.api.change(id,action):denied)
  ipcMain.on('breeze:mail:cancel',e=>{if(trusted(e))mail.api.cancel()})
  ipcMain.handle('breeze:mail:sync',(e,id,cursor,older)=>trusted(e)?mail.api.sync(id,cursor,older):denied)
  ipcMain.handle('breeze:mail:send',(e,input)=>focused(e)?mail.api.send(input):denied)
  ipcMain.handle('breeze:mail:download',(e,input)=>focused(e)?mail.api.download(input):denied)
  ipcMain.handle('breeze:ai:status',e=>trusted(e)?ai.status():{})
  ipcMain.handle('breeze:ai:key',(e,input)=>focused(e)?ai.checkKey(input):{error:'focus'})
  ipcMain.on('breeze:ai:clear',e=>{if(trusted(e))ai.clearKey()})
  ipcMain.handle('breeze:ai:connect',async(e,input)=>{
    if(!focused(e))return {error:'connection'}
    const result=await ai.connect(input)
    if(input?.provider==='chatgpt'&&result.provider&&!result.error)foreground()
    return result
  })
  ipcMain.handle('breeze:ai:disconnect',e=>focused(e)?ai.disconnect():trusted(e)?{...ai.status(),error:'connection'}:{})
  ipcMain.handle('breeze:ai:resume',e=>focused(e)?ai.resume():trusted(e)?{...ai.status(),error:'connection'}:{})
  ipcMain.on('breeze:ai:cancel',e=>{if(trusted(e))ai.cancel()})
  ipcMain.handle('breeze:ai:prepare',(e,input)=>trusted(e)?ai.prepare(input):{error:'disabled'})
  ipcMain.on('breeze:theme',(e,theme,locale)=>{
    if(trusted(e) && (theme==='light'||theme==='dark')){
      const next=validLanguage(locale)
      if(next!==language()){
        setLanguage(next)
        rememberWindow(main!)
      }
      main!.setTitleBarOverlay(controls(theme==='dark'))
      main!.setBackgroundColor(theme==='dark'?'#141C26':'#FFFFFF')
    }
  })
  ipcMain.handle('breeze:visit',(e,url:unknown)=>handoff(e,externalUrl(url)))
  ipcMain.handle('breeze:compose',(e,data:unknown)=>handoff(e,mailto(data)))
  ipcMain.on('breeze:cancel',e=>{if(trusted(e))reading?.abort()})
  ipcMain.handle('breeze:preview',async(e,input:unknown):Promise<PreviewResult>=>{
    if(!trusted(e))return {error:'Mail preview unavailable.'}
    if(reading && !reading.signal.aborted)return {error:'A fetch is already in progress.'}
    const controller=new AbortController()
    reading=controller
    try {return await requestPreview(input,controller.signal)}
    catch(error){return {error:error instanceof MailError?error.message:'Could not preview mail. Please try again.'}}
    finally {if(controller===reading)reading=undefined}
  })
}

function setupProtocol(){
  const ui=join(__dirname,'ui')
  protocol.handle('breeze', async request=>{
    const path=assetPath(request.url)
    if(!path || request.method!=='GET')return new Response('Not found',{status:404})
    try {
      const file=await net.fetch(pathToFileURL(join(ui,path)).href)
      if(!file.ok)return new Response('Not found',{status:404})
      const headers=new Headers(file.headers)
      headers.set('Content-Security-Policy',policy)
      headers.set('X-Content-Type-Options','nosniff')
      headers.set('Referrer-Policy','no-referrer')
      headers.set('Cache-Control','no-store')
      return new Response(file.body,{headers})
    } catch {return new Response('Not found',{status:404})}
  })
  session.defaultSession.setPermissionRequestHandler((_contents,_permission,reply)=>reply(false))
  session.defaultSession.setPermissionCheckHandler(()=>false)
  session.defaultSession.on('will-download',e=>e.preventDefault())
}

function createWindow(){
  const area=screen.getPrimaryDisplay().workArea
  let state:ReturnType<typeof restoreWindow>
  try {state=restoreWindow(JSON.parse(readFileSync(windowState,'utf8')),screen.getAllDisplays().map(d=>d.workArea))} catch {}
  const win=main=new BrowserWindow({
    title:'Breeze Mail',show:false,backgroundColor:'#F7F9FC',
    x:state?.x,y:state?.y,width:state?.width??Math.min(1340,Math.max(960,area.width-92)),
    height:state?.height??Math.min(960,Math.max(652,area.height-64)),
    minWidth:Math.min(860,area.width),minHeight:Math.min(600,area.height),
    autoHideMenuBar:true,titleBarStyle:'hidden',titleBarOverlay:controls(false),
    icon:join(__dirname,'ui','mark.png'),
    webPreferences:{
      preload:join(__dirname,'preload.cjs'),nodeIntegration:false,sandbox:true,contextIsolation:true,
      webSecurity:true,allowRunningInsecureContent:false,webviewTag:false,spellcheck:false,
    },
  })
  const contents=win.webContents
  contents.setWindowOpenHandler(()=>({action:'deny'}))
  contents.on('will-navigate',event=>event.preventDefault())
  contents.on('will-attach-webview',event=>event.preventDefault())
  contents.on('context-menu',(_event,params)=>{
    const items: MenuItemConstructorOptions[] = []
    const flags=params.editFlags
    if(params.isEditable){
      items.push({role:'undo',label:tr('Undo'),enabled:flags.canUndo},{role:'redo',label:tr('Redo'),enabled:flags.canRedo},{type:'separator'},
        {role:'cut',label:tr('Cut'),enabled:flags.canCut},{role:'copy',label:tr('Copy'),enabled:flags.canCopy},{role:'paste',label:tr('Paste'),enabled:flags.canPaste},
        {type:'separator'},{role:'selectAll',label:tr('Select all'),enabled:flags.canSelectAll})
    }else if(params.selectionText)items.push({role:'copy',label:tr('Copy')})
    if(items.length)Menu.buildFromTemplate(items).popup({window:win})
  })
  win.once('ready-to-show',()=>{if(state?.maximized)win.maximize();win.show()})
  const rememberBounds=()=>rememberWindow(win)
  win.once('show',rememberBounds)
  win.on('resized',rememberBounds)
  win.on('moved',rememberBounds)
  win.on('maximize',rememberBounds)
  win.on('unmaximize',rememberBounds)
  win.on('close',event=>{
    if(mail.isSending()){
      event.preventDefault()
      void dialog.showMessageBox(win,{message:tr('Sending mail. Try closing again in a moment.')})
      return
    }
    reading?.abort();mail.close();ai.cancel();rememberBounds()
  })
  win.on('closed',()=>{main=undefined})
  return win.loadURL(origin)
}

if (!app.requestSingleInstanceLock())app.quit()
else {
  app.on('second-instance',foreground)
  app.on('window-all-closed',()=>app.quit())
  app.whenReady().then(async()=>{
    Menu.setApplicationMenu(null)
    setupProtocol()
    await setupBridge()
    return createWindow()
  }).catch(()=>{
    dialog.showErrorBox('Breeze Mail',tr('Unable to open the app. Please reinstall Breeze Mail and try again.'))
    app.quit()
  })
}
