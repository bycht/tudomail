<div align="center">
  <h1><img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tako Mail</h1>
  <p><b>开源 AI 邮件客户端，直接在邮件里办事。</b></p>
  <p><a href="#mailos">mailOS</a> · <a href="#ai-actions">AI Actions</a> · <a href="#双向翻译">双向翻译</a> · <a href="#往来和主题">往来和主题</a></p>
  <p><a href="https://github.com/bycht/tudomail/releases/tag/v0.14.4">下载 Windows 预览版</a> · <a href="#开始使用">试用示例邮箱</a> · <a href="./README.md">English</a></p>
  <a href="./package.json"><img src="https://img.shields.io/badge/预览版-0.14.4-0A73FB?style=flat-square" alt="预览版 0.14.4"></a>
  <a href="./docs/guide.md#get-started"><img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" alt="Windows x64"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT 许可证"></a>
</div>

## mailOS

**多个邮箱，一个工作台。** 打开「今天」，要你办的信都是一张张卡片，按今天、这周、之后排好。验证码点一下就复制，约时间、挑海报、确认登录，在卡片上当场办完。想查原信，点开卡片。想翻旧信，去「收件箱」。有空看订阅时，打开[「订阅」](https://github.com/bycht/tudomail/blob/tako-ui/release/previews/subscriptions-zh-CN.png)，每份先看最要紧的那句。

示例邮箱里有 **12 件要办，4 件在等**。复制 GitHub 验证码，回复 Mia 的评审邀请，再给周五的脱口秀挑两个座。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/today-zh-CN-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/today-zh-CN.png" width="1000" alt="「今天」分成今天、这周、之后三列，卡片上有验证码、登录确认、选座、约时间、挑海报和评审邀请。">
  </picture>
</p>

回了、付了、打了勾，都算办完。信会离开收件箱，进「已完成」。对方再来信，它自己回来。

还在等对方回信？写信时点铃铛，选[几天没回就提醒](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md#codes-and-reminders)，可以是 1、3 或 7 天。对方回了，提醒自动取消。Tako Mail 不会替你发催信。

## AI Actions

**直接在卡片里选座。** 周五晚一起看脱口秀，同事王宁来信问你和朋友想坐哪儿。点一下 **B3**，旁边的 **B4** 就会一起选中，回信也同时拟好。核对一下，点「发送」。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/seats-zh-CN-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/seats-zh-CN.png" width="406" alt="王宁的选座卡片。B3 和 B4 已选中，下面是拟好的回信：我们坐 B3 和 B4，麻烦一起报给票务，谢谢！">
  </picture>
</p>

像这样的卡片有 32 种，从报销、改期、报价，到登机、退款、合同。[接上 AI](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#connect-on-windows) 以后，它读你的新来信，挑一种卡片，把信里的时间、金额和选项填进去。卡片上没有的，打开信点[「现做一个工具」](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#make-a-tool)，用一句话说你想要什么。

## 双向翻译

**用中文读，也用中文回。** Mia 用英文问你能不能参加周五的评审。点「参加」，卡片里写好「周五下午 2 点没问题，到时见！」，下面就是她将收到的英文。改一个字，英文跟着重译。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/reply-zh-CN-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/reply-zh-CN.png" width="1000" alt="左边是译成中文的评审邀请，右边的卡片里是中文回信，下面是 Mia 会收到的英文。">
  </picture>
</p>

译文保留表格、按钮和图片，随时能切回原文。回信默认用[对方来信的语言](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#two-way-translation)，也可以只给这一封换一种。

## 往来和主题

**按人看往来，按主题找结论。** 收件箱右上角切到「往来」，同一个人或机构的多个地址合在一起看。打开 Claude，客服回复、账单通知、开发者邀请和你发出的信都按时间排好。

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/conversations-zh-CN-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/conversations-zh-CN.png" width="1000" alt="「往来」里和 Claude 的 6 封信，最上面一行是结论，下面可以只看「修改发票抬头」。">
  </picture>
</p>

下个月还要再改发票抬头吗？最上面那行已经写着：后续发票都用 **Harbor Studio**，不用再设置。想看是怎么谈的，点「修改发票抬头」只看相关的几封。[「主题」](https://github.com/bycht/tudomail/blob/tako-ui/release/previews/topics-zh-CN.png)则把不同人说的同一件事放到一行。

## 开始使用

**先试试示例邮箱。** 在 GitHub 打开[离线演示](https://github.com/bycht/tudomail/blob/tako-ui/release/Tako%20Mail.html)，点「Download raw file」，用浏览器打开下载的 HTML。无需登录或连接 AI，发信和申请都在本机模拟。

<details>
<summary>试试选座、双向翻译和现做工具</summary>

| 场景 | 试一试 |
| --- | --- |
| 选座 | 在「今天」找到王宁的「周五晚的脱口秀，坐哪儿」，点 B3，再点「发送」。 |
| 双向翻译 | 打开 Mia 的「首页评审」，点「看原文」切回英文，再点「参加」看她会收到什么。 |
| 现做工具 | 打开北岸云的「续费没扣成功」，点「现做一个工具」，选一个建议，拖一拖人数。 |
| 往来 | 在「收件箱」右上角点「往来」，打开 Claude，再点「修改发票抬头」。 |

</details>

截图和离线演示是新界面，还在 [#1](https://github.com/bycht/tudomail/pull/1) 里。`main` 和 0.14.4 预览包还是旧界面和旧名字 Tudo Mail，用法看[旧界面的说明](./docs/guide.md)。换上新界面的安装包会随下一个预览版发布。

**接入自己的邮箱。** 从[预览版发布页](https://github.com/bycht/tudomail/releases/tag/v0.14.4)下载 Windows x64 安装包或免安装 ZIP。两者均未签名，请先[核对 SHA-256](./docs/guide.md#get-started)。免安装版需完整解压，再打开文件夹里的程序。用应用专用密码或授权码[加邮箱](./docs/guide.md#connect-your-mail-on-windows)。邮箱需支持通过 TLS 使用密码认证的 IMAP 和 SMTP，暂不支持仅允许 OAuth 的邮箱，例如 Outlook。

## 数据与隐私

- **本地存储。** Tako Mail 通过 IMAP 只读收信，通过 SMTP 发信。看过、星标、办完和草稿只在本机生效。外面的图片默认不加载。[本机数据说明](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md#local-data)
- **AI 默认不接。** 在 Windows 版[连接支持 GPT-6.3 Astra 的 ChatGPT 套餐或 OpenAI API key](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#connect-on-windows)后，卡片和翻译才会用在你自己的信上。用的是你的套餐额度，或按 API 用量计费。没接的时候，验证码和取件码照常在本机识别。
- **哪些内容会发给 OpenAI？** 信的标题和正文前 6,000 字，要翻译的外文信发全文，还有你要译成外文的回信。附件、识别出的验证码和取件码不发。[数据范围与设置](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#what-leaves-your-device)

## 从源码运行

安装 Node.js 24 和 npm，在仓库根目录运行以下命令。新界面在 `tako-ui` 分支，不切过去，跑起来的是旧界面。

```sh
git switch tako-ui
npm ci
npm run desktop
```

[构建与测试](./docs/development.md) · [使用指南](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md) · [快捷键](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md#keyboard-shortcuts) · [用户故事](https://github.com/bycht/tudomail/blob/tako-ui/docs/user-stories.md)

Tako Mail 采用 [MIT 许可证](./LICENSE)。[第三方代码与素材](./docs/development.md#credits)遵循各自的许可条款。
