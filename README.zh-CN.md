<div align="center">
  <h1><img src="./release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tudo Mail</h1>
  <p><b>开源 AI 邮件客户端，直接在邮件里办事。</b></p>
  <p><a href="#mailos">mailOS</a> · <a href="#ai-actions">AI Actions</a> · <a href="#双向翻译">双向翻译</a> · <a href="#会话模式">会话模式</a></p>
  <p><a href="https://github.com/bycht/tudomail/releases/tag/v0.14.4">下载 Windows 预览版</a> · <a href="#开始使用">试用示例邮箱</a> · <a href="./README.md">English</a></p>
  <a href="./package.json"><img src="https://img.shields.io/badge/预览版-0.14.4-287B65?style=flat-square" alt="预览版 0.14.4"></a>
  <a href="./docs/guide.md#get-started"><img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" alt="Windows x64"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT 许可证"></a>
</div>

## mailOS

**多个邮箱，一个工作台。** 打开「今天」，先处理要回复、要跟进的事。想查原信，回到「收件箱」。有空看订阅时，打开按刊物整理的[「订阅简报」](./release/previews/briefing-zh-CN.png)。

示例邮箱收到了 **18 封邮件，只有 3 件待办**。复制 GitHub 验证码，回复 Mia 的评审邀请，再看看要不要申请 Claude API 试用额度。每张卡片只突出一个操作，点开就能核对原信。

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/mobile-zh-CN-dark.png">
    <source media="(max-width: 600px)" srcset="./release/previews/mobile-zh-CN.png">
    <source media="(prefers-color-scheme: dark)" srcset="./release/previews/zh-CN-dark.png">
    <img src="./release/previews/zh-CN.png" width="1000" alt="「今天」把验证码、评审邀请和试用额度列为 3 项待办，下方是订阅简报。">
  </picture>
</p>

还在等对方回信？发送前选[「未回复时提醒我」](./docs/guide.md#codes-and-follow-ups)，设为 1、3 或 7 天。收到对应的回信后，提醒自动取消。Tudo Mail 不会替你发催信。

## AI Actions

**直接在邮件里选座。** 树影剧场发来一串已占的座号。你和朋友想坐在一起，哪里还有连座？

在离线示例里点 **B3**，就会同时选中 **B4**。点「拟一封选座回信」，两个座号就会填进[回信草稿](./release/previews/seats-reply-zh-CN.png)。座位需剧场确认。

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/seats-mobile-zh-CN-dark.png">
    <source media="(max-width: 600px)" srcset="./release/previews/seats-mobile-zh-CN.png">
    <source media="(prefers-color-scheme: dark)" srcset="./release/previews/seats-zh-CN-dark.png">
    <img src="./release/previews/seats-zh-CN.png" width="600" alt="树影剧场的邮件中已选中 B3 和 B4，座位图下方有「拟一封选座回信」按钮和剧场原信。">
  </picture>
</p>

开启[「AI 待办」](./docs/ai-actions.md#what-you-see-in-today)后，AI 会从新邮件里找出请求和截止时间，还能帮你起草回复。座位图这样的专用工具只在你提出需求时生成。点[「按需生成工具」](./docs/ai-actions.md#request-a-custom-tool)，告诉 AI 你想怎么处理这封信。

## 双向翻译

**用中文读，也用中文回。** Mia 用英文问你能不能参加周五的评审。你写下「周五下午 2 点没问题，到时见！」，发送前就能看到她将收到的英文。

![中文草稿下方显示将发给 Mia 的英文译文，发送前可以逐句核对。](./release/previews/reply-zh-CN.png)

[阅读语言和回复语言](./docs/ai-actions.md#two-way-translation)可以分开设置。读信时，译文保留表格、按钮和内嵌图片，随时能切回原文。回信时选「跟随来信」，就会按你正在回复的那封邮件匹配语言。也可以单独指定这次用哪种语言。

## 会话模式

**按人看往来，按主题找结论。** 在「往来」里，同一个人或机构的多个地址可以合在一起看。打开 Claude，客服回复、账单通知、开发者邀请和你发出的邮件都按时间排列。

![「往来」里有 3 个邮箱地址、6 封邮件。点「修改发票抬头」就能单独查看相关讨论。](./release/previews/chats-zh-CN.png)

下个月还要再改发票抬头吗？点「修改发票抬头」切到[「主题」](./release/previews/topics-zh-CN.png)，6 封往来里只显示相关的 4 封。客服最后确认，后续发票都会自动沿用 **Harbor Studio**。点开任意一条消息就能看原信，也可以[单独回复其中一封](./docs/guide.md#inbox-views)。

## 开始使用

**先试试示例邮箱。** 在 GitHub 打开[离线演示](./release/Tudo%20Mail.html)，点「Download raw file」，用浏览器打开下载的 HTML。Windows 版首次启动也会进入示例邮箱。无需登录或连接 AI，发信和申请都在本机模拟。

<details>
<summary>试试剧场选座、双向翻译和发票会话</summary>

在「Settings → Language」里选择「简体中文」，然后按下表体验。

| 场景 | 试一试 |
| --- | --- |
| 剧场选座 | 在「今天」底部点「体验 AI 操作 → 试用按需工具」。打开「选两个相邻座位」，点 B3，再点「拟一封选座回信」。 |
| 双向翻译 | 在「设置 → 双向翻译」里开启翻译，阅读选「简体中文」，回复选「跟随来信」。在「今天」找到 Mia 的邀请，点「回复 → 查看回复建议 → 我会参加 → 预览译文」。示例只支持翻译 Mia 的内置回复建议。 |
| 发票会话 | 在「收件箱」里从「列表」切换到「往来」，打开 Claude，点「修改发票抬头」。 |

</details>

截图和离线演示来自 `main`。合并地址后，会话头像旁会显示发件人的小头像。Windows 预览包暂未包含这项改动。

**接入自己的邮箱。** 从[预览版发布页](https://github.com/bycht/tudomail/releases/tag/v0.14.4)下载 Windows x64 安装包或免安装 ZIP。两者均未签名，请先[核对 SHA-256](./docs/guide.md#get-started)。免安装版需完整解压，再打开 `Tudo Mail.exe`。用应用专用密码或授权码[添加邮箱](./docs/guide.md#connect-your-mail-on-windows)。邮箱需支持通过 TLS 使用密码认证的 IMAP 和 SMTP，暂不支持仅允许 OAuth 的邮箱。

## 数据与隐私

- **本地存储。** Tudo Mail 通过 IMAP 只读收信，通过 SMTP 发信。已读状态、星标、归档和草稿只在本机生效。外部图片默认关闭。[本机数据说明](./docs/guide.md#local-data)
- **AI 待办和双向翻译默认关闭。** 在 Windows 版[连接支持 GPT-6.3 Astra 的 ChatGPT 套餐或 OpenAI API 密钥](./docs/ai-actions.md#connect-on-windows)后，可为自己的邮件启用。使用时会消耗套餐额度或按 API 用量计费。
- **哪些内容会发给 OpenAI？** AI 待办会发送符合条件的新邮件主题和部分正文，识别出的验证码和取件码留在本机。开启双向翻译后，新邮件、近期邮件、打开查看的邮件以及暂停输入时的回复草稿都可能发给 OpenAI。[数据范围与设置](./docs/ai-actions.md#what-leaves-your-device)

## 从源码运行

安装 Node.js 24 和 npm，在仓库根目录运行以下命令。

```sh
npm ci
npm run desktop
```

[构建与测试](./docs/development.md) · [使用指南](./docs/guide.md) · [快捷键](./docs/guide.md#keyboard-shortcuts) · [用户故事](./docs/user-stories.md)

Tudo Mail 采用 [MIT 许可证](./LICENSE)。[第三方代码与素材](./docs/development.md#credits)遵循各自的许可条款。
