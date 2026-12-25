import {analyze} from './parse.ts'
import {minute,type Letter,type Inbox} from './model.ts'
import {checkCard,excerpt} from './prepared.ts'
import {applyPreparation} from './prepareQueue.ts'
import {localDateTime} from './mailActions.ts'

// Offline fixtures exercise the same validator and native UI as the inbox.
// These are not model measurements, user mail or examples in the AI prompt.
export function nativeLetters(now=Date.now()):Letter[]{
  function next(day:number,hour:number){
    const date=new Date(now)
    date.setDate(date.getDate()+7-(date.getDay()+6)%7+(day-1))
    date.setHours(hour,0,0,0)
    return localDateTime(date.getTime())
  }
  function sample(id:string,age:number,from:string,subject:string,text:string,output?:object):Letter{
    const incoming=analyze({subject,text,from,address:id+'@example.org',time:now-age*minute})
    const letter={...incoming,id:'native-'+id}
    if(!output)return letter
    const result=checkCard(output,{...excerpt(letter)!,lang:'zh-CN'})
    if(!('card' in result)||result.live)throw Error('Invalid offline sample '+id)
    return applyPreparation(letter,result)
  }
  return [
    sample('event',2,'周予','周末工作坊 · 入场信息','你好，我们在安排周末的场地和车位。请在周五 16:00 前回复参会人数、到场时间和是否需要停车。现场不收门票。',{
      action:'reply',title:'工作坊入场登记',lead:'周五 16:00 前回复人数、到场时间和停车需求。',primary:0,summary:'主办方要根据人数和停车需求预留场地。',deadline:'周五 16:00 前',replyFields:['参会人数','到场时间','是否需要停车']}),
    sample('quote',8,'青岚印务','画册封面 · 两种打样报价','这次的打样有两种工艺，费用均含快递。哑光覆膜每份 36 元，周三寄出。烫银每份 52 元，周五寄出。请评估预算和出样时间，回复你的建议，也可以告诉我其他做法。',{
      action:'reply',title:'画册封面打样',lead:'覆膜 36 元，周三寄出。烫银 52 元，周五寄出。',primary:0,summary:'两份报价都含快递，工艺会影响寄出时间。',comparison:['哑光覆膜每份 36 元，周三寄出','烫银每份 52 元，周五寄出'],
      tools:[{type:'save',label:'保存报价',text:'哑光覆膜 · 36 元 / 份，周三寄出\n烫银 · 52 元 / 份，周五寄出\n两种报价均含快递。'}]}),
    sample('bill',17,'北岸云','订阅续费扣款失败','本月自动扣款失败，订阅将于周五到期。请到原应用的账单设置中核对付款方式。',{
      action:'review',title:'北岸云续费失败',lead:'订阅周五到期，请到应用内核对付款方式。',primary:0,summary:'续费失败，请在周五到期前核对付款方式。'}),
    sample('visit',25,'林冉','下周工作室开放日安排','周一提交参展名单，周三确认展板尺寸，周五 10:00 现场布展。请按这个进度安排，名单通过工作台提交。',{
      action:'complete',title:'工作室开放日',lead:'周一交名单，周三确认展板，周五 10:00 布展。',primary:1,summary:'参展名单先在工作台提交，之后再确认展板。',timeline:['周一提交参展名单','周三确认展板尺寸','周五 10:00 现场布展'],
      tools:[{type:'calendar',label:'加入日历',text:'工作室开放日 · 现场布展',at:next(5,10)},
        {type:'organize',label:'整理清单',text:'周一在工作台提交名单\n周三确认展板尺寸\n周五 10:00 到场布展'}]}),
    sample('gate',38,'城南艺术中心','取证地点调整','请携带身份证和邀请函，原定北门改为东门。到场报预约编号 CN-1462。',{
      action:'complete',title:'参观证改到东门领取',lead:'请带上身份证和邀请函，现场报预约编号 CN-1462。',primary:1,summary:'领证入口有变，请带齐两份材料。',change:['北门','东门'],checklist:['身份证','邀请函'],reference:'CN-1462',tools:[{type:'remind',label:'提醒我'}]}),
    sample('slot',47,'沈言','评审时间确认','周二上午或周四下午，请选一个时间回复。评审在线上举行。',{
      action:'reply',title:'线上评审时间',lead:'周二上午或周四下午，回复一个方便的时间。',primary:0,summary:'两场线上评审只需参加一场。',choices:['周二上午','周四下午'],draft:'我可以参加{choice}的评审，谢谢。'}),
    sample('pickup',56,'西岸驿站','海报已到店','海报已送达。取件码为 XZ-3074。门店晚上八点关门。'),
    sample('access',59,'云端笔记','应用访问权限更新','某个应用对你账户的访问权限已更新。如果你已批准此次访问，则无需采取任何操作。如果你未批准，请前往账户设置查看应用权限。',{
      action:'none',title:'',summary:'若并非本人授权，请到账户设置核对。'}),
    sample('receipt',66,'城市影像展','投稿已受理','投稿已受理，结果将于下周三公布，无需回复。',{action:'none',title:'',summary:'投稿受理成功，下周三可查看结果。',
      tools:[{type:'track',label:'跟进结果',at:next(3,10)},
        {type:'draft',label:'起草询问',text:'您好，想请问我的投稿是否已有评审结果？谢谢。'}]}),
    sample('thanks',75,'林冉','回复：展板尺寸','收到，谢谢！'),
  ]
}

export function nativeInbox():Inbox{return {letters:nativeLetters(),drafts:[]}}
