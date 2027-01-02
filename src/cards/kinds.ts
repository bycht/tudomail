import type {SolidName} from '../design/icons.tsx'
import {language,tr,type Message} from '../i18n.ts'
import {doKinds,replyKinds,useKinds,waitKinds,type CardKind} from './spec.ts'

// The badge says what kind of thing it is, its colour says what is wanted:
// blue needs an answer, green is ready to use, orange is done elsewhere, purple is a wait.
const names:Record<CardKind,[Message,SolidName]>={
  rsvp:['Invitation','UserGroup'],slots:['Choose a time','Clock'],moved:['Time changed','ArrowsRightLeft'],approve:['Approval','ClipboardDocumentCheck'],
  form:['Form','Bars3BottomLeft'],seats:['Seats','Squares2X2'],choose:['Pick one','Photo'],files:['Documents','PaperClip'],
  quote:['Quotes','Scale'],report:['Progress','ChartBar'],order:['Running order','ArrowsUpDown'],note:['Added by you','Plus'],
  code:['Code','Key'],parcel:['Pickup','Cube'],flight:['Boarding','Ticket'],ticket:['Ticket','QrCode'],stay:['Stay','Moon'],fetch:['Timed download','ArrowDownTray'],
  bill:['Payment','CreditCard'],sign:['Signature','Pencil'],login:['Sign-in check','ShieldExclamation'],renew:['Price rise','ArrowTrendingUp'],
  exam:['Assessment','AcademicCap'],offer:['Credits','Gift'],backup:['Closing down','ArchiveBox'],news:['Subscription','BookOpen'],
  dates:['Schedule','CalendarDays'],track:['Delivery','Truck'],refund:['Refund','ArrowUturnLeft'],stages:['Application','Briefcase'],
  place:['New place','MapPin'],waiting:['Waiting for a reply','ChatBubbleLeftEllipsis'],
}
export const kindName=(kind:CardKind)=>tr(names[kind][0])
export const kindIcon=(kind:CardKind)=>names[kind][1]
/** What people may type when they look for a kind: Chinese, English, Japanese. */
const also:Partial<Record<CardKind,[string,string,string]>>={
  rsvp:['会议 开会 参加','meeting join','会議 参加'],slots:['会议 开会 时间','meeting time','会議 時間'],moved:['会议 改期 日子','reschedule day','会議 日程変更'],
  approve:['钱 报销 同意','money expense','お金 経費'],form:['登记 问卷','survey register','アンケート 登録'],seats:['票 座位','tickets','チケット 席'],choose:['海报 图片','poster picture','ポスター 画像'],
  files:['文件 证件 上传','file upload id','ファイル 証明書'],quote:['钱 报价','money price','お金 見積もり'],report:['进展','status','進み具合'],order:['先后','ranking','順番'],
  code:['密码 登录','password login','パスワード ログイン'],parcel:['包裹 快递','package','荷物 宅配'],flight:['机票 飞机 火车','plane train','航空券 電車'],ticket:['演出 展览','show event','公演 展示'],
  stay:['酒店 住','hotel room','ホテル 宿泊'],fetch:['文件 照片','files photos','ファイル 写真'],bill:['钱 扣款 账单','money invoice','お金 請求'],sign:['合同 协议','contract agreement','契約'],
  login:['安全 设备','security device','セキュリティ 端末'],renew:['钱 续费','money renewal','お金 更新'],exam:['考试 面试','test interview','試験 面接'],offer:['优惠 试用','trial deal','特典 お試し'],
  backup:['下线 关停','shutdown sunset','終了'],news:['退订 周刊','newsletter unsubscribe','解除 週刊'],dates:['日历 活动','calendar event','カレンダー 予定'],track:['包裹 物流','package shipping','荷物 配送'],
  refund:['钱 退钱','money back','お金 返金'],stages:['面试 工作','interview job','面接 仕事'],place:['地址 换地方','address venue','住所 場所'],waiting:['催 没回','no answer','催促 返事'],
}
export const kindWords=(kind:CardKind)=>(also[kind]?.[language()==='zh-CN'?0:language()==='ja'?2:1]||'').split(' ')
/** Every kind a reader can choose, by what it wants. */
export function kindGroups():{name:string,list:CardKind[]}[]{
  const pick=(list:readonly CardKind[])=>list.filter(k=>k!=='note')
  return [{name:tr('Waits for your answer'),list:pick(replyKinds)},{name:tr('Ready to use'),list:pick(useKinds)},{name:tr('To be done somewhere'),list:pick(doKinds)},{name:tr('Wait and see'),list:pick(waitKinds)}]
}
