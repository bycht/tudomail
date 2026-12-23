import {app,BrowserWindow,dialog,ipcMain,Menu,net,protocol,screen,session,shell} from 'electron'
import type {IpcMainEvent,IpcMainInvokeEvent,MenuItemConstructorOptions} from 'electron'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {readFileSync,writeFileSync} from 'node:fs'
import { createAssistant } from './ai/service.ts'
import { vault } from './ai/vault.ts'
import {MailError,requestPreview} from '../server/imap.ts'
import {origin,assetPath,policy,externalUrl,mailto,restoreWindow} from './policy.ts'
import type {PreviewResult} from './bridge.ts'

app.setName('Breeze Mail')
app.commandLine.appendSwitch('lang','en-US')
app.setAppUserModelId('app.breezemail.desktop')
app.enableSandbox()
protocol.registerSchemesAsPrivileged([{scheme:'breeze',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,
}}])

let main:BrowserWindow|undefined
let reading:AbortController|undefined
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
async function setupBridge(){
  ai=await createAssistant(vault(),url=>shell.openExternal(url))
  const focused=(e:IpcMainInvokeEvent)=>trusted(e)&&main?.isFocused()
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
  ipcMain.on('breeze:theme',(e,theme)=>{
    if(trusted(e) && (theme==='light'||theme==='dark')){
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
  const file=join(app.getPath('userData'),'window.json')
  const area=screen.getPrimaryDisplay().workArea
  let state:ReturnType<typeof restoreWindow>
  try {state=restoreWindow(JSON.parse(readFileSync(file,'utf8')),screen.getAllDisplays().map(d=>d.workArea))} catch {}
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
      items.push({role:'undo',enabled:flags.canUndo},{role:'redo',enabled:flags.canRedo},{type:'separator'},
        {role:'cut',enabled:flags.canCut},{role:'copy',enabled:flags.canCopy},{role:'paste',enabled:flags.canPaste},
        {type:'separator'},{role:'selectAll',enabled:flags.canSelectAll})
    }else if(params.selectionText)items.push({role:'copy'})
    if(items.length)Menu.buildFromTemplate(items).popup({window:win})
  })
  win.once('ready-to-show',()=>{if(state?.maximized)win.maximize();win.show()})
  function rememberBounds(){
    if(win.isDestroyed()||win.isMinimized())return
    try{writeFileSync(file,JSON.stringify({...win.getNormalBounds(),maximized:win.isMaximized()}))}catch{}
  }
  win.once('show',rememberBounds)
  win.on('resized',rememberBounds)
  win.on('moved',rememberBounds)
  win.on('maximize',rememberBounds)
  win.on('unmaximize',rememberBounds)
  win.on('close',()=>{reading?.abort();ai.cancel();rememberBounds()})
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
    dialog.showErrorBox('Breeze Mail','Unable to open the app. Please reinstall Breeze Mail and try again.')
    app.quit()
  })
}
