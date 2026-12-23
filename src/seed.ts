import { day, hour, minute, dateLabel, complete } from './model.ts'
import type { Inbox, Letter, Stamp } from './model.ts'

export const demoName='小满'

const subscriptions: [Stamp,string,string,string][] = [
  ['figma','Figma','本周设计工具更新','尝试新的组件属性和团队设计库管理功能，看看本周值得探索的五个社区文件。'],
  ['notion','Notion','让每周计划更简单','用一个日历视图整理项目、会议和个人事项。我们挑选了几份可以直接使用的模板。'],
  ['linear','Linear','产品简报 · 计划与进展','本月简报涵盖新的项目视图、进度汇总和自动化规则。'],
  ['dribbble','Dribbble','本周精选的 12 个作品','这一期的灵感来自新一代独立设计师，作品涵盖字体、插画与声音交互。'],
  ['producthunt','Product Hunt','今天值得试用的独立产品','一款全新的笔记工具、三款开发者工具，以及一场与独立开发者的对话。'],
  ['medium','Medium','你的每周阅读推荐','这周，我们为你选了几个关于产品、技术与设计的长篇故事。'],
  ['substack','Substack','本月创作者来信','来自你感兴趣的话题的最新文章已经整理好了。'],
]

export function demoInbox(time = Date.now()): Inbox {
  const friday = new Date(time)
  friday.setHours(14,0,0,0)
  friday.setDate(friday.getDate()+((5-friday.getDay()+7)%7 || 7))
  const meet = dateLabel(+friday) + '（周五）14:00–15:00'
  const until = dateLabel(time+day*7)
  const inbox: Letter[] = [
    {
      id:'github', from:'GitHub', address:'noreply@github.example', subject:'GitHub 登录验证码',
      text:'您好，\n\n你的本次登录验证码为 086429，有效期为 10 分钟。\n\n请勿分享验证码。如果这次登录不是由你发起的，可以忽略这封邮件。\n\nGitHub · 示例邮件',
      stamp:'github',kind:'otp',code:'086429',time:time-12_000,expires:time+588_000,folder:'inbox'
    },
    {
      id:'jia', from:'胡佳佳', address:'jiajia@studio.example', subject:'周五的产品评审，想请你参加',
      text:`${demoName}，你好！\n\n我们把新版首页的产品评审定在了${meet}，地点是 3 楼海鸥会议室。\n\n这次主要想和你过一遍新用户的首次使用流程，尤其是登录之后的引导。你有时间参加吗？如果时间不方便，也可以告诉我其他合适的时段。\n\n谢谢！\n佳佳`,
      kind:'reply',time:time-12*minute,stamp:'jia',folder:'inbox',
      action:'周五下午的产品评审，你能参加吗？',extra:meet+'  ·  海鸥会议室',
      suggestions:['周五下午可以，我会准时参加。','那个时间有些冲突，可以改到下午三点吗？','这次我没法参加，麻烦会后把纪要发我一份，谢谢！']
    },
    {
      id:'claude', from:'Claude', address:'updates@anthropic.example',stamp:'claude',
      subject:'开发者邀请 · 申请 50 美元 Claude API 试用额度',
      action:'要申请 50 美元的 Claude API 试用额度吗？',
      extra:`${until}前可申请，获批后 30 天内有效。`,
      text:`你好，${demoName}！\n\n我们邀请你参加开发者体验计划。符合条件的个人开发者可以申请 50 美元的 Claude API 试用额度，无需绑定信用卡。\n\n请在${until}前提交申请。审核结果将在 3 个工作日内通过邮件通知，额度自获批日起 30 天内有效。\n\nClaude 团队\n\n这是一封演示邮件，活动和额度均为虚构。`,
      kind:'offer',time:time-42*minute,folder:'inbox',
    },
    ...subscriptions.map(([stamp,from,subject,text],i):Letter=>({
      id:'news-'+i, from, stamp, address:'news@'+stamp+'.example', subject,
      text:text+'\n\n如果不想继续收到这份订阅，可以在邮件偏好中取消订阅。\n\n'+from,
      time:time-(76+i*24)*minute, kind:'newsletter',folder:'inbox',
    })),
    {
      id:'more-figma', from:'Figma', address:'news@figma.example', stamp:'figma', kind:'newsletter',
      subject:'Figma 线上工作坊开放报名',text:'本周的主题是如何管理团队设计系统。欢迎加入。\n\n取消订阅 · Figma',time:time-5*hour,folder:'inbox',
    },
    {
      id:'lin', from:'林越', address:'yue@studio.example', subject:'新一期用户访谈提纲',
      action:'明天上午前，能帮忙看一下访谈提纲吗？',extra:'重点看第三部分的开放式问题。',
      text:demoName+'，明天上午前，能帮忙看一下访谈提纲吗？\n\n第三部分是开放式问题。我想把「你喜欢这个功能吗」改成「上一次你打开它的时候做了什么」，你觉得怎么样？\n\n林越',
      kind:'reply',time:time-3*hour,folder:'inbox',later:time+2*hour,read:true,star:true
    },
    {
      id:'deploy', from:'Vercel',address:'deploy@vercel.example',subject:'部署完成 · 工作室主页',stamp:'vercel',kind:'read',folder:'inbox',
      text:'主页的最新版本已经完成部署。所有构建和检查项目均已通过。',time:time-3.5*hour
    },
    {
      id:'train', from:'青岛旅行计划', address:'booking@trip.example',subject:'海边周末 · 行程确认单',
      text:'你预订的青岛周末城市漫步已确认。\n\n周六上午 9:30 在栈桥北侧集合。沿海边步行至小鱼山，中途会参观两座老建筑。请穿舒适的鞋。',kind:'read',star:true,read:true,time:time-6*hour,folder:'inbox'
    },
    {
      id:'file-link',from:'陈雨',address:'rain@studio.example',subject:'已更新演示材料',action:'需要我再发一份演示材料吗？',
      text:'新的演示材料已上传共享盘，你看看需要我再发一份吗？',kind:'reply',folder:'inbox',time:time-7*hour,
      ...complete('无需回复',time-6*hour)
    },
    {
      id:'rc',from:'Raycast',stamp:'raycast',address:'beta@raycast.example',subject:'参加内测',action:'申请加入新版内测？',
      text:'提交内测申请后，我们会通过邮件通知你审核结果。',kind:'offer',folder:'inbox',time:time-day,
      ...complete('已提交申请',time-9*hour)
    },
    {
      id:'old1',from:'Apple',stamp:'apple',address:'receipt@apple.example',subject:'你的收据已开具',
      text:'你的订阅已续费。这是本月的收据副本。',kind:'read',folder:'archive',time:time-2*day,read:true
    },
    {
      id:'out1',from:'我',address:'demo@breeze.example',to:'yue@studio.example',subject:'访谈计划',
      text:'林越，你好！\n\n下周的访谈计划已经整理好了，麻烦你把问题清单再过一遍。\n\n谢谢。',kind:'read',folder:'sent',time:time-day,read:true
    }
  ]
  return {letters:inbox,drafts:[]}
}

// Older installs saved both the default greeting and the example mail bodies.
// Derive the former default only from built-in messages, never from a user's
// imported inbox. Preserve custom names, drafts, dates and action state.
const greetings=new Map<string,RegExp>([
  ['jia', /^([^，\n]{1,8})，你好！/],
  ['claude', /^你好，([^！\n]{1,8})！/],
  ['lin', /^([^，\n]{1,8})，明天上午前/],
])
export function refreshDemoProfile(name:string, demo:Inbox) {
  let useDefault=!name
  const letters=demo.letters.map(l=>{
    const previous=greetings.get(l.id)?.exec(l.text)?.[1]
    if (!previous || previous===demoName) return l
    if (previous===name) useDefault=true
    return {...l,text:l.text.replace(previous,demoName)}
  })
  return {name:useDefault?demoName:name,demo:{...demo,letters}}
}
