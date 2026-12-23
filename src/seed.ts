import { day, hour, minute, dateLabel, complete } from './model.ts'
import type { Inbox, Letter, Stamp, Result } from './model.ts'

export const demoName = 'Alex'

const subscriptions: [Stamp,string,string,string][] = [
  ['figma','Figma','Five ideas from the design community','Explore new ways to use component properties, shared libraries and variables in this week’s community files.'],
  ['notion','Notion','A simpler way to plan your week','Try these calendars for keeping projects, meetings and personal plans in one place.'],
  ['linear','Linear','Product updates for your team','Catch up on new project views, progress reports and ways to automate your workflow.'],
  ['dribbble','Dribbble','12 designs worth a closer look','This week, independent designers share new work in type, illustration and sound.'],
  ['producthunt','Product Hunt','Three tools to try today','Meet a new note-taking app and two developer tools. We spoke to the people behind them.'],
  ['medium','Medium','Your weekly reading list','Set aside some time for three essays on products, engineering and design.'],
  ['substack','Substack','A month of new voices','Discover the latest essays and conversations from writers you follow.'],
]

export function demoInbox(time = Date.now()): Inbox {
  const friday = new Date(time)
  friday.setHours(14,0,0,0)
  friday.setDate(friday.getDate()+((5-friday.getDay()+7)%7 || 7))
  const meet = 'Fri, ' + dateLabel(+friday,'en') + '  ·  2:00–3:00 PM'
  const until = dateLabel(time+day*7,'en')
  const inbox: Letter[] = [
    {
      id:'github', from:'GitHub', address:'noreply@github.example', subject:'Your GitHub sign-in code',
      text:'Your sign-in code is 086429. It expires in 10 minutes.\n\nKeep this code private. If you didn’t try to sign in, you can ignore this message.\n\nGitHub · Sample message',
      stamp:'github',kind:'otp',code:'086429',time:time-12_000,expires:time+588_000,folder:'inbox'
    },
    {
      id:'jia', from:'Mia Chen', address:'mia@studio.example', subject:'Friday’s product review',
      text:`Hi ${demoName},\n\nWe’re meeting in the Harbor Room on Friday, ${dateLabel(+friday,'en')}, from 2 to 3 PM for a review of the new home page.\n\nI’d love your take on what people see right after they sign in for the first time. Can you join us? If another time works better, let me know.\n\nThanks,\nMia`,
      kind:'reply',time:time-12*minute,stamp:'jia',folder:'inbox',
      action:'Can you join Friday’s product review?',extra:meet+'  ·  Harbor Room',
      suggestions:['Friday at 2 works for me. See you there!','Could we move it to 3 PM? I have a conflict at 2.','I can’t make it this time. Could you send me the notes?']
    },
    {
      id:'claude', from:'Claude', address:'updates@anthropic.example',stamp:'claude',
      subject:'Developer invitation · $50 in Claude API credits',
      action:'Apply for $50 in Claude API credits?',
      extra:`Apply by ${until}  ·  Valid for 30 days after approval`,
      text:`Hi ${demoName},\n\nWe’re inviting developers to try our API with $50 in credits. No credit card is required.\n\nApply by ${until}. We’ll email you a decision within three business days. Credits expire 30 days after approval.\n\nThe Claude team\n\nThis invitation is fictional. No real credits are available through this demo.`,
      kind:'offer',time:time-42*minute,folder:'inbox',
    },
    ...subscriptions.map(([stamp,from,subject,text],i):Letter=>({
      id:'news-'+i, from, stamp, address:'news@'+stamp+'.example', subject,
      text:text+'\n\nYou can unsubscribe in your email preferences.\n\n'+from,
      time:time-(76+i*24)*minute, kind:'newsletter',folder:'inbox',
    })),
    {
      id:'more-figma', from:'Figma', address:'news@figma.example', stamp:'figma', kind:'newsletter',
      subject:'A workshop on design systems',text:'Join our online workshop on managing shared components and design tokens across teams.\n\nUnsubscribe · Figma',time:time-5*hour,folder:'inbox',
    },
    {
      id:'lin', from:'Noah Park', address:'noah@studio.example', subject:'Interview guide for next week',
      action:'Can you review the interview guide by tomorrow morning?',extra:'Take a look at the open questions in section three.',
      text:`Hi ${demoName},\n\nCould you review our interview guide by tomorrow morning?\n\nIn section three, I’d like to ask people what they did the last time they opened the app. Do you think that will tell us more than asking if they like the feature?\n\nNoah`,
      kind:'reply',time:time-3*hour,folder:'inbox',later:time+2*hour,read:true,star:true
    },
    {
      id:'deploy', from:'Vercel',address:'deploy@vercel.example',subject:'Deployment ready · Studio home',stamp:'vercel',kind:'read',folder:'inbox',
      text:'The latest home page is live. All builds and checks passed.',time:time-3.5*hour
    },
    {
      id:'train', from:'Coastal Walks', address:'booking@trip.example',subject:'Your weekend walk is confirmed',
      text:'You’re booked for our seaside walking tour.\n\nMeet us at the north end of the pier at 9:30 AM on Saturday. We’ll follow the coast to the lighthouse and visit two historic homes along the way. Wear comfortable shoes.',kind:'read',star:true,read:true,time:time-6*hour,folder:'inbox'
    },
    {
      id:'file-link',from:'Lily Evans',address:'lily@studio.example',subject:'Updated slides',action:'Would you like another copy of the slides?',
      text:'The new presentation is on our shared drive. Would you like me to send you a copy?',kind:'reply',folder:'inbox',time:time-7*hour,
      ...complete('No reply needed',time-6*hour)
    },
    {
      id:'rc',from:'Raycast',stamp:'raycast',address:'beta@raycast.example',subject:'Early access',action:'Join the private beta?',
      text:'Apply to test our new release. We’ll send a decision by email.',kind:'offer',folder:'inbox',time:time-day,
      ...complete('Applied',time-9*hour)
    },
    {
      id:'old1',from:'Apple',stamp:'apple',address:'receipt@apple.example',subject:'Your receipt from Apple',
      text:'Your subscription has renewed. Here’s a copy of this month’s receipt.',kind:'read',folder:'archive',time:time-2*day,read:true
    },
    {
      id:'out1',from:'Me',address:'demo@breeze.example',to:'noah@studio.example',subject:'Interview plan',
      text:'Hi Noah,\n\nNext week’s interview plan is ready. Could you take another look at the questions?\n\nThanks!',kind:'read',folder:'sent',time:time-day,read:true
    }
  ]
  return {letters:inbox,drafts:[]}
}

// Keep legacy on-disk statuses readable without touching the contents of imported mail.
const previousResults:Record<string,Result> = {
  "已回复": "Replied",
  "无需回复": "No reply needed",
  "已提交申请": "Applied",
  "已跳过": "Skipped",
  "已复制": "Copied",
  "已处理": "Done",
  "已退订": "Unsubscribed",
  "已保留": "Kept",
  "待确认退订": "Confirmation needed",
  "已过期": "Expired"
}
export function migrateResults(box: Inbox): Inbox {
  return {...box, letters:box.letters.map(l=>l.result && Object.hasOwn(previousResults,l.result)
    ? {...l,result:previousResults[l.result]} : l)}
}

// Only messages with known sample IDs receive new copy. Preserve original
// timestamps, action history, deleted items, personal drafts and sent replies.
export function refreshDemoProfile(name:string, demo:Inbox) {
  const sentAt = demo.letters.find(l=>l.id==='jia')?.time
  const start = sentAt ? sentAt+12*minute : Math.max(0,...demo.letters.map(l=>l.time)) || Date.now()
  const samples = new Map(demoInbox(start).letters.map(l=>[l.id,l]))
  let useDefault=!name
  const letters=migrateResults(demo).letters.map(l=>{
    const fresh = samples.get(l.id)
    if (!fresh) return l
    const greeting = ['jia','claude','lin'].includes(l.id) ?
      /^(?:Hi |你好，)?([^，,\n！]{1,24})(?:,\n|，你好！|！\n|，明天上午前)/.exec(l.text)?.[1] : undefined
    if (greeting && name===greeting) useDefault=true
    if (!/[\u3400-\u9fff]/.test(l.subject)) {
      return greeting && greeting!==demoName ? {...l,text:l.text.replace(greeting,demoName)} : l
    }
    const translated = {...l,from:fresh.from,address:fresh.address,to:fresh.to,subject:fresh.subject,
      text:fresh.text,action:fresh.action,extra:fresh.extra,suggestions:fresh.suggestions}
    if (l.code && fresh.code) translated.text=fresh.text.replace(fresh.code,l.code)
    return translated
  })
  return {name:useDefault?demoName:name,demo:{...demo,letters}}
}
