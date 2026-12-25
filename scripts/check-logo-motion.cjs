// Run after building with: npx electron scripts/check-logo-motion.cjs
// Capture the compositor's existing frame. Re-rendering the SVG in isolation
// misses the trail left by the nested paper filter during pointer leave.
const {app,BrowserWindow,nativeTheme}=require('electron')
const {resolve}=require('node:path')
const {mkdirSync}=require('node:fs')
const {setTimeout:wait}=require('node:timers/promises')
const assert=require('node:assert/strict')

const profile=resolve(__dirname,'../output/playwright/logo-return/profile')
mkdirSync(profile,{recursive:true})
app.setPath('userData',profile)
app.commandLine.appendSwitch('force-device-scale-factor','1.5')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
app.commandLine.appendSwitch('disable-features','CalculateNativeWinOcclusion')

app.whenReady().then(async()=>{
  nativeTheme.themeSource='light'
  const win=new BrowserWindow({width:1120,height:760,show:false,opacity:0,skipTaskbar:true,
    focusable:false,webPreferences:{backgroundThrottling:false}})
  win.setIgnoreMouseEvents(true)
  win.showInactive()
  const page=win.webContents
  await win.loadFile(resolve(__dirname,'../release/Tudo Mail.html'))
  await page.executeJavaScript("document.documentElement.dataset.desktop='windows';document.fonts.ready")
  await wait(500)
  const area=await page.executeJavaScript(`
    const svg=document.querySelector('.logo .brand-mark')
    const {x,y,width}=svg.getBoundingClientRect()
    const send=type=>svg.closest('button').dispatchEvent(new PointerEvent(type,{
      pointerType:'mouse',clientX:x+width/2,clientY:y+13,bubbles:type==='pointermove'
    }))
    const lift=()=>svg.querySelector('[data-n=letter]').getAttribute('transform')
    ;({x:Math.round(x)-6,y:Math.round(y)-6,width:52,height:52})
  `)
  const capture=async()=>page.capturePage(area,{stayHidden:true})
  const initial=await capture()
  await page.executeJavaScript("send('pointerenter');send('pointermove')")
  await wait(600)
  assert.equal(await page.executeJavaScript('lift()'),'translate(0 -88)')
  await page.executeJavaScript("send('pointerleave')")
  // At 150% scale the center column above the resting sheet spans 17 pixels.
  // The soft edge occupies up to three rows. A trail darkens five or more.
  let maxRows=0
  for(let i=0;i<12;i++){
    await wait(14)
    const frame=await capture()
    const {width}=frame.getSize()
    const pixels=frame.toBitmap()
    let rows=0
    for(let y=0;y<17;y++){
      if(pixels[4*(y*width+Math.floor(width/2))+2]<235)rows++
    }
    maxRows=Math.max(maxRows,rows)
  }
  await wait(500)
  assert.equal(await page.executeJavaScript('lift()'),null)
  assert.ok(maxRows<=4,`Paper shadow left a trail across ${maxRows} rows`)
  assert.ok(initial.toBitmap().equals((await capture()).toBitmap()),'Logo did not return to its initial pixels')
  console.log(`Logo returned cleanly (maximum ${maxRows} dark rows)`)
}).then(()=>app.exit(0),error=>{console.error(error);app.exit(1)})
