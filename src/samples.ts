import { language, translate, type Language } from './i18n.ts'
import { dateLabel, day, minute, type Inbox, type Letter } from './model.ts'
import { demoName } from './seed.ts'

type Translation = Pick<Letter,'subject'|'text'|'action'|'extra'|'suggestions'>
type Sample = readonly [subject:string,body:string]
const chinese:Sample[]=[
  ['设计社区的五个灵感','本周的社区文件展示了组件属性、共享库和变量的新用法。'],
  ['更轻松地规划一周','试试这些日历，把项目、会议和个人计划放在一起。'],
  ['团队产品更新','看看新的项目视图、进度报告和自动化工作流程。'],
  ['值得细看的 12 个设计','本周，独立设计师分享了字体、插画和声音设计的新作品。'],
  ['今天值得试试的三款工具','我们采访了一款新笔记应用和两款开发工具背后的创作者。'],
  ['本周阅读清单','给自己留点时间，读三篇关于产品、工程和设计的文章。'],
  ['本月新声音','看看你关注的作者最近发表的文章和对谈。'],
]
const japanese:Sample[]=[
  ['デザインコミュニティから届いた 5 つのアイデア','今週の公開ファイルから、コンポーネントのプロパティや共有ライブラリ、変数の新しい活用法をご紹介します。'],
  ['一週間の予定をもっと手軽に','プロジェクトや会議、個人の予定を一か所で管理できるカレンダーをお試しください。'],
  ['チーム向けの新機能','新しいプロジェクトビューや進捗レポート、ワークフローの自動化についてお知らせします。'],
  ['じっくり見たい 12 のデザイン','今週は独立系デザイナーによる書体、イラスト、サウンドの新作を紹介します。'],
  ['今日試したい 3 つのツール','新しいメモアプリと 2 つの開発ツールの作り手に話を聞きました。'],
  ['今週のおすすめ記事','プロダクト、エンジニアリング、デザインに関する 3 本の記事を選びました。'],
  ['今月の新しい声','フォロー中の作家が公開した新しいエッセイと対談をお楽しみください。'],
]

// Only built-in fixtures get localized copy. The source inbox and user drafts never change.
function fixture(l:Letter,lang:'ja'|'zh-CN'):Translation|undefined {
  const ja=lang==='ja'
  const name=demoName
  const pick=(zh:string,jp:string)=>ja?jp:zh
  switch(l.id){
    case 'github':return {
      subject:pick('你的 GitHub 登录验证码','GitHub のログインコード'),
      text:pick(`你的登录验证码是 ${l.code}，10 分钟内有效。\n\n请勿向他人透露验证码。如果你没有尝试登录，可以忽略这封邮件。\n\nGitHub · 示例邮件`,
        `ログインコードは ${l.code} です。有効期限は 10 分です。\n\nコードは他の人に教えないでください。ログインに心当たりがない場合は、このメールを無視してください。\n\nGitHub · サンプルメール`),
    }
    case 'jia':{
      const friday=new Date(l.time+12*minute)
      friday.setDate(friday.getDate()+((5-friday.getDay()+7)%7||7))
      const date=dateLabel(+friday,lang)
      return {
        subject:pick('周五的产品评审会','金曜日のプロダクトレビュー'),
        action:pick('周五的产品评审会，你能参加吗？','金曜日のプロダクトレビューに参加できますか？'),
        extra:pick(`${date} 周五 · 14:00–15:00 · 海港会议室`,`${date}（金） · 14:00–15:00 · ハーバー会議室`),
        text:pick(`${name}，你好！\n\n我们打算在 ${date}（周五）下午 2 点到 3 点，在海港会议室评审新版首页。\n\n想听听你对新用户首次登录体验的看法。你能参加吗？如果其他时间更合适，也请告诉我。\n\n谢谢！\nMia`,
          `${name} さん\n\n${date}（金）の 14 時から 15 時まで、ハーバー会議室で新しいホーム画面のレビューを行います。\n\n初めてログインしたときに表示される内容について、ぜひご意見を伺いたいです。ご参加いただけますか？別の時間のほうがよければお知らせください。\n\nよろしくお願いします。\nMia`),
        suggestions:ja?['金曜日の 14 時で大丈夫です。当日よろしくお願いします。','14 時は予定があるため、15 時に変更できますか？','今回は参加できません。あとで議事録を送っていただけますか？']:
          ['周五下午 2 点没问题，到时见！','我下午 2 点有其他安排，可以改到 3 点吗？','这次无法参加，可以把会议纪要发给我吗？'],
      }
    }
    case 'claude':{
      const date=dateLabel(l.time+42*minute+7*day,lang)
      return {
        subject:pick('开发者邀请 · 50 美元 Claude API 额度','開発者向けのご案内 · Claude API クレジット 50 ドル分'),
        action:pick('申请 50 美元的 Claude API 额度吗？','Claude API のクレジット 50 ドル分を申請しますか？'),
        extra:pick(`申请截止至 ${date} · 获批后 30 天内有效`,`申請期限 ${date} · 承認後 30 日間有効`),
        text:pick(`${name}，你好！\n\n我们邀请开发者试用 API，提供 50 美元额度，无需信用卡。\n\n请在 ${date} 前申请。我们将在三个工作日内通过邮件通知结果。额度在获批后 30 天内有效。\n\nClaude 团队\n\n这是一封虚构的邀请，演示中无法领取真实额度。`,
          `${name} さん\n\n開発者向けに、API をお試しいただける 50 ドル分のクレジットをご用意しました。クレジットカードは不要です。\n\n${date}までに申請してください。3 営業日以内にメールで結果をお知らせします。クレジットは承認後 30 日間有効です。\n\nClaude チーム\n\nこれは架空のご案内です。デモで実際のクレジットは付与されません。`),
      }
    }
    case 'more-figma':return {
      subject:pick('设计系统工作坊','デザインシステムのワークショップ'),
      text:pick('欢迎参加线上工作坊，学习如何跨团队管理共享组件和设计变量。\n\n退订 · Figma','チーム間で共有コンポーネントとデザイントークンを管理する方法を学ぶオンライン講座です。\n\n購読解除 · Figma'),
    }
    case 'lin':return {
      subject:pick('下周的访谈提纲','来週のインタビューガイド'),
      action:pick('明天上午前能帮忙看看访谈提纲吗？','明日の午前中までにインタビューガイドを確認できますか？'),
      extra:pick('请重点看一下第三部分的开放式问题。','第 3 部の自由回答形式の質問を確認してください。'),
      text:pick(`${name}，你好！\n\n明天上午前能帮忙看看访谈提纲吗？\n\n在第三部分，我想问用户上一次打开应用时做了什么。你觉得这比直接问他们是否喜欢这个功能更有用吗？\n\nNoah`,
        `${name} さん\n\n明日の午前中までにインタビューガイドを確認してもらえますか？\n\n第 3 部では、最後にアプリを開いたときに何をしたかを聞こうと思います。機能が好きかどうかを聞くよりも、多くのことが分かると思いますか？\n\nNoah`),
    }
    case 'deploy':return {subject:pick('部署完成 · 工作室主页','デプロイ完了 · スタジオのホーム画面'),text:pick('新版主页已上线，所有构建和检查均已通过。','新しいホーム画面を公開しました。ビルドとチェックはすべて成功しました。')}
    case 'train':return {subject:pick('周末徒步预约已确认','週末のウォーキングツアー予約完了'),text:pick('你已预约海岸徒步之旅。\n\n周六上午 9:30 在码头北端集合。我们将沿海岸走到灯塔，途中参观两座历史建筑。请穿舒适的鞋子。','海辺のウォーキングツアーのご予約を承りました。\n\n土曜日の午前 9 時 30 分に桟橋の北端にお集まりください。海岸沿いを灯台まで歩き、途中で歴史ある邸宅を 2 軒訪ねます。歩きやすい靴でお越しください。')}
    case 'file-link':return {subject:pick('演示文稿已更新','スライドを更新しました'),action:pick('需要再发一份演示文稿给你吗？','スライドをもう一度お送りしましょうか？'),text:pick('新版演示文稿已放在共享云盘。需要发一份给你吗？','新しいスライドを共有ドライブに保存しました。コピーをお送りしましょうか？')}
    case 'rc':return {subject:pick('抢先体验','先行アクセス'),action:pick('要加入内测吗？','クローズドベータに参加しますか？'),text:pick('欢迎申请试用新版本，我们将通过邮件通知结果。','新バージョンのテストにご応募ください。結果はメールでお知らせします。')}
    case 'old1':return {subject:pick('来自 Apple 的收据','Apple からの領収書'),text:pick('你的订阅已续费。这是本月的收据。','サブスクリプションが更新されました。今月の領収書をお送りします。')}
    case 'out1':return {subject:pick('访谈计划','インタビュー計画'),text:pick('Noah，你好！\n\n下周的访谈计划已经准备好了，能再帮忙检查一下问题吗？\n\n谢谢！','Noah さん\n\n来週のインタビュー計画ができました。質問をもう一度確認していただけますか？\n\nよろしくお願いします。')}
  }
  if(/^news-[0-6]$/.test(l.id)){
    const [subject,body]=(ja?japanese:chinese)[Number(l.id.slice(-1))]
    return {subject,text:body+'\n\n'+pick('可在邮件偏好设置中退订。','メール設定から購読を解除できます。')+'\n\n'+l.from}
  }
}

export function senderLabel(l:Letter,lang=language()){
  return l.fallbackSender&&l.from==='Pasted message'?translate(lang,'Pasted message'):l.from
}

export function localizedInbox(box:Inbox,demo:boolean,lang:Language):Inbox {
  if(lang==='en')return box
  const letters=box.letters.map(l=>{
    if(!demo){
      const from=senderLabel(l,lang)
      return from===l.from?l:{...l,from}
    }
    const patch=fixture(l,lang)
    const sent=l.address==='demo@breeze.example'
    if(!patch&&!sent)return l
    const copy={...l,...patch}
    if(sent)copy.from=translate(lang,'Me')
    if(sent&&l.subject==='(No subject)')copy.subject=translate(lang,'(No subject)')
    if(l.kind==='read'&&l.reviewed==='manual'){copy.action=undefined;copy.extra=undefined}
    return copy
  })
  return {...box,letters}
}
