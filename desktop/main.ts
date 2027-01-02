import {app,BrowserWindow,clipboard,dialog,ipcMain,Menu,nativeTheme,net,Notification,powerMonitor,protocol,screen,session,shell} from 'electron'
import type {IpcMainEvent,IpcMainInvokeEvent,MenuItemConstructorOptions} from 'electron'
import {join,parse} from 'node:path'
import {execFile} from 'node:child_process'
import {pathToFileURL} from 'node:url'
import {existsSync,readFileSync,writeFileSync} from 'node:fs'
import {randomUUID} from 'node:crypto'
import { createAssistant } from './ai/service.ts'
import { createAvatarService } from './avatars/service.ts'
import { writeFile } from 'node:fs/promises'
import { protectedStore } from './protected.ts'
import { createMailbox } from './mail/service.ts'
import {createSendWindow} from '../src/sendWindow.ts'
import {createLogoLookup} from './logos.ts'
import {loadBodyImages} from './mail/bodyImages.ts'
import { discover } from './mail/discover.ts'
import { readAccounts } from './mail/settings.ts'
import { mailTransport } from './mail/transport.ts'
import { vault } from './ai/vault.ts'
import {MailError,requestPreview} from '../server/imap.ts'
import {origin,assetPath,assetPolicy,externalUrl,mailto,restoreWindow} from './policy.ts'
import {language, setLanguage, tr, validLanguage} from '../src/i18n.ts'
import type {PreviewResult} from './bridge.ts'
import {createNotices} from './notices.ts'
import {mailWebUrl} from '../src/mailActions.ts'
import {calendarFile} from '../src/calendarFile.ts'

app.setName('Tako Mail')
// The app was renamed twice. Encrypted accounts and mail stay in the folder they were made in.
if(!app.commandLine.hasSwitch('user-data-dir')){
  const folders=['Breeze Mail','Tudo Mail','Tako Mail'].map(name=>join(app.getPath('appData'),name))
  const profile=folders.find(existsSync)??folders[2]
  app.setPath('userData',profile)
  app.setPath('sessionData',profile)
}
// Use the last selected language for native Chromium controls on startup.
const windowState=join(app.getPath('userData'),'window.json')
try {setLanguage(validLanguage(JSON.parse(readFileSync(windowState,'utf8')).lang))} catch { /* first launch */ }
app.commandLine.appendSwitch('lang',language()==='en'?'en-US':language())
app.setAppUserModelId('app.breezemail.desktop')
// A fixed activator keeps Windows toast actions tied to this application
// across launches. Stale notifications cannot restore an expired code.
if(process.platform==='win32')app.setToastActivatorCLSID('{C9E809B1-80AF-4186-8EBE-14663AB899C1}')
app.enableSandbox()
protocol.registerSchemesAsPrivileged([{scheme:'breeze',privileges:{
  standard:true,secure:true,supportFetchAPI:true,corsEnabled:true,
}}])

let main:BrowserWindow|undefined
let leaving=false
const avatars=createAvatarService()
const grace=createSendWindow(id=>{
  if(main&&!main.isDestroyed()&&main.webContents.getURL()===origin)main.webContents.send('breeze:mail:committing',id)
})
let reading:AbortController|undefined
let mail:Awaited<ReturnType<typeof createMailbox>>
let ai:Awaited<ReturnType<typeof createAssistant>>
const notices=createNotices({
  display({title,body,button,more},activate,failed){
    if(!Notification.isSupported())throw new Error('No notifications')
    const notice=new Notification({title,body,silent:true,
      actions:[button,more].filter((text):text is string=>!!text).map(text=>({type:'button',text}))})
    notice.on('click',()=>activate())
    notice.on('action',(event,index)=>activate(event.actionIndex??index))
    notice.on('failed',failed)
    notice.show()
    return ()=>{notice.removeAllListeners();notice.close()}
  },
  copy:digits=>clipboard.writeText(digits),
  unlocked:()=>powerMonitor.getSystemIdleState(1)!=='locked',
  foreground,
  event(event){
    if(main&&!main.isDestroyed()&&main.webContents.getURL()===origin)main.webContents.send('breeze:notice:event',event)
  }
})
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
const paper=(dark:boolean)=>dark?'#03080A':'#F3F4F7'
function controls(dark:boolean){
  return {height:34,color:'#00000000',symbolColor:dark?'#FCFCFE':'#03080A'}
}
// What was saved in this session, by the key its tile has.
const downloads=new Map<string,string>()
/** Into Downloads without asking, never over another file. Windows is told it came from outside. */
async function intoDownloads(name:string,bytes:Uint8Array,key?:string){
  const {name:stem,ext}=parse(name),folder=app.getPath('downloads')
  for(let n=0;n<200;n++){
    const path=join(folder,n?stem+' ('+n+')'+ext:name)
    try{await writeFile(path,bytes,{flag:'wx'})}
    catch(error){
      if((error as NodeJS.ErrnoException).code==='EEXIST')continue
      throw error
    }
    if(process.platform==='win32')await writeFile(path+':Zone.Identifier','[ZoneTransfer]\r\nZoneId=3\r\n').catch(()=>{})
    if(key)downloads.set(key,path)
    return true
  }
  return false
}
// Windows keeps the switch for an app, and one for all of them, in the registry.
const notificationKeys=['HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings\\app.breezemail.desktop','HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\PushNotifications']
function switchedOff(key:string,name:string){
  return new Promise<boolean>(resolve=>execFile('reg',['query',key,'/v',name],{timeout:3000,windowsHide:true},(error,out)=>resolve(!error&&/REG_DWORD\s+0x0\b/.test(out))))
}
async function notificationsMuted(){
  if(!Notification.isSupported())return true
  if(process.platform!=='win32')return false
  const [own,every]=await Promise.all([switchedOff(notificationKeys[0],'Enabled'),switchedOff(notificationKeys[1],'ToastEnabled')])
  return own||every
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

// Opt-in local checks only. Never print request bodies, credentials, accounts or server text.
function planCheck(step:string,outcome:string|number){
  if(process.env.BREEZE_PLAN_CHECK==='1')console.info('[plan-check]',step,outcome)
}

async function setupBridge(){
  const resolveProxy=(url:string)=>session.defaultSession.resolveProxy(url)
  // Use Chromium's system proxy settings for the entire ChatGPT plan session.
  // An in-memory partition keeps this separate from web content and other providers.
  const planSession=session.fromPartition('chatgpt-plan',{cache:false})
  ai=await createAssistant(vault(),url=>shell.openExternal(url),fetch,async(url,init)=>{
    const step=new URL(url).pathname.split('/').at(-1)!
    try{
      const response=await planSession.fetch(url,{...init,bypassCustomProtocolHandlers:true})
      planCheck(step,response.status)
      return response
    }catch(error){planCheck(step,'network');throw error}
  })
  planCheck('ready',ai.status().provider==='chatgpt'?'connected':'idle')
  const focused=(e:IpcMainInvokeEvent)=>trusted(e)&&main?.isFocused()
  ipcMain.handle('breeze:avatars:agents',e=>trusted(e)?avatars.agents():[])
  ipcMain.handle('breeze:avatars:generate',(e,input:unknown)=>focused(e)?avatars.generate(input):{ok:false,error:'unavailable'})
  ipcMain.handle('breeze:avatars:cancel',(e,id:unknown)=>{if(trusted(e)&&typeof id==='string')return avatars.cancel(id)})
  const logos=session.fromPartition('persist:sender-logos')
  const lookup=createLogoLookup((url,init)=>logos.fetch(url,{...init,bypassCustomProtocolHandlers:true}))
  ipcMain.handle('breeze:sender-logo',(e,domain)=>trusted(e)?lookup(domain):undefined)
  ipcMain.handle('breeze:body-images',(e,urls:unknown)=>focused(e)?loadBodyImages(urls):[])
  ipcMain.handle('breeze:saveCalendar',async(e,item:unknown)=>{
    if(!focused(e)||!main)return false
    const file=calendarFile(item)
    if(!file)return false
    try{
      const saved=await dialog.showSaveDialog(main,{defaultPath:'Tako Mail.ics',filters:[{name:'iCalendar',extensions:['ics']}]})
      if(saved.canceled||!saved.filePath?.toLowerCase().endsWith('.ics'))return false
      await writeFile(saved.filePath,file,'utf8')
      return true
    }catch{return false}
  })
  ipcMain.handle('breeze:openCalendar',async(e,items:unknown)=>{
    const file=focused(e)&&calendarFile(items)
    if(!file)return false
    try{
      const path=join(app.getPath('temp'),'tako-'+randomUUID().slice(0,8)+'.ics')
      await writeFile(path,file,{encoding:'utf8',mode:0o600})
      return !await shell.openPath(path)
    }catch{return false}
  })
  ipcMain.on('breeze:system',(e,page:unknown)=>{
    if(!trusted(e)||page!=='clock')return
    const url=process.platform==='win32'?'ms-settings:dateandtime':process.platform==='darwin'?'x-apple.systempreferences:com.apple.preference.datetime':''
    if(url)void shell.openExternal(url).catch(()=>{})
  })
  ipcMain.handle('breeze:saveText',async(e,text:unknown)=>{
    if(!focused(e)||!main||typeof text!=='string'||!text.trim()||text.length>6000)return false
    try{
      const saved=await dialog.showSaveDialog(main,{defaultPath:'Tako Mail.txt',filters:[{name:'Text',extensions:['txt']}]})
      if(saved.canceled||!saved.filePath||!saved.filePath.toLowerCase().endsWith('.txt'))return false
      await writeFile(saved.filePath,text,'utf8')
      return true
    }catch{return false}
  })
  mail=await createMailbox(protectedStore('mailboxes.bin',readAccounts),mailTransport(intoDownloads,undefined,event=>{
    if(main&&!main.isDestroyed()&&main.webContents.getURL()===origin)main.webContents.send('breeze:mail:changed',event)
  },resolveProxy),grace)
  const denied={error:'unavailable'}
  ipcMain.handle('breeze:mail:discover',(e,domain)=>focused(e)?discover(domain):undefined)
  ipcMain.handle('breeze:mail:list',e=>trusted(e)?mail.api.list():denied)
  ipcMain.handle('breeze:mail:saveAlias',(e,input)=>focused(e)?mail.api.saveAlias(input):denied)
  ipcMain.handle('breeze:mail:save',(e,input)=>focused(e)?mail.api.save(input):denied)
  ipcMain.handle('breeze:mail:change',(e,id,action)=>focused(e)?mail.api.change(id,action):denied)
  ipcMain.on('breeze:mail:cancel',e=>{if(trusted(e))mail.api.cancel()})
  ipcMain.handle('breeze:mail:threadInfo',(e,query)=>trusted(e)?mail.api.threadInfo!(query):denied)
  ipcMain.handle('breeze:mail:readBody',(e,input)=>trusted(e)?mail.api.readBody!(input):denied)
  ipcMain.handle('breeze:mail:readAgain',(e,input)=>trusted(e)?mail.api.readAgain!(input):denied)
  ipcMain.handle('breeze:mail:sync',async(e,id,cursor,older,sent)=>{
    if(!trusted(e))return denied
    const result=await mail.api.sync(id,cursor,older,sent===true)
    if(sent!==true&&result.data&&trusted(e))notices.capture(result.data,cursor,older)
    return result
  })
  ipcMain.on('breeze:notice:show',(e,input)=>{if(trusted(e))notices.show(input)})
  ipcMain.on('breeze:notice:dismiss',(e,id)=>{if(trusted(e)&&typeof id==='string')notices.dismiss(id)})
  powerMonitor.on('lock-screen',notices.clear)
  // Mail with a time, or from a window that is behind others, leaves as well. Every send was confirmed in the app.
  ipcMain.handle('breeze:mail:send',(e,input)=>trusted(e)?mail.api.send(input):denied)
  ipcMain.handle('breeze:mail:undo',(e,id)=>trusted(e)&&typeof id==='string'&&grace.cancel(id))
  ipcMain.handle('breeze:mail:unsubscribe',(e,input)=>focused(e)?mail.api.unsubscribe(input):denied)
  ipcMain.handle('breeze:mail:download',(e,input)=>focused(e)?mail.api.download(input):denied)
  ipcMain.handle('breeze:mail:reveal',(e,key:unknown)=>{
    const path=focused(e)&&typeof key==='string'?downloads.get(key):undefined
    if(!path||!existsSync(path))return false
    shell.showItemInFolder(path)
    return true
  })
  ipcMain.handle('breeze:notice:muted',e=>trusted(e)?notificationsMuted():false)
  ipcMain.on('breeze:notice:settings',e=>{if(trusted(e)&&process.platform==='win32')void shell.openExternal('ms-settings:notifications').catch(()=>{})})
  ipcMain.on('breeze:leave',(e,later:unknown)=>{
    if(!trusted(e)||!main)return
    if(later===true){main.hide();return}
    leaving=true
    main.close()
  })
  ipcMain.handle('breeze:ai:status',e=>trusted(e)?ai.status():{})
  ipcMain.handle('breeze:ai:key',(e,input)=>focused(e)?ai.checkKey(input):{error:'focus'})
  ipcMain.on('breeze:ai:clear',e=>{if(trusted(e))ai.clearKey()})
  ipcMain.handle('breeze:ai:connect',async(e,input)=>{
    if(!focused(e))return {error:'connection'}
    const result=await ai.connect(input)
    if(input?.provider==='chatgpt')planCheck('connection',result.error||'ok')
    if(input?.provider==='chatgpt'&&result.provider&&!result.error)foreground()
    return result
  })
  ipcMain.handle('breeze:ai:disconnect',e=>focused(e)?ai.disconnect():trusted(e)?{...ai.status(),error:'connection'}:{})
  ipcMain.handle('breeze:ai:resume',e=>focused(e)?ai.resume():trusted(e)?{...ai.status(),error:'connection'}:{})
  ipcMain.handle('breeze:ai:earlier',e=>focused(e)?ai.allowEarlier():ai.status())
  ipcMain.on('breeze:ai:cancel',e=>{if(trusted(e))ai.cancelCurrent()})
  ipcMain.handle('breeze:ai:translate',(e,input)=>trusted(e)?ai.translate(input):{error:'disabled'})
  ipcMain.on('breeze:ai:cancel-translation',e=>{if(trusted(e))ai.cancelTranslation()})
  ipcMain.on('breeze:ai:cancel-reply-translation',e=>{if(trusted(e))ai.cancelReplyTranslation()})
  ipcMain.handle('breeze:ai:prepare',async(e,input)=>{
    if(!trusted(e))return {error:'disabled'}
    const result=await ai.prepare(input)
    if(ai.status().provider==='chatgpt')planCheck('prepare','error' in result?result.error:result.card?'card':'none')
    return result
  })
  ipcMain.on('breeze:theme',(e,theme,locale)=>{
    if(trusted(e) && (theme==='light'||theme==='dark')){
      const next=validLanguage(locale)
      if(next!==language()){
        setLanguage(next)
        rememberWindow(main!)
      }
      main!.setTitleBarOverlay(controls(theme==='dark'))
      main!.setBackgroundColor(paper(theme==='dark'))
    }
  })
  ipcMain.handle('breeze:visit',(e,url:unknown)=>handoff(e,externalUrl(url)))
  ipcMain.handle('breeze:mail-link',(e,url:unknown)=>handoff(e,mailWebUrl(url)))
  ipcMain.handle('breeze:compose',(e,data:unknown)=>handoff(e,mailto(data)))
  ipcMain.on('breeze:cancel',e=>{if(trusted(e))reading?.abort()})
  ipcMain.handle('breeze:preview',async(e,input:unknown):Promise<PreviewResult>=>{
    if(!trusted(e))return {error:'Mail preview unavailable.'}
    if(reading && !reading.signal.aborted)return {error:'A fetch is already in progress.'}
    const controller=new AbortController()
    reading=controller
    try {return await requestPreview(input,controller.signal,resolveProxy,true)}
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
      headers.set('Content-Security-Policy',assetPolicy(path))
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
    title:app.getName(),show:false,backgroundColor:paper(nativeTheme.shouldUseDarkColors),
    x:state?.x,y:state?.y,width:state?.width??Math.min(1440,Math.max(960,area.width-64)),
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
  contents.on('did-start-navigation',event=>{if(event.isMainFrame&&!event.isSameDocument)avatars.close()})
  contents.on('render-process-gone',avatars.close)
  contents.once('destroyed',avatars.close)
  contents.on('did-start-loading',notices.clear)
  contents.on('render-process-gone',notices.clear)
  contents.on('did-start-loading',()=>grace.cancel())
  contents.on('render-process-gone',()=>grace.cancel())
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
  // Mail on its way holds the window until the reader decides or it has left.
  win.on('close',event=>{
    if(mail.isSending()||!leaving&&mail.pending()>0&&!contents.isCrashed()){
      event.preventDefault()
      leaving=false
      win.show()
      contents.send('breeze:close')
      return
    }
    notices.clear();reading?.abort();mail.close();ai.cancel();rememberBounds()
  })
  win.on('closed',()=>{main=undefined;leaving=false})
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
    dialog.showErrorBox(app.getName(),tr('Unable to open the app. Please reinstall Tako Mail and try again.'))
    app.quit()
  })
}
