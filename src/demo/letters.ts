import type {Language} from '../i18n.ts'
import type {Letter} from '../model.ts'
import type {CardSpec} from '../cards/spec.ts'

// A made-up Monday afternoon, 4 January 2027. Every line exists in three languages,
// in this order: Chinese, English, Japanese. ‹…› marks what is worth a highlight.
type Text=[string,string,string]
const column:Record<Language,number>={'zh-CN':0,en:1,ja:2}
/** Local time in January, or in December of the year before for days below 1. */
const at=(day:number,hour=0,minute=0)=>+new Date(2027,0,day,hour,minute)
export const demoAddress='demo@tako.example'
const people=['mia@studio.example','lin@studio.example','shen@studio.example','ning.wang@studio.example','event@workshop.example',demoAddress]
export const strip=(text:string)=>text.replace(/[‹›]/g,'')
const marked=(text:string)=>[...text.matchAll(/‹([^›]+)›/g)].map(m=>m[1])

type Extra=Partial<Omit<Letter,'from'|'subject'|'text'|'summary'|'topic'|'topicLine'>>&{title?:Text,spec?:CardSpec,brief?:Text,topic?:Text,topicLine?:Text,
  /** What was really written. Readers of English get the Japanese version, so that there is something to translate. */
  source?:{subject:string,text:string}}
export function sampleLetters(lang:Language):Letter[]{
  const t=<X,>(text:[X,X,X])=>text[column[lang]]
  function mail(id:string,time:number,from:Text|string,address:string,subject:Text,text:Text,{title,spec,brief,source,topic,topicLine,...rest}:Extra={}):Letter{
    const words=t(text),foreign=source&&(lang==='en'?{subject:subject[2],text:text[2]}:source),wrote=lang==='en'?'ja':'en'
    const body=foreign?.text??words,marks=marked(body),files=rest.files
    return {id,time,from:typeof from==='string'?from:t(from),address,subject:foreign?.subject??t(subject),text:strip(body),kind:spec?'action':'read',folder:'inbox',...(people.includes(address)?{}:{company:true}),
      ...(brief?{summary:t(brief)}:{}),...(topic?{topic:t(topic)}:{}),...(topicLine?{topicLine:t(topicLine)}:{}),
      ...(marks.length||foreign?{marks:foreign?[...marks,...marked(words)]:marks}:{}),
      ...(foreign&&rest.folder==='sent'?{authored:{text:strip(words),language:lang},translation:{target:lang,source:wrote,pairs:[[foreign.subject,t(subject)]] as [string,string][]}}:foreign?{translation:{target:lang,source:wrote,pairs:[[strip(foreign.text),strip(words)],[foreign.subject,t(subject)]] as [string,string][]}}:{}),
      ...(files?{fileSizes:files.map((name,i)=>/png|jpg/.test(name)?1_258_291+i*104_857:184_320+i*65_536)}:{}),
      ...(spec?{plan:{action:'review' as const,title:title?t(title):t(subject),detail:'',draft:'',blocks:[],spec}}:{}),...rest}
  }
  const say=(label:Text,text:Text,original?:string)=>({label:t(label),text:t(text),...(original?{original:lang==='en'?text[2]:original}:{})})
  const lin:Text=['林冉','Lin Ran','林冉'],shen:Text=['沈言','Shen Yan','沈言'],ning:Text=['王宁','Wang Ning','王寧'],zhou:Text=['周予','Zhou Yu','周予']
  const print:Text=['青岚印务','Qinglan Print','青嵐印刷'],tech:Text=['远山科技','Yuanshan Tech','遠山テック'],claude:Text=['Claude 客服','Claude Support','Claude サポート']
  const open:Text=['开放日','Open studio','オープンスタジオ'],bills:Text=['账号和账单','Accounts and bills','アカウントと請求'],review:Text=['首页评审','Home page review','トップページのレビュー']
  const book:Text=['画册','The photo book','写真集'],tokyo:Text=['东京','Tokyo','東京'],chair:Text=['椅子退款','Chair refund','椅子の返金'],job:Text=['产品经理面试','PM interview','PM 職の面接']
  const yuan=t(['元','¥','元']),again=t(['再改','Rework','直してもらう'])
  return [
    mail('code',at(4,14,19),'GitHub','noreply@github.example',['你的 GitHub 登录验证码','Your GitHub sign-in code','GitHub のログイン用コード'],
      ['你的登录验证码是 ‹086429›，‹10 分钟内有效›。\n\n请勿向他人透露验证码。如果你没有尝试登录，可以忽略这封邮件。\n\nGitHub',
        'Your sign-in code is ‹086429›. It is ‹valid for 10 minutes›.\n\nDon’t share it with anyone. If you didn’t try to sign in, you can ignore this email.\n\nGitHub',
        'ログイン用コードは ‹086429› です。‹10 分間有効›です。\n\nコードは誰にも教えないでください。心当たりがなければ、このメールは無視してかまいません。\n\nGitHub'],
      {kind:'otp',code:'086429',expires:at(4,14,29),topic:bills,brief:['验证码 086429，10 分钟内有效','Code 086429, valid for 10 minutes','コード 086429、10 分間有効']}),
    mail('support4',at(4,14,19),claude,'support@claude.example',['回复：修改发票抬头','Re: Change the name on my invoice','Re: 請求書の宛名変更'],
      ['会的，后续发票都会自动使用 Harbor Studio，无需再次设置。','Yes, every invoice from now on will use Harbor Studio. Nothing else to set up.','はい、今後の請求書はすべて自動で Harbor Studio 宛てになります。再設定は不要です。'],
      {read:true,topic:bills,reference:'s2',replyTargets:['<s2@tako.example>'],topicLine:['发票抬头改好了，云服务续费还没扣成','The invoice name is fixed, the cloud renewal has not gone through','請求書の宛名は変更済み、クラウドの更新料は引き落とし前'],
        brief:['后续发票都用 Harbor Studio，不用再设置','Future invoices use Harbor Studio, nothing else to set up','今後の請求書は Harbor Studio 宛て、再設定は不要']}),
    mail('mia',at(4,14,8),'Mia Chen','mia@studio.example',['周五的产品评审会','Friday’s product review','金曜日のプロダクトレビュー'],
      ['Alex，你好，\n\n我们打算在 ‹1月8日（周五）14:00 到 15:00›，在‹海港会议室›评审新版首页。\n\n想听听你对新用户首次登录体验的看法。‹你能参加吗？›如果其他时间更合适，也请告诉我。\n\n谢谢！\nMia',
        'Hi Alex,\n\nWe’re meeting in the ‹Harbor Room› on ‹Friday, Jan 8, from 2 to 3 PM› for a review of the new home page.\n\nI’d love your take on what people see right after they sign in for the first time. ‹Can you join us?› If another time works better, let me know.\n\nThanks,\nMia',
        'Alex さん、こんにちは。\n\n‹1月8日（金）14:00〜15:00›、‹ハーバー会議室›で新しいトップページのレビューをします。\n\n初めてログインした人に何が見えるか、意見を聞かせてください。‹参加できますか？›別の時間がよければ教えてください。\n\nありがとう。\nMia'],
      {source:{subject:'Friday’s product review',text:'Hi Alex,\n\nWe’re meeting in the ‹Harbor Room› on ‹Friday, Jan 8, from 2 to 3 PM› for a review of the new home page.\n\nI’d love your take on what people see right after they sign in for the first time. ‹Can you join us?› If another time works better, let me know.\n\nThanks,\nMia'},
        topic:review,topicLine:['周五 14:00 评审，线上那场还没挑','Review on Friday at 2 PM, the online one is still open','金曜 14:00 にレビュー、オンラインの回は未定'],
        brief:['1月8日 14:00 在海港会议室评审新版首页','Review of the new home page on Jan 8, 2 PM, Harbor Room','1月8日 14:00 ハーバー会議室で新トップページのレビュー'],
        title:['首页评审','Home page review','トップページのレビュー'],spec:{kind:'rsvp',start:'2027-01-08T14:00',end:'2027-01-08T15:00',place:t(['海港会议室','Harbor Room','ハーバー会議室']),
          answers:[say(['参加','Join','参加する'],['周五下午 2 点没问题，到时见！','Friday at 2 works for me. See you there!','金曜 14 時で大丈夫です。当日お会いしましょう。'],'Friday at 2 works for me. See you there!'),
            say(['改期','New time','時間変更'],['周五下午 2 点我有安排，能换个时间吗？','I’m busy at 2 on Friday. Could we find another time?','金曜 14 時は予定があります。別の時間にできますか？'],'I’m busy at 2 on Friday. Could we find another time?'),
            say(['不去','Decline','欠席する'],['这次无法参加，可以把会议纪要发给我吗？','I can’t make it this time. Could you send me the notes?','今回は参加できません。議事録を送ってもらえますか？'],'I can’t make it this time. Could you send me the notes?')],
          template:t(['周五下午 2 点我有安排，改到{choice}可以吗？','Could we move it to {choice}? I’m busy at 2.','金曜 14 時は予定があります。{choice}に変更できますか？']),wire:lang==='en'?'金曜 14 時は予定があります。{choice}に変更できますか？':'Could we move it to {choice}? I’m busy at 2.'}}),
    mail('dates',at(4,14,3),lin,'lin@studio.example',['下周工作室开放日安排','Plan for next week’s open studio','来週のオープンスタジオの予定'],
      ['‹周一提交参展名单›，‹周三确认展板尺寸›，‹周五 10:00 现场布展›。\n\n请按这个进度安排，名单‹通过工作台提交›。\n\n林冉',
        '‹Send in the list of exhibitors on Monday›, ‹confirm the panel sizes on Wednesday› and ‹set up on site on Friday at 10 AM›.\n\nPlease plan around this. The list goes ‹through the workspace›.\n\nLin Ran',
        '‹月曜に出展者リストを提出›、‹水曜にパネルのサイズを確定›、‹金曜 10:00 に現地で設営›です。\n\nこの予定で進めてください。リストは‹ワークスペースから提出›します。\n\n林冉'],
      {topic:open,brief:['周一交名单，周三定尺寸，周五布展','List on Monday, sizes on Wednesday, set-up on Friday','月曜にリスト、水曜にサイズ、金曜に設営'],
        title:['工作室开放日','Open studio','オープンスタジオ'],spec:{kind:'dates',due:'2027-01-11',mode:'from',rows:[
          {label:t(['交参展名单','Exhibitor list','出展者リスト提出']),note:t(['在工作台提交','in the workspace','ワークスペースで']),at:'2027-01-11'},
          {label:t(['确认展板尺寸','Confirm panel sizes','パネルのサイズ確定']),note:t(['当天','that day','当日']),at:'2027-01-13'},
          {label:t(['现场布展','Set up on site','現地で設営']),at:'2027-01-15T10:00'}]}}),
    mail('seats',at(4,13,57),ning,'ning.wang@studio.example',['周五的脱口秀，你俩想坐哪儿？','Friday’s comedy show, where do you two want to sit?','金曜のお笑いライブ、席はどこがいい？'],
      ['‹周五 19:30›的脱口秀，咱们组的团票订好了，给你和朋友留了‹两张›。\n\n小剧场就三排，A 排离舞台最近，后面是 B 排和 C 排。每排从左到右是 1 到 6 号，‹A1、A2、A3、B1、B5、B6、C4 已经有人选了›。\n\n你俩挑‹两个挨着的座›，‹今天下班前›把座号回给我就行，我一起报给票务。\n\n王宁',
        'The group tickets for the comedy show on ‹Friday at 7:30 PM› are booked. I kept ‹two› for you and your friend.\n\nIt’s a small house with three rows. A is closest to the stage, then B and C, seats 1 to 6 from left to right. ‹A1, A2, A3, B1, B5, B6 and C4 are taken›.\n\nPick ‹two seats next to each other› and reply ‹before you leave work today›. I’ll pass them on to the box office.\n\nWang Ning',
        '‹金曜 19:30› のお笑いライブ、グループ券を予約しました。お友達の分と合わせて‹2 枚›あります。\n\n小さな劇場で 3 列だけ。A 列が舞台に一番近く、次が B 列、C 列です。左から 1〜6 番で、‹A1、A2、A3、B1、B5、B6、C4 は埋まっています›。\n\n‹隣り合う 2 席›を選んで、‹今日の退勤まで›に返信してください。まとめて劇場に伝えます。\n\n王寧'],
      {brief:['团票订好了，今天下班前回座号','Tickets are booked, reply with seats before you leave work','チケット予約済み、今日の退勤までに席番号を'],
        title:['周五晚的脱口秀，坐哪儿','Comedy show seats','金曜夜のお笑いライブ、どの席に'],spec:{kind:'seats',due:'2027-01-04T18:00',mode:'by',part:t(['下班前','end of day','退勤まで']),start:'2027-01-08T19:30',end:'2027-01-08T21:00',amount:2,
          place:t(['脱口秀','Comedy show','お笑いライブ']),rows:[{label:'A',value:'1-6',note:'1 2 3'},{label:'B',value:'1-6',note:'1 5 6'},{label:'C',value:'1-6',note:'4'}],
          template:t(['我们坐 {choice}，麻烦一起报给票务，谢谢！','We’ll take {choice}. Could you pass that on to the box office? Thanks!','{choice} でお願いします。まとめて伝えてもらえると助かります。']),
          answers:[say(['都行','Any','おまかせ'],['你帮忙挑两个挨着的就行，谢谢！','Any two seats next to each other are fine. Thanks!','隣同士ならどこでもいいです。選んでもらえますか？'])]}}),
    mail('login',at(4,13,52),['云端笔记','Cloudnote','クラウドノート'],'security@note.example',['新设备登录提醒','New device signed in','新しいデバイスからのログイン'],
      ['你的账号于 ‹1月4日 13:52› 在新设备登录。\n\n设备：‹Windows 上的 Chrome›\n地点：‹大阪›\n\n如果是你本人操作，无需处理。‹如果不是，请立即修改密码›。\n\n云端笔记',
        'Your account was used on a new device on ‹Jan 4 at 1:52 PM›.\n\nDevice: ‹Chrome on Windows›\nPlace: ‹Osaka›\n\nIf this was you, there’s nothing to do. ‹If not, change your password right away›.\n\nCloudnote',
        '‹1月4日 13:52› に新しいデバイスからログインがありました。\n\nデバイス：‹Windows の Chrome›\n場所：‹大阪›\n\nご本人の場合、対応は不要です。‹心当たりがなければ、すぐにパスワードを変更してください›。\n\nクラウドノート'],
      {link:'https://note.example/security',topic:bills,brief:['13:52 在大阪用 Windows 上的 Chrome 登录','Chrome on Windows, Osaka, 1:52 PM','13:52 大阪、Windows の Chrome からログイン'],
        title:['刚才登录的是你吗','Was that you signing in','さっきのログインはあなた？'],spec:{kind:'login',link:1,rows:[{label:t(['设备','Device','デバイス']),value:t(['Windows 上的 Chrome','Chrome on Windows','Windows の Chrome'])},
          {label:t(['地点','Place','場所']),value:t(['大阪','Osaka','大阪'])},{label:t(['时间','Time','時刻']),at:'2027-01-04T13:52'}]}}),
    mail('slot',at(4,13,33),shen,'shen@studio.example',['评审时间确认','Pick a time for the review','レビュー日時の確認'],
      ['Alex，\n\n线上评审排了两场：‹周二上午›或‹周四下午›，你‹挑一个方便的回我›就行。\n\n每场一小时，链接当天发。\n\n沈言',
        'Alex,\n\nThere are two online reviews, ‹Tuesday morning› or ‹Thursday afternoon›. ‹Just reply with the one that suits you›.\n\nEach takes an hour. I’ll send the link on the day.\n\nShen Yan',
        'Alex さん\n\nオンラインレビューは 2 回あります。‹火曜の午前›か‹木曜の午後›、‹都合のいいほうを返信してください›。\n\n各回 1 時間で、リンクは当日送ります。\n\n沈言'],
      {topic:review,brief:['周二上午、周四下午，挑一场','Tuesday morning or Thursday afternoon, pick one','火曜午前か木曜午後、どちらかを選ぶ'],
        title:['线上评审，挑一场','Online review, pick one','オンラインレビュー、どちらか選ぶ'],spec:{kind:'slots',due:'2027-01-05',mode:'from',
          rows:[{label:t(['周二上午','Tuesday morning','火曜の午前']),at:'2027-01-05'},{label:t(['周四下午','Thursday afternoon','木曜の午後']),at:'2027-01-07'}],
          template:t(['我可以参加{choice}的评审，谢谢。','I can make the review on {choice}. Thanks!','{choice}のレビューに参加できます。よろしくお願いします。']),
          answers:[say(['改约','Other time','別の日'],['这两个时间我都不方便，下周还有别的时间吗？','Neither time works for me. Is there another one next week?','どちらも都合がつきません。来週ほかの日はありますか？'])]}}),
    mail('parcel',at(4,13,24),['西岸驿站','West Bank Pickup','西岸ステーション'],'parcel@station.example',['包裹到站','Your parcel is here','荷物が届きました'],
      ['海报已送达‹西岸驿站›。\n\n取件码是 ‹XZ-3074›。开放时间为 ‹09:00 至 20:00›。','Your posters have arrived at ‹West Bank Pickup›.\n\nThe pickup code is ‹XZ-3074›. We’re open from ‹9 AM to 8 PM›.','ポスターが‹西岸ステーション›に届きました。\n\n受け取りコードは ‹XZ-3074› です。営業時間は ‹9:00〜20:00› です。'],
      {topic:open,brief:['取件码 XZ-3074，20:00 关门','Code XZ-3074, closes at 8 PM','コード XZ-3074、20:00 閉店'],title:['海报到店，去取','Posters have arrived','ポスターを受け取る'],
        spec:{kind:'parcel',due:'2027-01-04T20:00',mode:'at',ref:'XZ-3074'}}),
    mail('receipt',at(4,13,14),['城市影像展','City Photo Fair','シティフォトフェア'],'open@photo.example',['投稿已受理','Your entry was received','作品を受け付けました'],
      ['投稿已受理，结果将于下周三公布，无需回复。','We received your entry. Results come out next Wednesday. No need to reply.','作品を受け付けました。結果は来週の水曜日に発表します。返信は不要です。'],
      {read:true,brief:['结果下周三公布，不用回','Results next Wednesday, no reply needed','結果は来週水曜、返信は不要']}),
    mail('thanks',at(4,13,5),lin,'lin@studio.example',['回复：展板尺寸','Re: Panel size','Re: パネルのサイズ'],['收到，谢谢。','Got it, thanks.','了解しました。ありがとう。'],
      {read:true,topic:open,reference:'s1',replyTargets:['<s1@tako.example>'],brief:['收到，谢谢','Got it, thanks','了解、ありがとう'],quoted:[
        {from:'Alex',time:at(3,16,41),text:t(['可以，就按这个做。','Yes, go with that.','はい、それでお願いします。'])},
        {from:t(lin),time:at(3,16,20),text:t(['展板尺寸定 60 × 90 可以吗？印务那边等我回。','Is 60 × 90 fine for the panels? The printer is waiting for me.','パネルは 60 × 90 でいい？印刷所が返事を待っています。'])}]}),
    mail('bill',at(4,12,12),['北岸云','Northshore Cloud','ノースショアクラウド'],'billing@beian.example',['续费扣款失败','Your renewal payment failed','更新料の引き落としに失敗しました'],
      ['本月云服务续费 ‹128 元›，‹尾号 2086 的银行卡扣款失败›。\n\n服务将于‹周五（1月8日）到期›，请在此之前到账单页更新付款方式：\nhttps://beian.example/billing\n\n北岸云',
        'This month’s renewal of ‹¥128› couldn’t be charged to ‹the card ending in 2086›.\n\nYour service ‹ends on Friday, Jan 8›. Please update your payment method before then:\nhttps://beian.example/billing\n\nNorthshore Cloud',
        '今月の更新料 ‹128 元›を‹末尾 2086 のカードから引き落とせませんでした›。\n\nサービスは‹金曜日（1月8日）に期限切れ›になります。それまでに支払い方法を更新してください：\nhttps://beian.example/billing\n\nノースショアクラウド'],
      {topic:bills,brief:['128 元没扣成，周五到期','¥128 not charged, due Friday','128 元が未払い、金曜が期限'],title:['续费没扣成功','Renewal not paid','更新料が引き落とせませんでした'],
        spec:{kind:'bill',due:'2027-01-08',mode:'by',amount:128,unit:yuan,note:t(['尾号 2086 的银行卡扣款失败','The card ending in 2086 was declined','末尾 2086 のカードが使えませんでした']),link:1}}),
    mail('choose',at(4,11,46),lin,'lin@studio.example',['开放日海报，选哪版','Open studio posters, which one','オープンスタジオのポスター、どれにする'],
      ['Alex，\n\n开放日的海报出了‹三版，在附件里›。A 是日出，B 是斜光，C 是圆点。\n\n‹周三前›帮忙‹定一版›，我好送印。\n\n林冉',
        'Alex,\n\nThere are ‹three versions of the poster attached›. A is the sunrise, B the slanted light, C the dots.\n\nCould you ‹pick one by Wednesday›, so I can send it to print?\n\nLin Ran',
        'Alex さん\n\nポスターを ‹3 案作りました。添付しています›。A は日の出、B は斜めの光、C は水玉です。\n\n‹水曜まで›に‹1 つ選んで›ください。印刷に回します。\n\n林冉'],
      {topic:open,topicLine:['海报三选一等你定，周三前回','Three posters wait for your pick, reply by Wednesday','ポスター 3 案から選んで水曜までに返信'],files:t([['海报-A-日出.png','海报-B-斜光.png','海报-C-圆点.png'],['poster-A-sunrise.png','poster-B-light.png','poster-C-dots.png'],['ポスター-A-日の出.png','ポスター-B-光.png','ポスター-C-水玉.png']]),pictures:['A','B','C'],
        brief:['海报出了三版，周三前定一版','Three posters are ready, pick one by Wednesday','ポスターが 3 案、水曜までに 1 つ選ぶ'],title:['开放日海报，三选一','Studio poster, pick one','ポスター、3 つから 1 つ'],
        spec:{kind:'choose',due:'2027-01-06',mode:'by',rows:[{label:'A',note:t(['日出','sunrise','日の出'])},{label:'B',note:t(['斜光','slanted light','斜めの光'])},{label:'C',note:t(['圆点','dots','水玉'])}],unit:t(['版','','案']),
          template:t(['选 {choice} 版，麻烦按这版出图，谢谢。','Let’s go with {choice}. Please prepare that one for print. Thanks!','{choice} 案でお願いします。この案で入稿してください。']),
          answers:[say([again,again,again],['三版都还差一点，能不能再出一版更简洁的？','None of them is quite there yet. Could you try a simpler one?','どれもあと一歩です。もっとシンプルな案を出せますか？'])]}}),
    mail('deploy',at(4,10,50),'Vercel','noreply@vercel.example',['部署完成，工作室主页','Deployment ready, studio home page','デプロイ完了、スタジオのサイト'],
      ['新版主页已上线，所有构建和检查均已通过。','The new home page is live. All builds and checks passed.','新しいトップページを公開しました。ビルドとチェックはすべて成功しています。'],
      {read:true,brief:['新版主页上线了，检查都过了','The new home page is live, all checks passed','新トップページを公開、チェックも完了']}),
    mail('refund',at(4,9,40),['木屿家居','Muyu Home','木嶼ホーム'],'service@muyu.example',['退款申请已通过','Your refund was approved','返金が承認されました'],
      ['你申请的椅子退款（‹329 元›）‹商家已同意›。\n\n款项将在 ‹1月9日前›原路退回。\n\n木屿家居','The seller ‹approved your refund› of ‹¥329› for the chair.\n\nThe money goes back to the original card ‹by Jan 9›.\n\nMuyu Home','椅子の返金（‹329 元›）を‹ショップが承認しました›。\n\n‹1月9日まで›に元の支払い方法へ返金します。\n\n木嶼ホーム'],
      {read:true,accountId:'home',topic:chair,topicLine:['329 元，1月9日前到账','¥329, back by Jan 9','329 元、1月9日までに入金'],brief:['329 元，1月9日前原路退回','¥329, back on your card by Jan 9','329 元、1月9日までに返金'],title:['椅子退款进行中','Chair refund on its way','椅子の返金を待っています'],
        spec:{kind:'refund',due:'2027-01-09',mode:'by',amount:329,unit:yuan,note:t(['退回原来的卡','back to your card','元のカードへ']),rows:[
          {label:t(['申请','Requested','申請']),at:'2027-01-02',state:'done'},{label:t(['同意','Approved','承認']),at:'2027-01-04',state:'now'},{label:t(['到账','Received','入金']),value:t(['1月9日前','by Jan 9','1月9日まで']),state:'next'}],
          answers:[say(['催问','Ask','確認する'],['你好，椅子的退款 329 元申请通过了，想确认一下哪天能到账，谢谢。','Hello, my refund of ¥329 for the chair was approved. Could you tell me when it will arrive? Thanks.','椅子の返金 329 元が承認されました。入金日を教えていただけますか？'])]}}),
    mail('delivery',at(4,9,15),print,'ship@qinglan.example',['样书已到转运中心','Your proof copies reached the hub','見本が中継センターに到着'],
      ['你的样书已发出，单号 ‹QL20270102›。\n\n‹今天到达转运中心›，‹预计明天派送›。\n\n青岚印务','Your proof copies are on the way. Tracking number ‹QL20270102›.\n\nThey ‹reached the hub today› and ‹should be delivered tomorrow›.\n\nQinglan Print','見本を発送しました。追跡番号は ‹QL20270102› です。\n\n‹今日、中継センターに到着›し、‹明日お届けの予定›です。\n\n青嵐印刷'],
      {read:true,link:'https://track.example/QL20270102',topic:book,topicLine:['样书明天到，印多少本周三再回','Proof copies arrive tomorrow, reply about the print run on Wednesday','見本は明日到着、部数は水曜に返信'],brief:['到转运中心了，预计明天派送','At the hub, expected tomorrow','中継センターに到着、明日配達予定'],title:['样书在路上','Proof copies on the way','見本が配送中'],
        spec:{kind:'track',due:'2027-01-05',mode:'at',ref:'QL20270102',link:1,rows:[{label:t(['发货','Shipped','発送']),at:'2027-01-02',state:'done'},{label:t(['转运','At the hub','中継']),at:'2027-01-04',state:'now'},
          {label:t(['派送','Out','配達中']),at:'2027-01-05',state:'next'},{label:t(['签收','Delivered','受取']),at:'2027-01-05',state:'next'}]}}),
    mail('flight',at(3,18,30),['海岸航空','Coast Air','コーストエア'],'booking@coastair.example',['行程确认，新加坡到东京','Your trip, Singapore to Tokyo','旅程の確認、シンガポール発 東京行き'],
      ['你的行程已确认。\n\n‹1月21日（周四）›，‹新加坡 SIN 08:25› 起飞，‹东京成田 NRT 16:10› 到达，均为当地时间。\n\n‹登机口 B12›，‹登机时间 07:45›，‹座位 23A›，‹订座号 K7Q2MX›。\n\n起飞前 48 小时可在官网办理值机。\n\n海岸航空',
        'Your trip is confirmed.\n\n‹Thursday, Jan 21›, departs ‹Singapore SIN 08:25›, arrives ‹Tokyo Narita NRT 16:10›, local times.\n\n‹Gate B12›, ‹boarding 07:45›, ‹seat 23A›, ‹booking K7Q2MX›.\n\nOnline check-in opens 48 hours before departure.\n\nCoast Air',
        '旅程が確定しました。\n\n‹1月21日（木）›、‹シンガポール SIN 08:25› 発、‹東京成田 NRT 16:10› 着（現地時間）。\n\n‹搭乗口 B12›、‹搭乗開始 07:45›、‹座席 23A›、‹予約番号 K7Q2MX›。\n\n出発の 48 時間前から公式サイトでチェックインできます。\n\nコーストエア'],
      {read:true,star:true,accountId:'home',link:'https://coastair.example/checkin',files:[t(['行程单.pdf','itinerary.pdf','旅程表.pdf'])],topic:tokyo,topicLine:['1月21日 08:25 起飞','Departs Jan 21 at 08:25','1月21日 08:25 出発'],
        brief:['1月21日 08:25 新加坡到东京','Singapore to Tokyo, Jan 21, 08:25','1月21日 08:25 シンガポール発 東京行き'],title:['飞东京','Flight to Tokyo','東京行きの便'],
        spec:{kind:'flight',due:'2027-01-21T08:25',mode:'at',start:'2027-01-21T08:25',end:'2027-01-21T16:10',link:1,rows:[{label:t(['新加坡','Singapore','シンガポール']),value:'SIN',at:'2027-01-21T08:25'},{label:t(['成田','Narita','成田']),value:'NRT',at:'2027-01-21T16:10'},
          {label:t(['登机口','Gate','搭乗口']),value:'B12'},{label:t(['座位','Seat','座席']),value:'23A'},{label:t(['登机','Boarding','搭乗']),value:'07:45'},{label:t(['订座号','Booking','予約番号']),value:'K7Q2MX'}]}}),
    mail('sign',at(3,16,10),['山海影像','Shanhai Film','山海フィルム'],'contract@shanhai.example',['影像项目合作协议','Film project agreement','映像プロジェクト契約書'],
      ['你好，\n\n《影像项目合作协议》‹我们已于 1月3日签署›，‹共 4 页›。\n\n请在 ‹1月12日前›通过 ‹esign.example› 完成签署，逾期链接失效。\n\n山海影像',
        'Hello,\n\n‹We signed the film project agreement on Jan 3›. It has ‹4 pages›.\n\nPlease sign on ‹esign.example› ‹by Jan 12›. The link stops working after that.\n\nShanhai Film',
        'こんにちは。\n\n映像プロジェクト契約書に‹1月3日に署名しました›。‹全 4 ページ›です。\n\n‹1月12日まで›に ‹esign.example› で署名してください。期限を過ぎるとリンクは無効になります。\n\n山海フィルム'],
      {read:true,star:true,link:'https://esign.example/doc/4',brief:['对方签了，1月12日前签完','They have signed, sign by Jan 12','先方は署名済み、1月12日まで'],title:['合作协议等你签','Agreement waits for you','契約書に署名'],
        spec:{kind:'sign',due:'2027-01-12',mode:'by',amount:4,link:1,rows:[{label:t(['山海影像','Shanhai Film','山海フィルム']),at:'2027-01-03',state:'done'}]}}),
    mail('renew',at(3,11,20),['云盘会员','Pan Drive','パンドライブ'],'member@pan.example',['会员价格调整通知','Our price is changing','料金改定のお知らせ'],
      ['感谢你使用云盘会员。\n\n‹自 1月18日起›，月费将‹由 25 元调整为 35 元›，届时会按新价格‹自动续费›。\n\n如不希望续费，请在此之前到账户设置中取消。\n\n云盘会员',
        'Thanks for being a member.\n\n‹From Jan 18›, the monthly price goes ‹from ¥25 to ¥35›. Your plan ‹renews automatically› at the new price.\n\nIf you don’t want that, cancel in your account settings before then.\n\nPan Drive',
        'ご利用ありがとうございます。\n\n‹1月18日から›、月額が ‹25 元から 35 元›になり、新料金で‹自動更新›されます。\n\n更新しない場合は、それまでにアカウント設定で解約してください。\n\nパンドライブ'],
      {read:true,accountId:'home',link:'https://pan.example/plan',topic:bills,brief:['1月18日起每月 35 元，多 10 元','¥35 a month from Jan 18, ¥10 more','1月18日から月 35 元、10 元の値上げ'],title:['下次续费要涨价','The price goes up','次の更新から値上げ'],
        spec:{kind:'renew',due:'2027-01-18',mode:'at',was:25,amount:35,unit:yuan,every:'month',link:1}}),
    mail('train',at(3,8,20),['海岸徒步','Coast Hikes','コーストハイク'],'booking@trip.example',['周末徒步预约已确认','Your weekend hike is booked','週末ハイキングの予約を確定しました'],
      ['你已预约海岸徒步之旅。\n\n周六上午 9:30 在码头北端集合。我们将沿海岸走到灯塔，途中参观两座历史建筑。请穿舒适的鞋子。','You’re booked on the coast walk.\n\nMeet at the north end of the pier on Saturday at 9:30 AM. We’ll walk along the shore to the lighthouse and stop at two old buildings. Wear comfortable shoes.','海岸ウォークの予約が確定しました。\n\n土曜 9:30、桟橋の北端に集合です。海岸沿いに灯台まで歩き、途中で 2 つの歴史的な建物に寄ります。歩きやすい靴でお越しください。'],
      {read:true,accountId:'home',brief:['周六 9:30 码头北端集合','Saturday 9:30, north end of the pier','土曜 9:30、桟橋の北端に集合']}),
    mail('pipeline',at(2,15,30),tech,'hr@yuanshan.example',['面试邀请，产品经理','Interview, product manager','面接のご案内、プロダクトマネージャー'],
      ['你好，\n\n‹你的测评已通过›，邀请你参加‹周四 10:00› 的产品经理‹面试›。\n\n远山科技招聘组','Hello,\n\n‹You passed the assessment›. We’d like to invite you to the product manager ‹interview› on ‹Thursday at 10 AM›.\n\nYuanshan Tech hiring team','こんにちは。\n\n‹適性検査に合格しました›。‹木曜 10:00› のプロダクトマネージャー‹面接›にご参加ください。\n\n遠山テック採用チーム'],
      {read:true,accountId:'home',replaces:'invite0',topic:job,topicLine:['周四 10:00 面试','Interview on Thursday at 10 AM','木曜 10:00 に面接'],brief:['测评过了，周四 10:00 面试','Assessment passed, interview on Thursday at 10 AM','検査に合格、木曜 10:00 に面接'],title:['产品经理，走到面试了','Product manager, now the interview','プロダクトマネージャー、面接まで来ました'],
        spec:{kind:'stages',due:'2027-01-07T10:00',mode:'at',start:'2027-01-07T10:00',rows:[{label:t(['投递','Applied','応募']),at:'2026-12-21',state:'done'},{label:t(['测评','Assessment','検査']),at:'2026-12-28',state:'done'},{label:t(['面试','Interview','面接']),at:'2027-01-07T10:00',state:'now'},{label:t(['结果','Result','結果']),value:t(['还没定','open','未定']),state:'next'}],
          answers:[say(['催问','Ask','確認する'],['您好，我是产品经理岗位的候选人，想请问目前的进展，谢谢。','Hello, I applied for the product manager role. Could you tell me how things stand? Thank you.','プロダクトマネージャー職に応募した者です。現在の状況を教えていただけますか？'])]}}),
    mail('invite0',at(0,10,20),tech,'hr@yuanshan.example',['面试邀请，产品经理','Interview, product manager','面接のご案内、プロダクトマネージャー'],
      ['你好，\n\n你的测评已通过，邀请你参加‹周二 14:00› 的产品经理‹面试›。\n\n远山科技招聘组','Hello,\n\nYou passed the assessment. We’d like to invite you to the product manager ‹interview› on ‹Tuesday at 2 PM›.\n\nYuanshan Tech hiring team','こんにちは。\n\n適性検査に合格しました。‹火曜 14:00› のプロダクトマネージャー‹面接›にご参加ください。\n\n遠山テック採用チーム'],
      {read:true,accountId:'home',kind:'action',topic:job,brief:['原来定在周二 14:00 面试','It was set for Tuesday at 2 PM','もともとは火曜 14:00 の予定']}),
    mail('quote',at(4,14,16),print,'quote@qinglan.example',['《沿海公路》画册印刷报价','Quote for “Coast Road”','写真集『海岸道路』の印刷見積もり'],
      ['你好，\n\n画册有两种印法。‹数码印刷每本 28 元›，不收制版费。‹胶印每本 16 元，另收一次性制版费 720 元›。\n\n上次说先按 ‹80 本›估算。请‹周五前›把最终印量和印法回复给我，方便我安排工期。‹两种报价都不含运费›。\n\n青岚印务',
        'Hello,\n\nThere are two ways to print the book. ‹Digital costs ¥28 a copy›, with no set-up fee. ‹Offset costs ¥16 a copy plus a one-time set-up fee of ¥720›.\n\nYou mentioned ‹80 copies› as a first estimate. Please send the final number and method ‹by Friday› so I can plan the work. ‹Shipping is not included›.\n\nQinglan Print',
        'こんにちは。\n\n印刷方法は 2 つあります。‹デジタル印刷は 1 冊 28 元›、版代はかかりません。‹オフセットは 1 冊 16 元、別途 1 回限りの版代 720 元›です。\n\n前回は ‹80 冊›で見積もりました。‹金曜まで›に最終部数と印刷方法をお知らせください。‹どちらも送料は別›です。\n\n青嵐印刷'],
      {read:true,topic:book,later:at(6,9),putOff:at(4,14,18),brief:['数码 28 元一本，胶印 16 元加制版费','Digital ¥28 a copy, offset ¥16 plus set-up','デジタル 28 元、オフセット 16 元＋版代'],title:['画册印多少本','How many copies','何冊印刷する？'],
        spec:{kind:'quote',due:'2027-01-08',mode:'by',amount:80,unit:t(['本','copies','冊']),rows:[{label:t(['数码','Digital','デジタル']),amount:28},{label:t(['胶印','Offset','オフセット']),amount:16,value:'720'}],note:yuan,
          template:t(['画册印 {choice}。麻烦确认一下交期和运费，谢谢。','Please print {choice}. Could you confirm the delivery date and shipping cost? Thanks!','{choice}でお願いします。納期と送料を教えてください。'])}}),
    mail('ticket',at(3,20,5),['城市影像展','City Photo Fair','シティフォトフェア'],'ticket@photo.example',['你的入场码','Your entry code','入場コード'],
      ['你已购买「城市影像展」门票 ‹2 张›。\n\n‹1月9日（周六）14:00›，‹西岸 2 号馆›，‹13:30 起入场›。‹入场码在附件里›，请在门口出示。','You have ‹2 tickets› for the City Photo Fair.\n\n‹Saturday, Jan 9, 2 PM›, ‹West Bank Hall 2›, ‹doors open at 1:30 PM›. ‹The entry code is attached›. Show it at the door.','シティフォトフェアのチケット ‹2 枚›を購入しました。\n\n‹1月9日（土）14:00›、‹西岸 2 号館›、‹13:30 から入場›。‹入場コードは添付›しています。入口で見せてください。'],
      {read:true,accountId:'home',later:at(9,12),putOff:at(3,20,10),files:[t(['入场码.png','entry-code.png','入場コード.png'])],topic:tokyo,brief:['1月9日 14:00，两张','Jan 9, 2 PM, two tickets','1月9日 14:00、2 枚'],title:['影像展门票','Photo fair tickets','フォトフェアのチケット'],
        spec:{kind:'ticket',due:'2027-01-09T14:00',mode:'at',start:'2027-01-09T14:00',ref:'CF2071',rows:[{label:t(['场馆','Hall','会場']),value:t(['西岸 2 号馆','West Bank Hall 2','西岸 2 号館'])},{label:t(['入场','Doors','入場']),value:t(['13:30 起','from 1:30 PM','13:30 から'])},{label:t(['张数','Tickets','枚数']),value:t(['2 张','2','2 枚'])}]}}),
    ...done(mail,t,{lin,shen,zhou,print}),...papers(mail,t),...talks(mail,{lin,claude}),...sent(mail,t,say,{lin,claude}),
  ]
}
type Mail=(id:string,time:number,from:Text|string,address:string,subject:Text,text:Text,extra?:Extra)=>Letter
type T=<X>(text:[X,X,X])=>X
// Finished on earlier days.
function done(mail:Mail,t:T,{shen,zhou,print}:Record<string,Text>):Letter[]{
  const ticked=['你勾掉的','ticked off by you','自分でチェック'] as Text
  const over=(finished:number,how:Text,result:Letter['result']='Done'):Extra=>({folder:'archive',read:true,finished,how:t(how),result})
  return [
    mail('z1',at(3,15,2),shen,'shen@studio.example',['首页动效的录屏','Recording of the home page motion','トップページの動きの録画'],['Alex，\n\n录屏在附件里，一共 40 秒。切换那段我放慢了一倍，你看看顺不顺。\n\n沈言','Alex,\n\nThe recording is attached, 40 seconds in all. I slowed the switch to half speed. Does it feel smooth to you?\n\nShen Yan','Alex さん\n\n録画を添付しました。全部で 40 秒です。切り替えは半分の速さにしています。滑らかか見てください。\n\n沈言'],
      {...over(at(3,17,20),['已回：周一一起看','Replied: let’s look on Monday','返信済み：月曜に一緒に'],'Replied'),files:[t(['首页动效-录屏.mp4','home-page-motion.mp4','トップページの動き.mp4'])],brief:['录屏 40 秒，看看切换顺不顺','A 40-second recording, check the switch','40 秒の録画、切り替えの確認']}),
    mail('z2',at(3,14,10),print,'print@qinglan.example',['纸样寄出了','Paper samples sent','紙見本を発送しました'],['Alex，你好：\n\n三种纸样今天寄出了，顺路放进样书那个包裹里，不用单独收。\n\n青岚印务','Hello Alex,\n\nThe three paper samples went out today, in the same parcel as the proof copies. Nothing extra to pick up.\n\nQinglan Print','Alex 様\n\n3 種類の紙見本を今日発送しました。見本と同じ荷物に入れたので、別に受け取る必要はありません。\n\n青嵐印刷'],
      {...over(at(3,16,5),ticked),brief:['三种纸样和样书一个包裹','Three samples in the same parcel','3 種類の紙見本を同じ荷物で']}),
    mail('approve',at(2,10,42),shen,'shen@studio.example',['画册打样费用','Costs for the proofs','写真集の校正費用'],
      ['Alex，\n\n上周画册打样的费用整理好了：‹数码打样 860 元›，‹特种纸样 300 元›，‹同城快递 126 元›，‹合计 1,286 元›，‹发票在附件›。\n\n没问题的话回我一声，我‹今天›提报。\n\n沈言',
        'Alex,\n\nHere are last week’s costs for the proofs: ‹digital proofs ¥860›, ‹special paper ¥300›, ‹courier ¥126›, ‹¥1,286 in total›. ‹Invoices are attached›.\n\nIf that’s fine, let me know and I’ll file it ‹today›.\n\nShen Yan',
        'Alex さん\n\n先週の校正費用をまとめました。‹デジタル校正 860 元›、‹特殊紙 300 元›、‹宅配 126 元›、‹合計 1,286 元›。‹請求書を添付›しています。\n\n問題なければ返信をください。‹今日›申請します。\n\n沈言'],
      {...over(at(2,10,50),['已回：没问题，批了','Replied: fine, approved','返信済み：承認しました'],'Replied'),files:t([['发票-数码打样.pdf','发票-纸样.pdf','发票-快递.pdf'],['invoice-proofs.pdf','invoice-paper.pdf','invoice-courier.pdf'],['請求書-校正.pdf','請求書-紙.pdf','請求書-宅配.pdf']]),
        brief:['打样一共 1,286 元，已经批了','¥1,286 for the proofs, approved','校正費用 1,286 元、承認済み'],title:['画册打样报销','Costs for the proofs','校正費用の精算'],
        spec:{kind:'approve',due:'2027-01-02',mode:'by',amount:1286,unit:t(['元','¥','元']),rows:[{label:t(['数码打样','Digital proofs','デジタル校正']),amount:860},{label:t(['特种纸样','Special paper','特殊紙']),amount:300},{label:t(['同城快递','Courier','宅配']),amount:126}],
          answers:[{label:t(['批准','Approve','承認']),text:t(['同意，1,286 元按这个报。','Approved. Please file ¥1,286.','承認します。1,286 元で申請してください。'])}]}}),
    mail('event',at(2,9,18),zhou,'event@workshop.example',['周末工作坊，入场信息','Weekend workshop, a few details','週末ワークショップ、入場の確認'],
      ['你好，\n\n我们在安排周末的场地和车位。请在‹周五 16:00 前›回复‹参会人数›、‹到场时间›和‹是否需要停车›。\n\n现场不收门票。\n\n周予','Hello,\n\nWe’re planning the room and the parking for the weekend. Please reply ‹by Friday, 4 PM› with ‹how many of you are coming›, ‹when you arrive› and ‹whether you need parking›.\n\nThere is no entrance fee.\n\nZhou Yu','こんにちは。\n\n週末の会場と駐車場を準備しています。‹金曜 16:00 まで›に‹参加人数›、‹到着時刻›、‹駐車場の要否›を返信してください。\n\n入場料はかかりません。\n\n周予'],
      {...over(at(2,11,6),['已回：2 个人，不停车','Replied: 2 people, no car','返信済み：2 人、駐車なし'],'Replied'),replyTo:'reg@workshop.example',brief:['周五 16:00 前回人数、到场时间、停不停车','Reply by Friday 4 PM: people, arrival, parking','金曜 16:00 までに人数・到着・駐車を返信'],title:['工作坊登记','Workshop details','ワークショップの登録'],
        spec:{kind:'form',due:'2027-01-08T16:00',mode:'by',rows:[{label:t(['几个人','How many','人数']),value:'2',note:t(['{n} 人参加','{n} of us are coming','{n} 人で参加'])},{label:t(['几点到','Arriving','到着']),options:['13:00','13:30','14:00'],note:t(['{n} 到','arriving at {n}','{n} に到着'])},
          {label:t(['要车位','Parking','駐車場']),options:[t(['不用停车','no parking needed','駐車場は不要']),t(['需要一个车位','we need one parking space','駐車場を 1 台分'])]}],
          template:t(['你好，我们 {choice}。谢谢！','Hello, {choice}. Thanks!','こんにちは。{choice}です。よろしくお願いします。'])}}),
    mail('files',at(0,10,5),['知行人事','Zhixing HR','知行人事'],'hr@zhixing.example',['入职材料补充','A few more documents','入社書類の追加'],
      ['你好，\n\n欢迎加入。办理入职还差三份材料：‹身份证正反面›、‹学历证书扫描件›、‹一寸证件照›电子版。\n\n请在‹周五前›直接回复本邮件并附上。\n\n知行人事','Hello,\n\nWelcome aboard. We still need three documents: ‹both sides of your ID›, ‹a scan of your degree› and ‹a portrait photo›.\n\nPlease attach them to a reply ‹by Friday›.\n\nZhixing HR','こんにちは。\n\n入社手続きにあと 3 つ書類が必要です。‹身分証の両面›、‹卒業証書のスキャン›、‹証明写真›の電子版です。\n\n‹金曜まで›にこのメールへの返信に添付してください。\n\n知行人事'],
      {...over(at(0,15,30),['已回：三份材料都在附件里','Replied: all three attached','返信済み：3 点とも添付'],'Replied'),brief:['三份材料已经交了','All three documents sent','3 点とも提出済み']}),
    mail('w1',at(-3,9,30),['北岸云','Northshore Cloud','ノースショアクラウド'],'billing@beian.example',['十二月账单','December bill','12 月の請求'],['你的十二月账单已出，合计 128 元。','Your December bill is ready, ¥128 in total.','12 月の請求が確定しました。合計 128 元です。'],{folder:'trash',previous:'inbox',trashed:at(-2,10),read:true,brief:['你的月度账单','Your monthly bill','月の請求']}),
    mail('w2',at(-4,18,5),['云盘会员','Pan Drive','パンドライブ'],'vip@pan.example',['年费限时优惠','Yearly plan on sale','年額プランのセール'],['年费会员限时优惠，今天最后一天。','Last day of the sale on yearly plans.','年額プランのセールは今日が最終日です。'],{folder:'trash',previous:'inbox',trashed:at(-2,10),read:true,brief:['限时优惠最后一天','Last day of the sale','セール最終日']}),
    mail('z3',at(-1,9,0),['海岸徒步','Coast Hikes','コーストハイク'],'news@hike.example',['元旦那次改了集合点','New meeting point on New Year’s Day','元日の集合場所が変わりました'],['1月1日的路线不变，集合点改到码头南端，还是 9:30。\n\n海岸徒步','The route on Jan 1 stays the same. We now meet at the south end of the pier, still at 9:30.\n\nCoast Hikes','1月1日のコースは同じです。集合場所は桟橋の南端に変わりました。時間は 9:30 のままです。\n\nコーストハイク'],
      {...over(at(-1,12,40),ticked),brief:['集合点改到码头南端，还是 9:30','Meet at the south end, still 9:30','集合は桟橋の南端、9:30 のまま']}),
  ]
}
function papers(mail:Mail,t:T):Letter[]{
  // Past issues are only needed as counts and titles.
  const paper=(id:string,hour:number,minute:number,from:string,address:string,subject:Text,text:Text,points:Text[],rate:Text,opened:number[],past:[Text,number][]):Letter=>
    mail(id,at(4,hour,minute),from,address,subject,text,{kind:'newsletter',highlight:t(points[0]),brief:points[0],extra:t(points[1]),points:points.slice(2).map(t),listId:id+'.list.example',unsubscribe:{url:'https://'+address.split('@')[1]+'/unsubscribe',oneClick:id==='dribbble'||id==='news'||id==='linear'||id==='notion'},
      past:{rate:t(rate),opened:opened.map(Boolean),issues:past.map(([title,time])=>({title:t(title),time}))}})
  const weekly:Text=['每周','Weekly','毎週'],daily:Text=['每天','Daily','毎日'],fortnight:Text=['每两周','Every two weeks','隔週'],monthly:Text=['每月','Monthly','毎月']
  return [
    paper('news',13,4,'Figma','weekly@figma.example',['设计社区的五个灵感','Five ideas from the design community','デザインコミュニティの 5 つのアイデア'],
      ['本周社区文件演示了如何‹用一个变量切换浅色与深色模式›，省去逐屏复制的步骤。\n\n共‹五个示例›，可以直接改成自己的版本。\n\nFigma','This week’s community file shows how to ‹switch between light and dark with a single variable›, without copying every screen.\n\nIt has ‹five examples› you can make your own.\n\nFigma','今週のコミュニティファイルは、‹1 つの変数でライトとダークを切り替える›方法を紹介しています。画面ごとのコピーは不要です。\n\n‹5 つの例›があり、自分用に編集できます。\n\nFigma'],
      [['一个变量就能切换浅色和深色，不用逐屏复制','One variable switches light and dark, no copying screen by screen','1 つの変数でライトとダークを切り替え、画面ごとのコピーは不要'],['五个示例，能直接改成自己的','Five examples you can make your own','5 つの例をそのまま編集できる'],['一个变量管浅色和深色，不用逐屏复制','One variable for light and dark, no copying screens','1 つの変数でライトとダークを管理'],['五个示例都能直接改','All five examples are editable','5 つの例はすべて編集できる'],['文件在社区里搜得到','You can find the file in the community','ファイルはコミュニティで検索できる']],weekly,[1,0,1,0,0,1,0,0],
      [[['给组件起名字的三条规矩','Three rules for naming components','コンポーネント命名の 3 つのルール'],at(-3)],[['六套能直接用的图标','Six icon sets ready to use','すぐ使えるアイコン 6 セット'],at(-10)],[['年底的社区精选','The year’s best community files','年末のコミュニティ特集'],at(-17)]]),
    paper('notion',12,40,'Notion','team@notion.example',['更轻松地规划一周','Plan your week with less effort','一週間の計画をもっと楽に'],
      ['这周的模板把‹项目截止日期、会议和个人计划放进同一份日历›。\n\n‹按团队筛选›，就能看到周五前要完成的事。\n\nNotion','This week’s template puts ‹project deadlines, meetings and personal plans on one calendar›.\n\n‹Filter by team› to see what is due by Friday.\n\nNotion','今週のテンプレートは、‹締め切り、会議、個人の予定を 1 つのカレンダーに›まとめます。\n\n‹チームで絞り込む›と、金曜までの作業が見えます。\n\nNotion'],
      [['新模板把会议和截止日排在同一张日历上','A new template puts meetings and deadlines on one calendar','新テンプレートで会議と締め切りを 1 つのカレンダーに'],['按团队筛选，看得到周五前要完成的事','Filter by team to see what is due by Friday','チームで絞り込み、金曜までの作業がわかる'],['项目截止、会议、个人计划放进同一张日历','Deadlines, meetings and plans share one calendar','締め切り、会議、予定を 1 つのカレンダーに'],['按团队筛选，看周五前要完成的','Filter by team for what is due by Friday','チームで絞り込んで金曜までを確認']],weekly,[1,1,0,1,1,0,1,1],
      [[['一页纸做年度计划','A yearly plan on one page','1 ページで年間計画'],at(-3)],[['会议记录模板','A template for meeting notes','議事録テンプレート'],at(-10)]]),
    paper('linear',12,16,'Linear','hello@linear.example',['团队产品更新','Product update for teams','チーム向け製品アップデート'],
      ['新周报会‹列出延期项目›，标出还‹没有负责人的任务›。\n\n你可以设定每周五下午自动收到这份报告。\n\nLinear','The new weekly report ‹lists delayed projects› and marks ‹tasks nobody owns yet›.\n\nYou can have it sent to you every Friday afternoon.\n\nLinear','新しい週報は‹遅れているプロジェクトを一覧›し、‹担当者のいないタスク›を示します。\n\n毎週金曜の午後に自動で受け取れます。\n\nLinear'],
      [['周报会标出延期项目和没人认领的任务','The weekly report flags delayed projects and unowned tasks','週報が遅延プロジェクトと担当者のいないタスクを表示'],['能设成每周五下午自动收到','Can arrive every Friday afternoon','毎週金曜の午後に自動で届く'],['延期的项目单独列出来','Delayed projects get their own list','遅延プロジェクトは別リストに'],['没人认领的任务会标出来','Unowned tasks are marked','担当者のいないタスクに印'],['能设成每周五下午自动收到','Can arrive every Friday afternoon','毎週金曜の午後に自動で届く']],fortnight,[0,1,0,0,1,0,0,0],
      [[['路线图可以折叠了','Roadmaps now fold','ロードマップを折りたためるように'],at(-10)],[['年度回顾','The year in review','一年のふりかえり'],at(-24)]]),
    paper('dribbble',11,52,'Dribbble','weekly@dribbble.example',['值得细看的 12 个设计','12 designs worth a closer look','じっくり見たい 12 のデザイン'],
      ['本周精选 12 件新作。\n\n一支地铁导视团队分享了他们在小字号下区分 0 和 O 的做法。他们给‹数字 0 加了一条斜线›，还把‹字母 O 画得更圆›。\n\nDribbble','Twelve new pieces this week.\n\nA team that designs subway signs shared how they tell 0 and O apart in small type. They ‹put a slash through the zero› and ‹drew the O rounder›.\n\nDribbble','今週の新作 12 点。\n\n地下鉄サインのチームが、小さな文字で 0 と O を見分ける工夫を紹介しています。‹数字の 0 に斜線›を入れ、‹O をより丸く›描きました。\n\nDribbble'],
      [['地铁站牌怎样区分 0 和 O：给 0 加斜线，把 O 画得更圆','How subway signs tell 0 from O: a slash in the 0, a rounder O','地下鉄の駅名板で 0 と O を見分ける方法'],['本周精选 12 件新作','Twelve new pieces this week','今週の新作 12 点'],['数字 0 加一条斜线','A slash through the 0','数字の 0 に斜線'],['字母 O 画得更圆','A rounder letter O','O をより丸く'],['小字号下一眼分得清','Clear at small sizes','小さな文字でもひと目でわかる']],weekly,[0,0,0,0,1,0,0,0],
      [[['冬天的十二张插画','Twelve winter illustrations','冬のイラスト 12 点'],at(-3)],[['票根设计合集','A collection of ticket stubs','チケット半券のデザイン集'],at(-10)]]),
    paper('medium',11,4,'Medium','digest@medium.example',['本周阅读清单','This week’s reading list','今週の読書リスト'],
      ['本周的三篇文章讨论了产品、工程和设计。\n\n第一篇讲一个产品团队怎么改注册流程。‹允许用户先试用、保存时再注册›以后，首次创建项目的比例‹从 32% 升到 41%›。他们删掉了欢迎页上的四个问题，把它们挪到用户真的用得上的地方再问。\n\n另外两篇，一篇讲怎样把慢查询从列表页挪走，一篇讲设计评审时先看数据还是先看稿子。\n\nMedium','Three articles this week, on product, engineering and design.\n\nThe first is about a team that reworked its sign-up. After they ‹let people try first and register when saving›, the share of people who created a project ‹rose from 32% to 41%›. They also moved four questions from the welcome page to where they matter.\n\nThe other two cover moving slow queries off list pages, and whether a design review should start with data or drafts.\n\nMedium','今週は製品、開発、デザインの 3 本です。\n\n1 本目は登録フローの改善について。‹まず試してもらい、保存するときに登録›する形にしたところ、最初のプロジェクトを作る人が ‹32% から 41%› に増えました。最初の 4 つの質問も、必要な場面に移しました。\n\n残り 2 本は、一覧ページから重いクエリを外す方法と、デザインレビューをデータから始めるか案から始めるかです。\n\nMedium'],
      [['注册推迟到首次保存，新用户建项目的比例从 32% 升到 41%','Sign-up moved to the first save, new projects rose from 32% to 41%','登録を初回保存まで遅らせ、プロジェクト作成率が 32% から 41% に'],['另外两篇讲工程和设计','Two more on engineering and design','ほか 2 本は開発とデザイン'],['先让人用起来，保存时才注册','Let people start, register on save','まず使ってもらい、保存時に登録'],['首次创建项目的比例从 32% 升到 41%','First projects rose from 32% to 41%','最初のプロジェクト作成が 32% から 41% に'],['另外两篇讲工程和设计','Two more on engineering and design','ほか 2 本は開発とデザイン']],daily,[1,0,0,1,0,0,0,0],
      [[['读者只看前两段怎么办','When readers stop after two paragraphs','読者が 2 段落しか読まないとき'],at(3)],[['把十二页文档砍到一页','Cutting twelve pages to one','12 ページの文書を 1 ページに'],at(2)],[['产品经理怎么写周报','How product managers write weekly reports','PM の週報の書き方'],at(1)]]),
    {...paper('substack',10,40,'Substack','post@substack.example',['本月新声音','New voices this month','今月の新しい声'],
      ['本月对谈邀请了两位独立作者。他们都把长篇周报‹拆成了周三的短评和周末的深度文章›，周三只写一件事。\n\n文末附上了各自使用的‹选题表›。\n\nSubstack','This month we talk to two independent writers. Both ‹split their long weekly into a short note on Wednesday and a long read at the weekend›, with one topic on Wednesdays.\n\nTheir ‹topic sheets› are at the end.\n\nSubstack','今月は独立した書き手 2 人の対談です。長い週報を‹水曜の短評と週末の長文に分け›、水曜は 1 つの話題だけにしています。\n\n最後に 2 人の‹企画表›を載せました。\n\nSubstack'],
      [['两位作者把长周报拆成周三短评和周末长文','Two writers split a long weekly into a Wednesday note and a weekend read','2 人の書き手が長い週報を水曜の短評と週末の長文に'],['文末附了各自的选题表','Their topic sheets are at the end','最後に企画表つき'],['周三只写一件事','One topic on Wednesdays','水曜は 1 つの話題だけ'],['周末发长文','The long read comes at the weekend','週末に長文'],['文末有两人的选题表','Both topic sheets at the end','最後に 2 人の企画表']],monthly,[0,0,0,0,0,0,0,0],
      [[['写满一百期的人','The ones who reached issue 100','100 号を書いた人たち'],at(-27)]]),folder:'archive'},
  ]
}
// Older lines of a conversation. They only appear there.
function talks(mail:Mail,{lin,claude}:Record<string,Text>):Letter[]{
  const old:Extra={folder:'archive',read:true},mia=(source:string,subject='First sign-in'):Extra=>({...old,source:{subject,text:source}})
  const invoice:Text=['修改发票抬头','Change the name on my invoice','請求書の宛名変更'],first:Text=['首次登录体验','First sign-in','初回ログインの体験'],note:Text=['写给自己','Note to self','自分へのメモ']
  return [
    mail('claude1',at(3,12,20),claude,'support@claude.example',invoice,['可以在发票上加上工作室名称。请问抬头怎么写？','We can add your studio to the invoice. What name should it show?','請求書にスタジオ名を追加できます。宛名は何にしますか？'],old),
    mail('claude3',at(3,13,20),['Claude 账单','Claude Billing','Claude 請求'],'billing@claude.example',invoice,['已为 Harbor Studio 重新开具发票，可在工作区设置的「账单」中下载。','We reissued the invoice for Harbor Studio. You can download it under Billing in your workspace settings.','Harbor Studio 宛てに請求書を再発行しました。ワークスペース設定の「請求」からダウンロードできます。'],old),
    mail('claude4',at(4,13,38),'Claude','updates@anthropic.example',['开发者邀请','Developer invitation','開発者の招待'],['邀请你试用 API，提供 50 美元额度，1月11日前申请。','You’re invited to try the API with $50 in credits. Apply by Jan 11.','API を試しませんか。50 ドル分のクレジットつき、1月11日までにお申し込みください。'],old),
    mail('mia1',at(2,14,20),'Mia Chen','mia@studio.example',first,['两个首页方案我都放到白板上了。你觉得新用户会卡在哪一步？','Both homepage ideas are on the whiteboard. Where do you think new people get stuck?','トップページの案を 2 つホワイトボードに置きました。新しい人はどこでつまずくと思う？'],mia('Both homepage ideas are on the whiteboard. Where do you think new people get stuck?')),
    mail('mia3',at(3,14,20),'Mia Chen','mia@studio.example',first,['有道理，我再改一版。周五我们一起看。','Good point. I’ll rework it, and we can look at it together on Friday.','なるほど。作り直すので、金曜に一緒に見ましょう。'],{...mia('Good point. I’ll rework it, and we can look at it together on Friday.','Re: First sign-in'),reference:'s3',replyTargets:['<s3@tako.example>']}),
    mail('lin1',at(3,16,20),lin,'lin@studio.example',['展板尺寸','Panel size','パネルのサイズ'],['展板尺寸定 60 × 90 可以吗？印务那边等我回。','Is 60 × 90 fine for the panels? The printer is waiting for me.','パネルは 60 × 90 でいい？印刷所が返事を待っています。'],old),
    mail('me1',at(-1,9,12),'Alex',demoAddress,note,['护照 6 月到期，去东京之前先换','My passport runs out in June, renew it before Tokyo','パスポートが 6 月に切れる。東京の前に更新'],{...old,previous:'sent',to:demoAddress}),
    mail('me2',at(2,21,14),'Alex',demoAddress,note,['选题：地铁站牌里的 0 和 O','Idea: the 0 and O on subway signs','ネタ：駅名板の 0 と O'],{...old,previous:'sent',to:demoAddress}),
    mail('me3',at(2,21,20),'Alex',demoAddress,note,['画册封底想试一版不放字的','Try a back cover without any text','写真集の裏表紙、文字なしを試す'],{...old,previous:'sent',to:demoAddress}),
  ]
}
function sent(mail:Mail,t:T,say:(label:Text,text:Text,original?:string)=>{label:string,text:string,original?:string},{lin,claude}:Record<string,Text>):Letter[]{
  const mine=(to:string,name:Text|string,more:Extra={}):Extra=>({folder:'sent',read:true,to,toName:typeof name==='string'?name:t(name),...more})
  return [
    mail('s2',at(4,13,52),'Alex',demoAddress,['回复：修改发票抬头','Re: Change the name on my invoice','Re: 請求書の宛名変更'],['新发票收到了，谢谢。下个月会沿用这个抬头吗？\n\nAlex','I got the new invoice, thanks. Will next month’s use the same name?\n\nAlex','新しい請求書を受け取りました。来月も同じ宛名になりますか？\n\nAlex'],mine('support@claude.example',claude,{messageId:'<s2@tako.example>',reference:'claude3'})),
    mail('s1',at(3,16,41),'Alex',demoAddress,['回复：展板尺寸','Re: Panel size','Re: パネルのサイズ'],['可以，就按这个做。\n\nAlex','Yes, go with that.\n\nAlex','はい、それでお願いします。\n\nAlex'],mine('lin@studio.example',lin,{messageId:'<s1@tako.example>',reference:'lin1'})),
    mail('s3',at(2,15,20),'Alex',demoAddress,['回复：首次登录体验','Re: First sign-in','Re: 初回ログインの体験'],['一上来要做的选择太多了。先给一个明确的下一步，剩下的让用户慢慢探索吧。\n\nAlex','There are too many choices right at the start. Give people one clear next step and let them explore the rest.\n\nAlex','最初の選択肢が多すぎます。まず次の一歩をはっきり示して、あとは自由に触ってもらいましょう。\n\nAlex'],mine('mia@studio.example','Mia Chen',{messageId:'<s3@tako.example>',reference:'mia1'})),
    mail('claude2',at(3,12,45),'Alex',demoAddress,['回复：修改发票抬头','Re: Change the name on my invoice','Re: 請求書の宛名変更'],['麻烦写 Harbor Studio。上个月的发票也能一起改吗？','Harbor Studio, please. Can you change last month’s as well?','Harbor Studio でお願いします。先月分も変更できますか？'],{...mine('support@claude.example',claude,{reference:'claude1'}),folder:'archive',previous:'sent'}),
    mail('waiting',at(1,16,0),'Alex',demoAddress,['访谈计划','Interview plan','インタビュー計画'],['Noah，你好，\n\n‹下周的访谈计划已经准备好了，能再帮忙检查一下问题吗？›\n\n谢谢。\nAlex','Hi Noah,\n\n‹The interview plan for next week is ready. Could you take another look at the questions?›\n\nThanks,\nAlex','Noah さん\n\n‹来週のインタビュー計画ができました。質問をもう一度見てもらえますか？›\n\nよろしくお願いします。\nAlex'],
      mine('noah@studio.example','Noah Park',{source:{subject:'Interview plan',text:'Hi Noah,\n\n‹The interview plan for next week is ready. Could you take another look at the questions?›\n\nThanks,\nAlex'},followUp:{due:at(4,17)},brief:['问了访谈计划的问题顺序，还没回','Asked about the order of questions, no answer yet','質問の順番を聞いた、まだ返事なし'],title:['访谈计划还没回','Interview plan, no reply yet','インタビュー計画の返事がまだ'],
        spec:{kind:'waiting',note:t(['访谈计划准备好了，能再帮忙看一下问题吗？','The interview plan is ready. Could you take another look at the questions?','インタビュー計画ができました。質問をもう一度見てもらえますか？']),
          answers:[say(['再问','Ask again','もう一度聞く'],['Noah，访谈计划你看过了吗？周三前给我意见就行，来得及改。','Noah, did you get a chance to look at the interview plan? Comments by Wednesday are fine.','Noah さん、インタビュー計画は見てもらえましたか？水曜までに意見をもらえれば間に合います。'],'Noah, did you get a chance to look at the interview plan? Comments by Wednesday are fine.')]}})),
  ]
}
