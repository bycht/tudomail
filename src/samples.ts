import { language, translate, type Language } from './i18n.ts'
import { dateLabel, day, minute, type Inbox, type Letter } from './model.ts'
import { demoAddress, demoName } from './seed.ts'

type Translation = Pick<Letter,'subject'|'text'|'action'|'extra'|'suggestions'|'summary'>
type Sample = readonly [subject:string,body:string,summary:string]
const chinese:Sample[]=[
  ['设计社区的五个灵感','本周社区文件演示了如何用一个变量切换浅色与深色模式，省去逐屏复制的步骤。共五个示例，可以直接改成自己的版本。','用一个变量切换深浅模式，不用复制页面。附 5 个可编辑示例。'],
  ['更轻松地规划一周','这周的模板把项目截止日期、会议和个人计划放进同一份日历。按团队筛选，就能看到周五前要完成的事。','新模板把会议和截止日排在同一张日历上，可按团队筛出本周到期的任务。'],
  ['团队产品更新','新周报会列出延期项目，标出还没有负责人的任务。你可以设定每周五下午自动收到这份报告。','周报会标出延期项目和无人认领的任务，可设为每周五自动发送。'],
  ['值得细看的 12 个设计','本周精选 12 件新作。一支地铁导视团队分享了他们在小字号下区分 0 和 O 的做法。他们给数字 0 加了一条斜线，还把字母 O 画得更圆。','地铁站牌如何区分 0 和 O？设计师给 0 加斜线，把 O 画得更圆。'],
  ['今天值得试试的三款工具','我们采访了三款工具的创作者。一款离线笔记能把录音和笔记同步保存，点一句笔记就能回放当时的录音。两款开发工具分别用来比较接口响应和查找重复请求。','离线笔记支持点一句回听对应录音。另两款工具能对比接口响应、定位重复请求。'],
  ['本周阅读清单','本周的三篇文章讨论了产品、工程和设计。产品团队分享了他们如何改版注册流程。允许用户先试用、保存时再注册后，首次创建项目的比例从 32% 升到 41%。','一个团队把注册推迟到首次保存时，新用户创建项目的比例从 32% 升到 41%。'],
  ['本月新声音','本月对谈邀请了两位独立作者。他们都把长篇周报拆成了周三的短评和周末的深度文章，周三只写一件事。文末附上了各自使用的选题表。','两位作者把周报拆成周三短评和周末长文，附上各自的选题表。'],
]
const japanese:Sample[]=[
  ['デザインコミュニティから届いた 5 つのアイデア','画面を複製せず、一つの変数でライト・ダークの表示を切り替える方法を、編集可能な 5 つの例で紹介します。','変数一つで配色を切り替え、画面の複製を省く方法。編集できる作例が 5 点あります。'],
  ['一週間の予定をもっと手軽に','プロジェクトの締め切りや会議、個人の予定を一か所で管理できます。チームで絞り込むと、金曜までのタスクが表示されます。','会議と締め切りを一つのカレンダーに集約。今週のタスクをチーム別に確認できます。'],
  ['チーム向けの新機能','新しい週報には遅れているプロジェクトと担当者が未定のタスクが表示されます。毎週金曜の午後に配信できます。','遅延や担当者未定のタスクをまとめた週報を、毎週金曜に自動配信できます。'],
  ['じっくり見たい 12 のデザイン','新作 12 点を紹介します。地下鉄の案内表示では、小さな文字でも区別できるよう、数字の 0 に斜線を入れ、英字の O は丸くデザインしました。','地下鉄の案内表示で 0 と O を見分ける工夫。0 に斜線を入れ、O は丸くしています。'],
  ['今日試したい 3 つのツール','オフラインで使えるメモアプリでは、文章をタップするとその時の録音を再生できます。ほかの 2 つは、API の応答を比較するツールと重複リクエストを探すツールです。','メモをタップして該当部分の録音を再生。API の応答比較や重複リクエスト検出のツールも紹介。'],
  ['今週のおすすめ記事','今週は 3 本の記事を選びました。あるチームでは初回の保存まで登録を待てるようにしたところ、新規ユーザーがプロジェクトを作成する割合が 32% から 41% に上がりました。','登録を初回保存時に移したチームで、新規ユーザーのプロジェクト作成率が 32% から 41% に上昇。'],
  ['今月の新しい声','独立して活動する作家 2 人が週報を水曜の短評と週末の長文に分けた経緯を語ります。記事の最後にそれぞれの企画表を載せました。','作家 2 人が週報を水曜の短評と週末の長文に分けた経緯を紹介。企画表も掲載。'],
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
        action:pick('确认能否参加周五的首页评审','金曜日のプロダクトレビューへの出欠を返信'),
        summary:pick('Mia 邀你参加评审，重点看新用户首次登录的体验。','Mia から初回ログイン体験のレビューへの招待です。'),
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
        action:pick('Claude API 开放 50 美元试用额度','Claude API のお試しクレジット 50 ドル分'),
        summary:pick('无需信用卡，申请后 3 个工作日内通知结果。','カード不要。申請から 3 営業日以内に結果が届きます。'),
        extra:pick(`申请截止至 ${date} · 获批后 30 天内有效`,`申請期限 ${date} · 承認後 30 日間有効`),
        text:pick(`${name}，你好！\n\n我们邀请开发者试用 API，提供 50 美元额度，无需信用卡。\n\n请在 ${date} 前申请。我们将在三个工作日内通过邮件通知结果。额度在获批后 30 天内有效。\n\nClaude 团队\n\n这是一封虚构的邀请，演示中无法领取真实额度。`,
          `${name} さん\n\n開発者向けに、API をお試しいただける 50 ドル分のクレジットをご用意しました。クレジットカードは不要です。\n\n${date}までに申請してください。3 営業日以内にメールで結果をお知らせします。クレジットは承認後 30 日間有効です。\n\nClaude チーム\n\nこれは架空のご案内です。デモで実際のクレジットは付与されません。`),
      }
    }
    case 'mia-1':case 'mia-2':case 'mia-3':{
      const conversation=[
        pick('两个首页方案我都放到白板上了。你觉得新用户会卡在哪一步？','ホーム画面の案を 2 つ置きました。初めての人はどこで迷うと思いますか？'),
        pick('一上来要做的选择太多了。先给一个明确的下一步，剩下的让用户慢慢探索吧。','最初に選択肢が多すぎます。次の一歩だけ見せて、あとは自由に試せるとよさそうです。'),
        pick('有道理，我再改一版。周五我们一起看。','なるほど。もう一案作って、金曜日に一緒に見ましょう。')]
      return {subject:(l.id==='mia-1'?'':'Re: ')+pick('首次登录体验','初回ログイン'),text:conversation[Number(l.id.at(-1))-1]}
    }
    case 'support-1':case 'support-2':case 'support-3':case 'support-4':{
      const conversation=[
        pick('可以在发票上加上工作室名称。请问抬头怎么写？','請求書にスタジオ名を追加できます。宛名を教えてください。'),
        pick('麻烦写 Harbor Studio。上个月的发票也能一起改吗？','Harbor Studio でお願いします。先月分も変更できますか？'),
        pick('新发票收到了，谢谢！下个月会沿用这个抬头吗？','請求書を確認しました。来月もこの宛名が使われますか？'),
        pick('会的，后续发票都会自动使用 Harbor Studio，无需再次设置。','はい。今後も自動的に Harbor Studio となります。再設定は不要です。')]
      return {subject:(l.id==='support-1'?'':'Re: ')+pick('修改发票抬头','請求書の宛名変更'),text:conversation[Number(l.id.at(-1))-1]}
    }
    case 'billing-1':return {subject:pick('发票已更新','請求書の更新'),text:pick('已为 Harbor Studio 重新开具发票，可在工作区设置的「账单」中下载。','Harbor Studio 宛に再発行しました。ワークスペース設定の「請求」からダウンロードできます。')}
    case 'openai-1':return {subject:pick('订阅收据','領収書'),text:pick('月度套餐已续费，可在账单记录中查看收据。','月額プランを更新しました。請求履歴から領収書を確認できます。')}
    case 'openai-2':return {subject:pick('项目共享','プロジェクトの共有'),text:pick('队友已接受邀请，现在可以查看项目文件。','チームメンバーが招待を承諾し、ファイルを閲覧できるようになりました。')}
    case 'more-figma':return {
      summary:pick('线上工作坊会演示跨团队共享组件和设计变量的方法。','チーム間でコンポーネントとデザイントークンを共有するオンライン講座。'),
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
    const [subject,body,summary]=(ja?japanese:chinese)[Number(l.id.slice(-1))]
    return {subject,summary,text:body+'\n\n'+pick('可在邮件偏好设置中退订。','メール設定から購読を解除できます。')+'\n\n'+l.from}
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
    const sent=l.address===demoAddress
    if(!patch&&!sent)return l
    const copy={...l,...patch}
    if(sent)copy.from=translate(lang,'Me')
    if(sent&&l.subject==='(No subject)')copy.subject=translate(lang,'(No subject)')
    if(l.kind==='read'&&l.reviewed==='manual'){copy.action=undefined;copy.extra=undefined}
    return copy
  })
  return {...box,letters}
}
