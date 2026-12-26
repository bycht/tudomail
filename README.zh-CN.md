<div align="center">
  <h1><img src="./release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tudo Mail</h1>
  <p><b>开源的 Windows 邮件客户端，把多个邮箱里要回复、要跟进的事整理成一张待办清单。</b></p>
  <p><a href="https://github.com/bycht/tudomail/releases/tag/v0.14.4">下载 Windows 预览版</a> · <a href="#试用示例邮箱">试用示例邮箱</a> · <a href="./README.md">English</a></p>
  <a href="./package.json"><img src="https://img.shields.io/badge/预览版-0.14.4-287B65?style=flat-square" alt="预览版 0.14.4"></a>
  <a href="./docs/guide.md#get-started"><img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" alt="Windows x64"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT 许可证"></a>
</div>

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/mobile-zh-CN-dark.png">
    <source media="(max-width: 600px)" srcset="./release/previews/mobile-zh-CN.png">
    <source media="(prefers-color-scheme: dark)" srcset="./release/previews/zh-CN-dark.png">
    <img src="./release/previews/zh-CN.png" width="1000" alt="「今天」列出 3 项待办，下方是订阅简报。">
  </picture>
</p>

> **18 封邮件，3 件待办。** 复制 GitHub 验证码，回复 Mia 的评审邀请，查看 Claude API 试用额度。订阅更新集中放在待办下方。

「今天」里的每张卡片只突出一个操作。点开可以核对原信、稍后提醒或标记完成。开启 [AI 待办](./docs/ai-actions.md#what-you-see-in-today)后，Tudo Mail 还能从邮件里找出具体请求和截止时间，拟好回复供你修改。

## 试用示例邮箱

打开 GitHub 上的[离线演示文件](./release/Tudo%20Mail.html)，点「Download raw file」，再用浏览器打开下载的 HTML。Windows 版首次启动也会进入示例邮箱。无需登录或连接 AI，发送和申请只在本机模拟。

界面默认使用英文。在 **Settings → Language** 里选择「简体中文」即可切换，也支持日语。

### 用中文写回复，先看看对方会收到的英文

Mia 想确认你能否参加周五的评审。试着用中文答应邀请，再核对发给她的英文。

1. 打开「设置 → 双向翻译」，阅读语言选「简体中文」，回复语言选「跟随来信」。
2. 回到「今天」，找到 Mia 的评审邀请，依次点「回复 → 查看回复建议 → 我会参加」。
3. 点「预览译文」，对照中文草稿和对方将收到的英文。

![Mia 的评审邀请，中文回复下方显示对方将收到的英文译文](./release/previews/reply-zh-CN.png)

示例邮箱可以离线翻译 Mia 的内置建议。翻译自己的邮件和自由输入的回复，需要在 [Windows 版连接 AI](./docs/ai-actions.md#connect-on-windows)。混合语言的会话里，也可以在发送按钮旁单独指定这封回复的语言。

### 下个月还要再改发票抬头吗？

打开「收件箱」。默认的[列表](./release/previews/inbox-zh-CN.png)逐封展示邮件。切到[往来](./release/previews/chats-zh-CN.png)，打开 Claude，就能看到来自三个地址的六封往来，其中还夹着一封开发者邀请。

点「修改发票抬头」进入[主题](./release/previews/topics-zh-CN.png)，只看相关的四封邮件。客服在最后一封确认，后续发票都会自动沿用 **Harbor Studio**。点任意一条消息可以查看原信。

### 画册印多少本，胶印更划算？

在「今天」底部依次点「体验 AI 操作 → 试用按需工具」，打开青岚印务的画册报价。

印 **80 本**，胶印比数码印刷便宜 240 元。把滑块拖到 **60 本**，两种工艺都要 1,680 元。回信按钮也从「拟一封胶印询价回信」变成了「问问两种工艺的差别」。

<p align="center">
  <img src="./release/previews/print-80.png" width="48%" alt="印 80 本，胶印 2,000 元，数码印刷 2,240 元。">
  <img src="./release/previews/print-60.png" width="48%" alt="印 60 本，两种工艺均为 1,680 元，可以回信询问差别。">
</p>

这个示例在本机运行。处理自己的邮件时，可以点[「按需生成工具」](./docs/ai-actions.md#request-a-custom-tool)，请 AI 根据原信生成比价表、计算器或检查清单，核对后再用。

## 接入自己的邮箱

1. **安装 Windows x64 预览版。** 从[发布页](https://github.com/bycht/tudomail/releases/tag/v0.14.4)选择安装包或免安装 ZIP。两者均未签名，请先[核对 SHA-256](./docs/guide.md#get-started)。免安装版需完整解压，再打开 `Tudo Mail.exe`。
2. **添加邮箱。** 点「添加邮箱」，填入邮箱地址和服务商提供的应用专用密码或授权码，再点「连接邮箱」。支持通过 TLS 使用密码认证的 IMAP 和 SMTP。暂不支持强制使用 OAuth 的邮箱。也可以按 `Ctrl+O` [导入邮件](./docs/guide.md#import-mail)。
3. **合并查看多个邮箱。** 在「设置 → 邮箱账号」继续添加账号。每个邮箱先读取最近 50 封，可按账号筛选、加载更早的邮件，或[设置其他发信地址](./docs/guide.md#your-own-domain)。回复默认使用收到这封信的地址。

**从旧版升级时**，请先完全退出旧程序。Tudo Mail 在开发阶段统一改用 `0.x` 版号，当前预览版比此前的 `1.x` 更新。想保留旧版安装目录，可以把 ZIP 解压到新文件夹。两个版本共用本机邮箱数据。

## 日常用法

| 想做什么 | 在 Tudo Mail 里怎么做 |
| --- | --- |
| 复制登录验证码 | 保持应用运行或最小化，点 Windows 通知即可复制新验证码。通知里不显示数字。 |
| 看清原信排版 | 拖动阅读窗边缘调整宽度。原文与译文保留表格、按钮和内嵌图片，也能切换到纯文本。 |
| 跟进一封发出去的邮件 | 发送前选[「未回复时提醒我」](./docs/guide.md#codes-and-follow-ups)，设为 1、3 或 7 天。收到匹配的回复后，提醒自动取消。应用不会自动催信。 |
| 找到之前的往来 | 在「往来」里点会话标题，可改名、换头像、合并或拆分地址。记得附件名时，按 `Ctrl+K` 搜索。 |
| 集中看订阅更新 | [订阅简报](./release/previews/briefing-zh-CN.png)按刊物汇总新内容，点摘要打开原文，也能[批量管理订阅](./docs/guide.md#briefing)。 |

## 数据与隐私

- **邮件。** Windows 版通过 IMAP 只读收信，通过 SMTP 发信。已读状态、星标、归档和草稿保存在本机。外部图片默认关闭，加载后可能向发件方透露 IP 地址和开信时间。[本机数据说明](./docs/guide.md#local-data)
- **AI 待办。** 默认关闭。可在 Windows 版连接支持 GPT-6.3 Astra 的 ChatGPT 套餐或 OpenAI API 密钥。连接后，应用会将符合条件的新邮件的主题和部分正文发给 OpenAI。识别出的验证码和取件码留在本机。[哪些内容会发给 AI](./docs/ai-actions.md#what-leaves-your-device)
- **双向翻译。** 默认关闭。为真实邮件开启后，新邮件、近期邮件、打开查看的邮件以及暂停输入时的回复草稿都可能发给 OpenAI。历史邮件可[单封翻译或跨账号批量翻译](./docs/ai-actions.md#older-mail)。使用 AI 会消耗 ChatGPT 套餐额度或按 API 用量计费。

## 从源码构建

安装 Node.js 24 和 npm，在仓库根目录运行以下命令。

```sh
npm ci
npm run desktop
```

首页截图和离线演示来自 `main`。合并多个地址后，会话头像旁会显示具体发件人的小头像。这项改动目前仅在源码和离线演示中提供。

[构建与测试](./docs/development.md) · [使用指南](./docs/guide.md) · [快捷键](./docs/guide.md#keyboard-shortcuts) · [用户故事](./docs/user-stories.md)

Tudo Mail 采用 [MIT 许可证](./LICENSE)。[第三方代码与素材](./docs/development.md#credits)遵循各自的许可条款。
