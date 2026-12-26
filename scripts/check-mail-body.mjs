// From the repository root: node --experimental-strip-types scripts/check-mail-body.mjs
import assert from 'node:assert/strict'
import {build} from 'esbuild'
import {chromium} from 'playwright'
import {extractBody} from '../src/mailBody.ts'

const png='iVBORw0KGgoAAAANSUhEUgAAABgAAAAGCAIAAABWyclEAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAFUlEQVQYlWNQDCugCmIYNUiRbmEEAAQXgfEL0juFAAAAAElFTkSuQmCC'
const remote='https://images.example.org/venue.png'
const url='https://events.example.org/map?a=1&b=2'
const body=extractBody({
  attachments:[{contentId:'<ticket>',mimeType:'image/png',content:Buffer.from(png,'base64')}],
  html:'<head><style>.title{font-size:24px}@media only screen and (max-width:480px){.title{font-size:20px}}</style></head>'+
    '<body><table width="600"><tr><td><img src="cid:ticket" alt="Ticket" width="600">'+
    '<h1 class="title">活动邀请</h1><a href="https://events.example.org/map?a=1&amp;b=2" '+
    'style="background:#215670;color:white;padding:6px">查看路线</a></td></tr></table>'+
    '<img alt="Venue" src="'+remote+'"><div class="gmail_quote">上次的邀请</div></body>',
})
assert.ok(body)
const bundle=await build({entryPoints:['src/bodyLayout.ts'],bundle:true,write:false,globalName:'Mail'})
const browser=await chromium.launch(process.env.CHROME_PATH?
  {executablePath:process.env.CHROME_PATH}:{channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1360,height:900}})
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  // No desktop CSP here. The renderer itself must never fetch a remote image.
  await page.route('**/*',route=>{
    errors.push(route.request().url())
    return route.abort()
  })
  await page.setContent('<!doctype html><main style="width:317px"></main>')
  await page.addScriptTag({content:bundle.outputFiles[0].text})
  const pending=await page.evaluate(layout=>{
    const host=document.querySelector('main')
    window.pending=Mail.renderLayout(host,layout,(e,href)=>{e.preventDefault();window.opened=href})
    return [...window.pending.keys()]
  },body)
  assert.deepEqual(pending,[remote])
  const host=page.locator('main')
  const imageWidth=img=>img.evaluate(async el=>{await el.decode();return el.naturalWidth})
  assert.equal(await imageWidth(host.locator('img[alt=Ticket]')),24)
  assert.equal(await host.evaluate(el=>el.scrollWidth),317)
  const heading=()=>host.locator('h1').evaluate(el=>getComputedStyle(el).fontSize)
  assert.equal(await heading(),'20px')
  const button=host.getByRole('link',{name:'查看路线'})
  assert.equal(await button.evaluate(el=>getComputedStyle(el).backgroundColor),'rgb(33, 86, 112)')
  await button.click()
  assert.equal(await page.evaluate(()=>window.opened),url)
  const quote=host.getByText('上次的邀请')
  assert.equal(await quote.isVisible(),false)
  await host.locator('summary').click()
  assert.equal(await quote.isVisible(),true)
  await page.evaluate(([src,data])=>window.pending.get(src).forEach(apply=>apply(data)),[remote,'data:image/png;base64,'+png])
  assert.equal(await imageWidth(host.locator('img[alt=Venue]')),24)
  await host.evaluate(el=>el.style.width='509px')
  assert.equal(await heading(),'24px')
  assert.equal(await host.evaluate(el=>el.scrollWidth),509)
  // A typical newsletter has nested fixed-width tables, a hidden preheader,
  // a background image and styles for both the body and the phone layout.
  const newsletter=extractBody({attachments:[],html:
    '<style>body{color:#102030} .offer{background:#234567 url(https://images.example.org/offer.png);'+
    'border-radius:10px;padding:28px;position:fixed}'+
    '@media screen and (min-width:300px) and (max-width:480px){.offer{padding:12px!important}}</style>'+
    '<body><div style="display:none">Inbox preview</div><table width="640" cellpadding="0" cellspacing="0"><tr><td>'+
    '<table width="600" cellspacing="0"><tr><td class="offer"><b>本周推荐</b></td></tr></table>'+
    '</td></tr></table><blockquote type="cite">上周推荐</blockquote></body>'})
  await host.evaluate((el,layout)=>{el.style.width='317px';Mail.renderLayout(el,layout,()=>{})},newsletter)
  const offer=host.locator('.offer')
  assert.deepEqual(await offer.evaluate(el=>{
    const s=getComputedStyle(el)
    return [s.color,s.backgroundColor,s.backgroundImage,s.position,s.padding,s.borderRadius]
  }),['rgb(16, 32, 48)','rgb(35, 69, 103)','none','static','12px','10px'])
  assert.equal(await host.getByText('Inbox preview').count(),0)
  assert.equal(await host.evaluate(el=>el.scrollWidth),317)
  assert.equal(await host.locator('blockquote').isVisible(),false)
  await host.evaluate(el=>el.style.width='509px')
  assert.equal(await offer.evaluate(el=>getComputedStyle(el).padding),'28px')
  // Load an existing v1.13.0 record without re-parsing or fetching the mail.
  await host.evaluate(el=>Mail.renderLayout(el,{tree:'[["p",{},["原始邮件"]]]'},()=>{}))
  assert.equal(await host.locator('p').innerText(),'原始邮件')
  assert.equal(await host.locator('table').count(),0)

  // Image-only multipart mail. Exercise the React reader too: testing the
  // shadow tree alone misses fallback to plain text before the image loads.
  const report=extractBody({
    attachments:['wide','phone'].map(contentId=>({contentId,mimeType:'image/png',content:Buffer.from(png,'base64')})),
    html:'<style>@media only screen and (max-width:740px){.wide{display:none!important}'+
      '.phone{display:block!important;max-height:none!important;overflow:visible!important}}</style>'+
      '<img class="wide" src="cid:wide" style="display:block;width:100%">'+
      '<img class="phone" src="cid:phone" style="display:none;max-height:0;overflow:hidden;width:100%">',
  })
  assert.equal(report.images.length,2)
  const legacy={tree:JSON.stringify(JSON.parse(report.tree).slice(0,1)),images:report.images.slice(0,1),css:report.css}
  const ui=await build({bundle:true,write:false,jsx:'automatic',loader:{'.css':'empty'},
    define:{'process.env.NODE_ENV':'"production"'},stdin:{resolveDir:process.cwd(),loader:'jsx',contents:`
      import {createRoot} from 'react-dom/client'
      import {MessageBody} from './src/messageBody.tsx'
      import {useData,useInbox,useAI} from './src/store.ts'
      import {useReadingView} from './src/readTranslation.tsx'
      const source={accountId:'test',validity:'1',uid:42}
      function Reader(){
        const letter=useInbox().letters[0]
        const {display,control,bodyView}=useReadingView(letter)
        return <>{control}<MessageBody key={letter.id} letter={letter} text={display.text} source={source} plain={false} view={bodyView}/></>
      }
      window.restore=(old,updated)=>{
        window.reads=0
        window.breeze={mail:{readBody:()=>{
          window.reads++
          return new Promise(resolve=>{window.finish=()=>resolve({data:updated})})
        }}}
        const letter={id:'one',accountId:'test',remote:source,subject:'First',bodyHtml:new Blob([JSON.stringify(old)]),text:'Plain copy'}
        useData.setState({box:'local',local:{letters:[letter],drafts:[]}})
        createRoot(document.querySelector('section')).render(<Reader/>)
      }
      window.transaction=({body,link,png,automatic})=>{
        window.batches=[]
        window.pictures=[]
        window.breeze.bodyImages=async urls=>{window.pictures.push(urls);return urls.map(()=>'data:image/png;base64,'+png)}
        window.breeze.ai={translate:async({texts})=>{
          window.batches.push(texts)
          return {source:'fr',texts:texts.map(text=>text==='Account'?'我的账户':'译文'+text)}
        }}
        const text=link+'\\nStatus change'
        const letter={id:automatic?'three':'two',subject:'Notice',folder:'inbox',text,accountId:'test',remote:source,
          bodyHtml:automatic?undefined:new Blob([JSON.stringify(body)]),
          translation:{target:'zh-CN',source:'en',pairs:[[text,link+'\\n状态更新'],['Notice','通知']]}}
        window.breeze.mail.readBody=async()=>{window.reads++;return {data:body}}
        useAI.setState({account:{provider:'chatgpt'}})
        useData.setState({autoMailImages:automatic,translation:{enabled:true,cloud:true,reading:'zh-CN',reply:'auto'},local:{letters:[letter],drafts:[]}})
        window.sourceLanguage=()=>useData.getState().local.letters[0].translation.source
      }
      window.notice=({body,link,auto})=>{
        window.batches=[]
        const title='項目 12 日期 2025'
        const text=title+'\\n查看您的帳戶 '+link+' \\n如有疑問，請見幫助中心'
        const old='项目 12 日期 2025\\n查看您的账户  '+link+'\\n如有疑问，请见帮助中心'
        const letter={id:auto?'four':'five',subject:'Notice',folder:'inbox',text,accountId:'test',
          bodyHtml:new Blob([JSON.stringify(body)]),
          translation:{target:'zh-CN',source:'zh-TW',pairs:[[text,old],['Notice','通知']]}}
        const translations=new Map([...letter.translation.pairs,[title,'项目 12 日期 2025'],
          ['查看您的帳戶','查看您的账户'],['如有疑問，請見','如有疑问，请见'],['幫助中心','帮助中心']])
        window.breeze.ai.translate=async({texts})=>{
          window.batches.push(texts)
          return {source:'zh-TW',texts:texts.map(t=>translations.get(t)||t)}
        }
        useData.setState({translation:{enabled:auto,cloud:auto,reading:'zh-CN',reply:'auto'},local:{letters:[letter],drafts:[]}})
      }`}})
  await page.setContent('<!doctype html><section style="width:499px"></section>')
  await page.addScriptTag({content:ui.outputFiles[0].text})
  await page.evaluate(([old,updated])=>window.restore(old,updated),[legacy,report])
  await page.waitForFunction(()=>window.finish,{},{timeout:3000})
  const reader=page.locator('section')
  const visible=reader.locator('img:visible')
  assert.equal(await visible.getAttribute('class'),'wide')
  await page.evaluate(()=>window.finish())
  await reader.locator('img.phone').waitFor({timeout:3000})
  for(const width of [317,740,741,1030]){
    await reader.evaluate((el,width)=>el.style.width=width+'px',width)
    assert.equal(await visible.getAttribute('class'),width<=740?'phone':'wide')
    assert.equal(await imageWidth(visible),24)
  }
  assert.equal(await page.evaluate(()=>window.reads),1)
  const delivery='https://track.example.org/r/'+'a'.repeat(1100)
  const transaction=extractBody({attachments:[],html:'<table><tr><td><a href="'+delivery+'"><img alt="Logo" src="'+remote+'"></a>'+
    '<h1>Status change</h1><a href="'+delivery+'" style="background:#105174;color:white">Account</a>'+
    '<div class="gmail_quote">Previous</div></td></tr></table>'})
  for(const automatic of [false,true]){
    await reader.evaluate(el=>el.style.width='499px')
    await page.evaluate(arg=>window.transaction(arg),{body:transaction,link:delivery,png,automatic})
    await reader.getByRole('link',{name:'我的账户'}).waitFor({timeout:5000})
    assert.equal(await reader.locator('h1').innerText(),'状态更新')
    assert.equal(await reader.locator('table').count(),1)
    assert.equal(await reader.getByRole('link',{name:'我的账户'}).getAttribute('href'),delivery)
    assert.equal(await page.evaluate(()=>window.sourceLanguage()),'en')
    assert.deepEqual(await page.evaluate(()=>window.batches),[['Account']])
    if(!automatic){
      assert.equal(await page.evaluate(()=>window.pictures.length),0)
      await reader.getByRole('button',{name:'Show images'}).click()
    }
    await reader.locator('img').waitFor({timeout:3000})
    await reader.locator('summary').click()
    await reader.getByText('译文Previous').waitFor({timeout:3000})
    await reader.getByRole('button',{name:'Show original'}).click()
    await reader.getByRole('link',{name:'Account'}).waitFor()
    assert.equal(await reader.locator('details').evaluate(el=>el.open),true)
    await reader.getByRole('button',{name:'Show translation'}).click()
    await reader.getByRole('link',{name:'我的账户'}).waitFor()
    assert.equal(await imageWidth(reader.locator('img')),24)
    assert.deepEqual(await page.evaluate(()=>window.pictures),[[remote]])
    assert.deepEqual(await page.evaluate(()=>window.batches),[['Account'],['Previous']])
  }
  assert.equal(await page.evaluate(()=>window.reads),2)
  // Legacy projection put spaces around a link and combined inline text.
  // Preserve the old button and translate only missing visible fragments.
  const links=Array.from({length:8},(_,i)=>delivery+i)
  const notice=extractBody({attachments:[],html:
    '<table width="640"><tr><td bgcolor="#f7f6f1"><h1>項目 12 日期 2025</h1>'+
    '<a style="display:block;background:#19191d;color:white;border-radius:25px;padding:14px;text-align:center" href="'+links[0]+'">查看您的帳戶</a>'+
    '<p>如有疑問，請見<a href="'+links[1]+'">幫助中心</a></p>'+
    links.slice(2).map((href,i)=>'<a href="'+href+'">'+i+'</a> ').join('')+'</td></tr></table>'})
  for(const auto of [true,false]){
    await page.evaluate(arg=>window.notice(arg),{body:notice,link:links[0],auto})
    if(!auto){
      await reader.getByRole('link',{name:'查看您的帳戶'}).waitFor()
      assert.deepEqual(await page.evaluate(()=>window.batches),[])
      await reader.getByRole('button',{name:/^Translate to /}).click()
      await reader.getByRole('button',{name:'Translate this message'}).click()
    }
    await reader.getByRole('link',{name:'帮助中心'}).waitFor({timeout:5000})
    const calls=await page.evaluate(()=>window.batches)
    assert.equal(calls.length,1)
    if(auto)assert.deepEqual(calls[0],['如有疑問，請見','幫助中心'])
    for(const width of [317,499,850]){
      await reader.evaluate((el,width)=>el.style.width=width+'px',width)
      for(const original of [true,false]){
        await reader.getByRole('button',{name:original?'Show original':'Show translation'}).click()
        const label=original?'查看您的帳戶':'查看您的账户'
        const action=reader.getByRole('link',{name:label})
        assert.equal(await action.evaluate(a=>getComputedStyle(a).display),'block')
        assert.equal(await reader.locator('h1').innerText(),original?'項目 12 日期 2025':'项目 12 日期 2025')
        assert.deepEqual(await reader.locator('a').evaluateAll(nodes=>nodes.map(n=>n.href)),links)
        assert.equal(await reader.locator('.mail-layout').evaluate(el=>
          el.scrollWidth<=el.clientWidth&&!el.shadowRoot.querySelector('[data-root]').innerText.includes('https://')),true)
      }
    }
    assert.equal(await page.evaluate(()=>window.batches.length),1)
  }
  assert.deepEqual(errors,[])
  console.log('Mail body OK: responsive images, button, quote, cached layout recovery, zero external requests')
}finally{await browser.close()}
