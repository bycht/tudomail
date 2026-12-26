import { day, hour, minute, dateLabel, complete } from './model.ts'
import type { Inbox, Letter, Stamp, Result } from './model.ts'

export const demoName = 'Alex'
export const demoAddress = 'demo@tudo.example'

export const seatInvite = {
  from:'王宁',stamp:'ning',subject:'周五的脱口秀，你俩想坐哪儿？',
  text:'周五晚上七点半的脱口秀，咱们组的团票订好了，给你和朋友留了两张。\n\n小剧场就三排，A 排离舞台最近，后面是 B 排和 C 排。每排从左到右是 1 到 6 号，A2、A3、B1、B5、C4 已经有人选了。\n\n你俩挑两个挨着的座，今天下班前把座号回给我就行，我一起报给票务。\n\n王宁',
  action:'周五晚的脱口秀选座',summary:'王宁帮你留了两张团票，今天下班前回复座号。',
} as const

const subscriptions: [Stamp,string,string,string,string][] = [
  ['figma','Figma','Five ideas from the design community','In this week’s community file, switch between light and dark mode with one variable instead of duplicating every screen. The file includes five examples you can remix.','Switch themes with one variable and keep a single set of screens. Includes five editable examples.'],
  ['notion','Notion','A simpler way to plan your week','This week’s template combines project deadlines, meetings and personal plans in one calendar. Filter it by team to see what is due before Friday.','See meetings and deadlines on one calendar. Filter by team to find what is due this week.'],
  ['linear','Linear','Product updates for your team','A new weekly report lists projects that slipped and flags tasks without an owner. You can schedule it for Friday afternoon.','Schedule a Friday report of delayed projects and tasks without owners.'],
  ['dribbble','Dribbble','12 designs worth a closer look','Our picks include a transit team’s solution to confusing characters on small subway signs. They added a slash to the zero and drew a rounder letter O. See all 12 designs inside.','A subway team made small signs easier to read with a slashed zero and a rounder letter O.'],
  ['producthunt','Product Hunt','Three tools to try today','One offline notebook lets you tap a sentence to hear what was recorded as you typed it. Two developer tools compare API responses and detect duplicate requests. Meet the makers in today’s interviews.','Tap a note to replay the matching audio. Two other tools compare API responses and flag duplicate requests.'],
  ['medium','Medium','Your weekly reading list','This week’s three essays cover product, engineering and design. One team moved sign-up to the first save. The share of new users who created a project rose from 32% to 41%.','After a team moved sign-up to the first save, project creation among new users rose from 32% to 41%.'],
  ['substack','Substack','A month of new voices','We interviewed two independent writers who split their weekly newsletter into a short Wednesday column and a long weekend essay. Both shared their editorial calendars at the end.','Two writers split one weekly edition into a Wednesday column and a weekend essay. Both shared their calendars.'],
]

// Reserved domains keep every demo exchange fictional, including the
// domain-based brand lookup used by real imported and synced messages.
function exchanges(time:number):Letter[]{
  function incoming(id:string,from:string,address:string,ago:number,subject:string,text:string,stamp?:Stamp):Letter{
    return {id,from,address,subject,text,time:time-ago,folder:'archive',kind:'read',read:true,stamp}
  }
  function outgoing(id:string,parent:Letter,ago:number,text:string):Letter{
    return {id,from:'Me',address:demoAddress,to:parent.address,subject:'Re: '+parent.subject,text,time:time-ago,folder:'sent',kind:'read',read:true,reference:parent.id}
  }
  const support=incoming('support-1','Claude Support','support@claude.example',day+2*hour,'Invoice details','We can add your studio name to the invoice. What name should we use?')
  const payment=incoming('billing-1','Anthropic Billing','billing@anthropic.example',day+hour,'Updated invoice','The new invoice for Harbor Studio is ready. You can find it in Billing under your workspace settings.')
  const mia=incoming('mia-1','Mia Chen','mia@studio.example',2*day,'First sign-in','I’ve put the two home page drafts on the board. Where do you think a new user will get stuck?','jia')
  return [mia,outgoing('mia-2',mia,2*day-hour,'The first screen asks for too many decisions. I’d show one next step and let people explore the rest.'),
    {...incoming('mia-3','Mia Chen',mia.address,day,'Re: First sign-in','Good point. I’ll try that in the next version. Let’s look at it together on Friday.','jia'),reference:'mia-2'},
    // New demos show the same two received letters separately in List and
    // together with both sent replies in Topics. Earlier exchanges stay archived.
    {...support,folder:'inbox'},outgoing('support-2',support,day+95*minute,'Please use Harbor Studio. Could you also update the last invoice?'),
    payment,outgoing('support-3',support,28*minute,'I found the new invoice, thanks! Will the same name appear next month?'),
    {...incoming('support-4','Claude Support',support.address,minute,'Re: Invoice details','Yes, future invoices will use Harbor Studio automatically. You won’t need to change it again.'),folder:'inbox',reference:'support-3'},
    incoming('openai-1','OpenAI','receipts@openai.example',day,'Your receipt','Your monthly plan has renewed. The receipt is available in your billing history.'),
    incoming('openai-2','ChatGPT','updates@chatgpt.example',35*minute,'Shared project','Your invitation was accepted. Your teammate can now see the project files.')]
}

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
      action:'Confirm attendance at Friday’s review',summary:'Mia wants feedback on the first screen new users see after signing in.',extra:meet+'  ·  Harbor Room',
      suggestions:['Friday at 2 works for me. See you there!','Could we move it to 3 PM? I have a conflict at 2.','I can’t make it this time. Could you send me the notes?']
    },
    {
      id:'claude', from:'Claude', address:'updates@anthropic.example',stamp:'claude',
      subject:'Developer invitation · $50 in Claude API credits',
      action:'$50 in Claude API credits',summary:'No credit card required. Expect a decision within three business days.',
      extra:`Apply by ${until}  ·  Valid for 30 days after approval`,
      text:`Hi ${demoName},\n\nWe’re inviting developers to try our API with $50 in credits. No credit card is required.\n\nApply by ${until}. We’ll email you a decision within three business days. Credits expire 30 days after approval.\n\nThe Claude team\n\nThis invitation is fictional. No real credits are available through this demo.`,
      kind:'offer',time:time-42*minute,folder:'inbox',
    },
    ...subscriptions.map(([stamp,from,subject,text,summary],i):Letter=>({
      id:'news-'+i, from, stamp, address:'news@'+stamp+'.example', subject,summary,
      text:text+'\n\nYou can unsubscribe in your email preferences.\n\n'+from,
      time:time-(76+i*24)*minute, kind:'newsletter',folder:'inbox',
    })),
    {
      id:'more-figma', from:'Figma', address:'news@figma.example', stamp:'figma', kind:'newsletter',
      subject:'A workshop on design systems',summary:'Online workshop on sharing design tokens and components across teams.',text:'Join our online workshop on managing shared components and design tokens across teams.\n\nUnsubscribe · Figma',time:time-5*hour,folder:'inbox',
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
      id:'out1',from:'Me',address:demoAddress,to:'noah@studio.example',subject:'Interview plan',
      text:'Hi Noah,\n\nNext week’s interview plan is ready. Could you take another look at the questions?\n\nThanks!',kind:'read',folder:'sent',time:time-day,read:true
    }
  ]
  return {letters:[...inbox,...exchanges(time)],drafts:[]}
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
  const letters=migrateResults(demo).letters.map(letter=>{
    const l=letter.address==='demo@breeze.example' ? {...letter,address:demoAddress} : letter
    // Keep the old recipient for existing threads and drafts, and leave the saved tool intact.
    if(l.id==='view-seats'&&l.address==='seats@example.org'&&!l.stamp){
      return {...l,...seatInvite,plan:l.plan&&{...l.plan,title:seatInvite.action}}
    }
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
