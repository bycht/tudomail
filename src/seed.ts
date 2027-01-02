import type {Draft,Inbox,Result} from './model.ts'
import type {Language} from './i18n.ts'
import {archiveRule} from './model.ts'
import {demoAddress,sampleLetters} from './demo/letters.ts'
export {demoAddress}

export const demoName='Alex'
export const demoMailboxes=[
  {id:'work',email:'alex@gmail.example',name:'Gmail',host:'imap.gmail.com',aliases:['hello@harbor.example']},
  {id:'home',email:'alex.chen@163.example',name:'163',host:'imap.163.com',aliases:[] as string[]},
]
export function sampleDraft(lang:Language):Draft{
  const text={
    'zh-CN':['工作坊的椅子够不够','周予，\n\n周六我们来 2 个人，想确认一下椅子够不够，要不要自己带'],
    en:['Are there enough chairs at the workshop','Zhou Yu,\n\nTwo of us are coming on Saturday. Are there enough chairs, or should we bring our own'],
    ja:['ワークショップの椅子は足りる？','周予さん\n\n土曜は 2 人で行きます。椅子は足りますか、それとも持参したほうが'],
  }[lang]
  return {id:'sample-draft',to:'event@workshop.example',subject:text[0],text:text[1],time:+new Date(2027,0,4,13,40)}
}
const samples=new Map<Language,ReturnType<typeof sampleLetters>>()
/** The same objects every time, so an untouched field can be recognised by identity. */
export function sampleSet(lang:Language){
  let letters=samples.get(lang)
  if(!letters)samples.set(lang,letters=sampleLetters(lang))
  return letters
}
// Several addresses of one sender read as one conversation.
const together:Record<string,string[]>={
  'print@qinglan.example':['ship@qinglan.example','quote@qinglan.example'],
  'open@photo.example':['ticket@photo.example'],
}
export function demoInbox():Inbox{
  const letters=sampleSet('en').slice()
  const quiet=letters.find(l=>l.id==='substack')!
  const links:Record<string,string>={}
  for(const [first,others] of Object.entries(together))for(const id of [first,...others])links[id]='mail:'+first
  return {letters,drafts:[sampleDraft('en')],rules:[archiveRule(quiet)!],
    contacts:{links,names:{}}}
}

const previousResults:Record<string,Result>={
  '已回复':'Replied','无需回复':'No reply needed','已申请':'Applied','已跳过':'Skipped','已复制':'Copied',
  '已处理':'Done','已退订':'Unsubscribed','已保留':'Kept','待确认退订':'Confirmation needed','已过期':'Expired',
}
export function migrateResults(box:Inbox):Inbox{
  return {...box,letters:box.letters.map(l=>l.result&&Object.hasOwn(previousResults,l.result)?{...l,result:previousResults[l.result]}:l)}
}
