import {minute,type Inbox,type Letter} from '../model.ts'
import {localPickup} from '../route.ts'
import {seatInvite} from '../seed.ts'
import print from './examples/print.view?raw'
import budget from './examples/budget.view?raw'
import captions from './examples/captions.view?raw'
import pickup from './examples/pickup.view?raw'
import mural from './examples/mural.view?raw'
import stock from './examples/mural-alt.view?raw'
import setlist from './examples/setlist.view?raw'
import seats from './examples/seats.view?raw'

// Only the opt-in demo imports these offline programs. Real mail never matches
// samples by text, sender, ID, subject, category or proposed action.
export function sampleLetters(now=Date.now()):Letter[]{
  const notice='海报已送达西岸驿站。取件码是 XZ-3074。开放时间为 09:00 至 20:00。'
  const parcel=localPickup(notice)!
  const scene=(id:string,age:number,from:string,subject:string,text:string,title:string,summary:string,source:string):Letter=>({
    id:'view-'+id,from,address:id+'@example.org',subject,text,time:now-age*minute,folder:'inbox',
    kind:'action',summary,action:title,plan:{title,action:'reply',detail:'',blocks:[],draft:''},live:{source},
  })
  return [
    scene('print',4,'青岚印务','《沿海公路》画册印刷报价',
      '你好，画册有两种印法。数码印刷每本 28 元，不收制版费。胶印每本 16 元，另收一次性制版费 720 元。\n\n上次说先按 80 本估算。请周五前把最终印量和印法回复给我，方便我安排工期。两种报价都不含运费。',
      '这批画册怎么印更划算？','印厂等你周五前确认印量和印法。先按 80 本算，两份报价都不含运费。',print),
    scene('mural',11,'造物工坊','壁画委托 / 请确定采购量',
      '墙面宽 840 厘米，高 240 厘米。马赛克每片为 30 × 30 厘米，每箱 12 片，只能整箱下单。损耗请按 8% 预留。请回复最后要订多少箱。',
      '计算马赛克采购箱数','根据墙面尺寸和损耗计算需订购的马赛克整箱数量。',mural),
    {id:'view-seats',time:now-13*minute,folder:'inbox',kind:'action',...seatInvite,address:'ning.wang@studio.example',
      plan:{title:seatInvite.action,action:'reply',detail:'',blocks:[],draft:''},live:{source:seats}},
    scene('setlist',16,'南岸音乐社','音乐分享会 · 出场顺序',
      '请给三位嘉宾排一下出场顺序：小蓝演示合成器，小白讲解录音，小北做即兴演出。请排好后回信。',
      '排好三位嘉宾的出场顺序','南岸音乐社在等最终节目单。',setlist),
    {id:'view-parcel',time:now-18*minute,folder:'inbox',kind:'action',from:'西岸驿站',address:'parcel@example.org',
      subject:'包裹到站',text:notice,plan:parcel,action:parcel.title,summary:'海报已到西岸驿站，晚上 8 点关门。'},
    scene('captions',22,'海风放映室','露天放映 · 两句字幕还需要精简',
      '请把第一句对白「树下那个骑车的少年是我」和第二句「那时候没有人知道他会去哪里」各自压到 9 个汉字以内。标点不计入字数。请在确认后回传这两行字幕。',
      '把两句字幕缩到每行 9 个字以内','两句都超长了。修改后就能放进回信，标点不计入字数。',captions),
    scene('pickup',35,'山丘面包房','周六取货 · 预留冷却时间',
      '周六面包需要醒发 45 分钟，烤 22 分钟，出炉后冷却 30 分钟才能装袋。请根据你想要的取货时刻，告诉我最晚几点开始醒发。你上次提到的 16:30 也可以再调整。',
      '定好取货时间，倒推几点开工','面包从醒发到装袋需要 1 小时 37 分钟。店里等你确认周六的安排。',pickup),
    {id:'view-receipt',time:now-54*minute,folder:'inbox',kind:'read',from:'城南艺术中心',address:'venue@example.org',
      subject:'展厅预约已受理',summary:'预约已受理，周三公布结果。',text:'你好，你的展厅预约已经受理，我们会在周三发出结果通知。无需回复。'},
    {id:'view-thanks',time:now-68*minute,folder:'inbox',kind:'read',from:'严溪',address:'xi@example.org',
      subject:'回复：名单',text:'名单收到啦，谢谢！'},
  ]
}

export function sampleInbox():Inbox{return {letters:sampleLetters(),drafts:[]}}
// Only the unmodified, opt-in seating demo runs inside a Today card.
// Edited examples and tools on real mail still open in the reader.
export function inlineExample(letter:Letter,demo:boolean){
  return demo&&letter.id==='view-seats'&&letter.live?.source===seats
}
export const isReplay=(source:string)=>[mural,stock,setlist].includes(source)
export function alternate(source:string){
  if(source===print)return {source:budget,label:'Estimate from a budget' as const}
  if(source===budget)return {source:print,label:'Compare by quantity' as const}
  if(source===mural)return {source:stock,label:'Account for stock' as const}
  if(source===stock)return {source:mural,label:'Show original estimate' as const}
}
