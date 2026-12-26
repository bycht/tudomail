import assert from 'node:assert/strict'
import test from 'node:test'
import {plainLinkLabel,plainLinks,plainPreview} from '../src/plainLinks.ts'

const links=(text:string)=>Array.from(plainLinks(text),({index,lastIndex,url})=>[text.slice(index,lastIndex),url])

test('Plain mail keeps punctuation, Unicode offsets, balanced parentheses and original link labels',()=>{
  assert.deepEqual(links('点击https://example.org/walk_(pier)。\r\n联系：hello+abc@example.org，另见（www.example.dev/path?a=1&b=2）！'),[
    ['https://example.org/walk_(pier)','https://example.org/walk_(pier)'],
    ['hello+abc@example.org','mailto:hello+abc@example.org'],
    ['www.example.dev/path?a=1&b=2','https://www.example.dev/path?a=1&b=2'],
  ])
  assert.deepEqual(links('📩 <HELLO@Example.cn> See http://example.org. Visit (https://example.org/目录www.site.cn).'),[
    ['HELLO@Example.cn','mailto:HELLO@Example.cn'],
    ['http://example.org','http://example.org/'],
    ['https://example.org/目录www.site.cn',new URL('https://example.org/目录www.site.cn').href],
  ])
})

test('Plain mail uses the reader link policy even when the linkifier recognizes a URL',()=>{
  assert.deepEqual(links('ftp://files.example.org //example.org https://alex@corp.example http://a:pass@corp.example/ file:///x javascript:alert(1)'),[])
  assert.deepEqual(links('https://example.org/'+'a'.repeat(4100)),[])
  assert.deepEqual(links('mailto:lee@example.org?body=ignore&bcc=bad@example.org'),[
    ['mailto:lee@example.org','mailto:lee@example.org'],
  ])
})

test('The reader creates at most 500 anchors and leaves the remaining body intact',()=>{
  const text='www.example.org\n'.repeat(501)+'End'
  const matches=[...plainLinks(text)]
  assert.equal(matches.length,500)
  assert.equal(text.slice(matches.at(-1)!.lastIndex),'\nwww.example.org\nEnd')
})

test('Compact labels retain the real host, both original destinations and punctuation',()=>{
  const address='https://delivery.example.org:8443/c/'+'sV4n-59_q'.repeat(90)+'?next=https://example.com/a'
  const text='查看：<'+address+'>，或访问 '+address+'。\r\nhello@example.org'
  const matches=Array.from(plainLinks(text,true))
  assert.deepEqual(matches.map(m=>m.url),[address,address,'mailto:hello@example.org'])
  assert.deepEqual(matches.map(m=>plainLinkLabel(text.slice(m.index,m.lastIndex),m.url)),[
    'delivery.example.org:8443/… ↗','delivery.example.org:8443/… ↗','hello@example.org',
  ])
  assert.equal(text.slice(matches[0].lastIndex,matches[1].index),'>，或访问 ')
  assert.equal(plainLinkLabel('www.example.org/walk','https://www.example.org/walk'),'www.example.org/walk')
})

test('Oversize and hard-wrapped tokens have a display-only label without turning a prefix into an action',()=>{
  for(const address of ['https://links.example.org/c/'+'a'.repeat(4200),
    'https://links.example.org/c/'+'abc-F9029'.repeat(6)+'\r\n  '+'Af09-k3'.repeat(12)+'\n'+'O23paB'.repeat(9)+'==']){
    const text='查看 <'+address+'>。\nhttps://example.org/next'
    const matches=[...plainLinks(text,true)]
    assert.equal(matches[0].url,'')
    assert.equal(text.slice(matches[0].index,matches[0].lastIndex),address)
    assert.equal(plainLinkLabel(address,''),'links.example.org/…')
    assert.deepEqual(links(text),[['https://example.org/next','https://example.org/next']])
  }
})

test('Separate hosts and reference numbers on following lines do not get hidden',()=>{
  const page='https://docs.example.org/installation/quickstart-guide'
  assert.deepEqual(links(page+'\n'+'928317'.repeat(6)),[[page,page]])
  const long='https://delivery.example.org/c/'+'abc-45'.repeat(14)
  const site='my-organization-feature-tracking.example.org'
  const text=long+'\n'+site
  const [first]=plainLinks(text,true)
  assert.equal(first.url,long)
  assert.equal(text.slice(first.lastIndex),'\n'+site)
})

test('Text previews omit standalone delivery links before slicing and preserve inline context',()=>{
  const link='https://links.example.com/c/'+'Ab90-8'.repeat(200)
  const message='  <'+link+'>\r\n\r\n本周门店营业时间有变化。\r\n'+link+'\r\n请查阅 '+link+'。'
  const original=links(message)
  assert.equal(plainPreview(message),'本周门店营业时间有变化。\r\n请查阅 links.example.com/…。')
  assert.equal(plainPreview(link+'\n\n'+link),'links.example.com/…')
  assert.equal(plainPreview('  https://example.com/a\nNext'),'  https://example.com/a\nNext')
  assert.equal(plainPreview(link.repeat(5)+'\n\nImportant update'),'Important update')
  assert.deepEqual(links(message),original)
})
