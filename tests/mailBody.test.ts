import assert from 'node:assert/strict'
import test from 'node:test'
import sharp from 'sharp'
import {bodyLink,bodyStyle,extractBody,needsResponsiveRefresh} from '../src/mailBody.ts'
import {parseRaw} from '../src/parse.ts'
import {excerpt} from '../src/prepared.ts'
import {readingPlan} from '../src/translationCore.ts'

const body=(html:string)=>extractBody({html,attachments:[]})
const mime=(type:string,source:string)=>[
  'Subject: Receipt','From: Shop <mail@shop.example>','MIME-Version: 1.0',
  'Content-Type: '+type,'',source,
].join('\r\n')

test('HTML and plain alternatives stay independent in the reader, AI and translations',async()=>{
  const raw=mime('multipart/alternative; boundary="parts"',[
    '--parts','Content-Type: text/plain; charset=UTF-8','','Your order is ready.',
    '--parts','Content-Type: text/html; charset=UTF-8','',
    '<head><style>.ticket { color: #336699; }</style></head><body><table class="ticket"><tr><td><b>Ready</b></td>',
    '<td><a href="https://shop.example/receipt?x=1&amp;y=2" style="background:#265cef;color:white">View receipt</a></td></tr></table></body>',
    '--parts--','',
  ].join('\r\n'))
  const l=await parseRaw(raw)
  assert.equal(l.text,'Your order is ready.')
  assert.ok(l.bodyHtml)
  const saved=JSON.stringify(l.bodyHtml)
  for(const item of ['ticket','336699','table','td','View receipt','https://shop.example/receipt?x=1&y=2','background-color:#265cef'])assert.ok(saved.includes(item),item)
  assert.deepEqual(excerpt(l),{subject:'Receipt',text:l.text})
  assert.deepEqual(readingPlan(l,'ja').missing.sort(),[l.subject,l.text].sort())
  assert.equal((await parseRaw(mime('text/plain','<b>Text only</b>'))).bodyHtml,null)
})

test('A skipped image cannot close a surrounding link or table cell',()=>{
  const layout=body('<p>A<img width=1 src="https://open.example"><img style="height:1px" src="//other.example"><img src="file:///tmp/x">B</p>')
  assert.deepEqual(JSON.parse(layout!.tree),[['p',{},['AB']]])
})

test('Only passive elements and declared layout attributes survive',()=>{
  const rich=body('<head><meta http-equiv="refresh" content="0;url=https://example.org"><title>Title</title></head>'+
    '<script>bad</script><iframe src="https://bad.example/">nested</iframe><svg><text>foreign</text></svg>'+
    '<form action="https://other.example"><input name=bad><p onclick="bad()" class="safe">Readable</p></form>'+
    '<a href="javascript:bad()" ping="https://other.example">Link</a><img style="display:none" src="https://invisible.example">'+
    '<span hidden>Hidden</span><b>&lt;script&gt;</b>')
  assert.deepEqual(JSON.parse(rich!.tree),[['p',{class:'safe'},['Readable']],['a',{},['Link']],['b',{},['<script>']]])
  assert.equal(body('<script>x</script><img width=1 src="//no.example">'),undefined)
  assert.equal(bodyStyle('position:fixed;background:url(https://example.org);background-image:url(x);--x:10px;'+
    'color:rgb(1,2,3);width:100%;padding:4px 5px;border:1px solid red'),
    'color:rgb(1,2,3);width:100%;padding:4px 5px;border:1px solid red')
  assert.equal(bodyStyle('cursor:help;content:"x";font:var(--x);color:attr(title);list-style:url(x);background:u\\72l(x)'), '')
  for(const raw of ['file:///x','data:text/plain,x','javascript:bad()','https://a@host.example','mailto:a@b.example,c@d.example','breeze://app/'])assert.equal(bodyLink(raw),undefined)
  assert.equal(bodyLink('mailto:lee@example.org?body=ignore&bcc=bad@example.org'),'mailto:lee@example.org')
})

test('CID and data images are bounded, checked and deduplicated. Remote references remain inert',async()=>{
  const content=await sharp({create:{width:12,height:16,channels:3,background:'#15446c'}}).png().toBuffer()
  const data='data:image/png;base64,'+content.toString('base64')
  const rich=extractBody({html:'<img src="cid:name%40example"><img src="cid:name%40example">'+
    '<img src="//images.example/mail.jpg" srcset="//ignored.example/x 1x" onerror="oops">'+
    '<img src="cid:untrusted"><img src="data:image/svg+xml;base64,PHN2Zz4=">',
    attachments:[{contentId:'<name@example>',filename:'logo.png',disposition:'inline',mimeType:'image/png',content},
      {contentId:'<untrusted>',filename:null,disposition:null,mimeType:'image/png',content:Buffer.from('<svg/>')}]})
  assert.deepEqual(rich?.images,[data])
  assert.deepEqual(JSON.parse(rich!.tree),[['img',{src:'#0'},[]],['img',{src:'#0'},[]],['img',{src:'https://images.example/mail.jpg'},[]]])
  assert.deepEqual(body('<img src="'+data+'">')?.images,[data])
  const only=await parseRaw('Content-Type: text/html\r\n\r\n<img src="'+data+'">')
  assert.ok(only.bodyHtml)
  assert.equal(only.text,'')
})

test('Oversized or excessively nested layouts fall back to the text alternative',async()=>{
  for(const html of ['<div>'.repeat(100)+'Hello','<p>Hi</p>'.repeat(13000),'x'.repeat(1024*1024+1)])assert.equal(body(html),undefined)
  const l=await parseRaw(mime('text/html','<div>'.repeat(100)+'Hello'))
  assert.equal(l.text,'Hello')
  assert.equal(l.bodyHtml,null)
})

test('Image backgrounds keep fallback colours without retaining a CSS resource',()=>{
  assert.equal(bodyStyle('background:#102030 url(https://example.org/banner.png) no-repeat center'),
    'background-color:#102030')
  assert.equal(bodyStyle('background:url("https://example.org/#ff00ff") center / cover white !important'),
    'background-color:white!important')
  assert.equal(bodyStyle('background:rgb(1, 2, 3) url(https://example.org/image)'), 'background-color:rgb(1, 2, 3)')
  assert.equal(bodyStyle('background:url(https://example.org/#aaabbb) no-repeat'), '')
})

test('Language, direction, image button labels and named responsive images survive extraction',()=>{
  const rich=body('<html lang="ar" dir="rtl"><style>@media(max-width:400px){.phone{display:block!important}}</style>'+
    '<body><h2 lang="fr">Bonjour</h2><a aria-label="查看订单" href="https://example.org/detail">'+
    '<img class="phone" alt="订单" style="display:none" src="https://example.org/phone.png"></a>'+
    '<img alt="tiny" class="phone" width="1" style="display:none" src="https://example.org/pixel"></body></html>')!
  assert.equal(rich.dir,'rtl')
  assert.equal(rich.lang,'ar')
  assert.match(rich.tree,/"lang":"fr"/)
  assert.match(rich.tree,/"aria-label":"查看订单"/)
  assert.match(rich.tree,/phone\.png/)
  assert.doesNotMatch(rich.tree,/pixel/)
})

test('Responsive MIME retains both CID layouts and only obsolete switching layouts need a refresh',async()=>{
  const encoded=async(width:number)=>(await sharp({create:{width,height:40,channels:3,background:'#234'}}).png().toBuffer()).toString('base64')
  const parts=['--alt','Content-Type: text/plain','','Text fallback','--alt','Content-Type: multipart/related; boundary=images','',
    '--images','Content-Type: text/html','',
    '<style>@media(max-width:740px){.wide{display:none!important}.narrow{display:block!important}}</style>',
    '<img class="wide" src="cid:wide"><img class="narrow" style="display:none" src="cid:narrow">',
    '<img class="narrow" style="display:none" src="https://hidden.example/record">',
    '<img class="narrow" width="1" src="https://hidden.example/pixel">']
  for(const [name,width] of [['wide',220],['narrow',78]] as const){
    parts.push('--images','Content-Type: image/png','Content-Transfer-Encoding: base64','Content-ID: <'+name+'>','',await encoded(width))
  }
  const l=await parseRaw(mime('multipart/alternative; boundary=alt',[...parts,'--images--','--alt--',''].join('\r\n')))
  assert.equal(l.text,'Text fallback')
  const rich=l.bodyHtml
  assert.ok(rich&&!(rich instanceof Blob))
  assert.equal(rich.images?.length,2)
  assert.match(rich.tree,/narrow/)
  assert.doesNotMatch(rich.tree,/hidden\.example/)
  assert.equal(needsResponsiveRefresh(rich),false)
  assert.equal(needsResponsiveRefresh({...rich,version:undefined}),true)
  assert.equal(needsResponsiveRefresh({tree:'[]',css:'img{display:block}@media(max-width:480px){p{color:red}}'}),false)
})
