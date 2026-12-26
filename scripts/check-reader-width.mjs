// Run with node --experimental-strip-types scripts/check-reader-width.mjs
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {extractBody} from '../src/mailBody.ts'

const item='经典双层保温杯 800ml · 可拆卸杯盖、两种饮用方式、便携收纳袋、清洁刷及备用密封圈套装 · 深海蓝'
const remote='https://images.example.org/cup.png'
const order=extractBody({attachments:[],html:`
  <style>@media screen and (max-width:600px){.section{padding:10px!important}.order{font-size:12px!important}}</style>
  <div style="background:#f7f7f7;padding:20px 0">
  <div style="max-width:600px;margin:0 auto;background:white;border-radius:8px">
    <div class="section" style="padding:20px 32px 32px">
    <div class="order" style="font-size:16px;line-height:1.5;color:#444">
    <h1 style="font-size:1.8em;text-align:center">订单现已发货</h1>
    <p>你的订单已处理完毕。</p>
    <h2 style="font-size:1.25em;margin-top:32px">订单摘要</h2>
    <table width="100%" cellpadding="6" cellspacing="0">
      <thead><tr><th align="left">商品</th><th align="right">数量</th><th align="right">价格</th></tr></thead>
      <tbody><tr><td><table width="100%"><tr>
        <td width="72" style="width:72px"><img src="${remote}" width="48" height="48" style="margin-right:24px;display:inline-block;font-weight:bold" alt="${item}"></td>
        <td><h3 style="font:inherit;margin:0">${item}</h3></td>
      </tr></table></td><td align="right">×1</td><td align="right"><span><span>NT$</span>1,250</span></td></tr></tbody>
    </table>
    </div></div></div></div>`})
const ui=await build({bundle:true,write:false,jsx:'automatic',loader:{'.css':'empty'},
  define:{'process.env.NODE_ENV':'"production"'},stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
    import {createRoot} from 'react-dom/client'
    import {MessageBody} from './src/messageBody.tsx'
    import {ReaderResize} from './src/readerResize.tsx'
    import {useData} from './src/store.ts'
    const root=createRoot(document.getElementById('root'))
    useData.setState({lang:'zh-CN',box:'local'})
    window.breeze={bodyImages:async urls=>{
      window.images=urls
      return urls.map(()=>'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABgAAAAGCAIAAABWyclEAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAFUlEQVQYlWNQDCugCmIYNUiRbmEEAAQXgfEL0juFAAAAAElFTkSuQmCC')
    }}
    window.openSample=(body,id)=>root.render(
      <div className="sheet drawer reader" data-sample={id} key={id}>
        <header className="sheet-head"><span className="sheet-title">邮件译文</span></header>
        <section className="sheet-scroll">
          <MessageBody letter={{id,bodyHtml:body}} text="Text fallback" plain={false}/>
        </section>
        <ReaderResize/>
      </div>)
  `}})
const css=['base','panels','mail','messageBody'].map(name=>readFileSync('src/'+name+'.css','utf8')).join('\n')
const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({offline:true})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.route('**/*',route=>{errors.push(route.request().url());return route.abort()})
  await page.setContent('<!doctype html><style>'+css+'</style><div id="root"></div>')
  await page.addScriptTag({content:ui.outputFiles[0].text})
  const drawer=page.locator('.sheet.reader')
  const grip=page.locator('.reader-resize')
  const host=page.locator('.mail-layout')
  const size=width=>page.setViewportSize({width,height:850})
  const width=()=>drawer.evaluate(el=>el.offsetWidth)
  const mount=async id=>{
    await page.evaluate(([body,id])=>window.openSample(body,id),[order,id])
    await page.locator('[data-sample="'+id+'"] .mail-layout h3').waitFor()
  }
  const check=async()=>{
    const stats=await host.evaluate(el=>{
      const root=el.shadowRoot
      const table=root.querySelector('table')
      const cells=[...table.rows[0].cells,...table.rows[1].cells].filter((_,i)=>i%3)
      const lines=cells.map(td=>{
        const range=document.createRange()
        range.selectNodeContents(td)
        return Math.round(range.getBoundingClientRect().height/parseFloat(getComputedStyle(td).lineHeight))
      })
      return {content:el.clientWidth,overflow:el.scrollWidth-el.clientWidth,lines,
        label:root.querySelector('[data-alt]')?.textContent,description:root.querySelector('h3').innerText}
    })
    assert.equal(stats.description,item)
    assert.ok(!stats.label)
    assert.equal(stats.overflow,0,JSON.stringify(stats))
    assert.deepEqual(stats.lines,[1,1,1,1])
    return stats.content
  }
  await mount('one')
  for(const w of [320,350,360,390,420,600,760,761,820,1024,1280,1366,1424,1920,2560]){
    await size(w)
    const expected=w<=760?w:Math.min(.94*w,Math.max(760,Math.min(.62*w,960)))
    assert.ok(Math.abs(await width()-expected)<1)
    assert.equal(await grip.isVisible(),w>760)
    const content=await check()
    console.log({window:w,drawer:await width(),content})
    if(w===1424)assert.ok(content>800)
  }
  await size(1424)
  const current=await width()
  const bounds=await grip.boundingBox()
  await page.mouse.move(bounds.x+7,350)
  await page.mouse.down()
  await page.mouse.move(bounds.x-133,350,{steps:4})
  await page.mouse.up()
  assert.equal(await width(),current+140)
  await mount('two')
  assert.equal(await width(),current+140)
  await grip.press('ArrowRight')
  assert.equal(await width(),current+108)
  await size(390)
  assert.equal(await width(),390)
  await size(1424)
  assert.equal(await width(),current+108)
  await grip.dblclick()
  assert.equal(await width(),current)
  assert.equal(await page.evaluate(()=>window.images),undefined)
  await page.locator('.mail-pictures button').click()
  await host.locator('img').waitFor()
  assert.deepEqual(await page.evaluate(()=>window.images),[remote])
  for(const w of [1424,760,390,360,320]){await size(w);await check()}
  assert.deepEqual(errors,[])
  console.log('Reader width, resizing, image fallback, quantities, prices and mobile OK')
}finally{await browser.close()}
