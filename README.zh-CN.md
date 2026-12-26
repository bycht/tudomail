<div align="center">
  <h1><img src="./release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tudo Mail</h1>
  <p><b>开源的 Windows 邮件客户端，把多个邮箱里要回复、要跟进的事列在「今天」。</b></p>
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

> 💡 **18 封示例邮件，3 件事要处理。** 复制 GitHub 验证码，回复 Mia 的周五评审邀请，申请 Claude API 试用额度。无需绑定邮箱，回复和申请都只在本机模拟。

## 功能

- **统一收件箱**　集中收取多个邮箱的邮件，按账号筛选。回复时默认使用收信地址。
- **三种读法**　在「列表」里逐封读，按「主题」跟进讨论，在「往来」里像翻聊天记录一样查找旧邮件。
- **验证码**　点一下 Windows 通知就能复制验证码，通知里不显示数字。
- **跟进提醒**　发信时选「未回复时提醒我」，可选 1、3 或 7 天。收到匹配的回复，提醒自动取消。
- **[订阅简报](./release/previews/briefing-zh-CN.png)**　先看各份订阅的新内容，点开读原文。支持批量管理订阅和一键退订。
- **[AI 待办](./docs/ai-actions.md)**　普通通知可以只留一句摘要。需要你处理的邮件会列出下一步，点开还能看原信、改回复草稿。

## 快速开始

**安装 Windows 版**

从 [Windows 预览版发布页](https://github.com/bycht/tudomail/releases/tag/v0.14.4)下载 x64 安装包或免安装 ZIP。两者均未签名，运行前请[核对 SHA-256](./docs/guide.md#get-started)。免安装版需完整解压，再打开 `Tudo Mail.exe`。

首次打开会进入示例邮箱。在 **Settings → Language** 里选「简体中文」即可切换语言。

**接入自己的邮箱**

点「添加邮箱」，填写邮箱地址和服务商提供的应用专用密码或授权码，再点「连接邮箱」。支持用密码登录的 IMAP 和 SMTP，暂不支持强制使用 OAuth 的邮箱。[多账号与自有域名设置](./docs/guide.md#connect-your-mail-on-windows)

也可以按 `Ctrl+O` [导入邮件](./docs/guide.md#import-mail)，拖入 `.eml`、`.txt` 文件或粘贴正文。

## 试用示例邮箱

不想安装也能试。在[离线演示文件](./release/Tudo%20Mail.html)页面点「Download raw file」，用浏览器打开下载的 HTML 即可。

### 下个月还要再改发票抬头吗？

打开「收件箱」，从默认的[列表](./release/previews/inbox-zh-CN.png)切到[往来](./release/previews/chats-zh-CN.png)，选中 Claude。三个地址的 6 封往来邮件排成一段对话，里面还有一封开发者邀请。

点「修改发票抬头」进入[主题](./release/previews/topics-zh-CN.png)，只看相关的 4 封。客服在最后一封确认，后续发票都会自动沿用 **Harbor Studio**。

### 画册印多少本，胶印更划算？

在「今天」底部依次点「体验 AI 操作」和「试用按需工具」，打开青岚印务的画册报价。

印 **80 本**时，胶印比数码印刷便宜 240 元。把滑块拖到 **60 本**，两种工艺都要 1,680 元，回信按钮也换成了「问问两种工艺的差别」。

<p align="center">
  <img src="./release/previews/print-80.png" width="48%" alt="80 本时胶印省 240 元，可拟一封胶印询价回信。">
  <img src="./release/previews/print-60.png" width="48%" alt="60 本时两种工艺均为 1,680 元，可回信询问工艺差别。">
</p>

示例在本机运行，无需连接 AI。处理自己的邮件时，可以点[「按需生成工具」](./docs/ai-actions.md#request-a-custom-tool)，告诉 AI 想比较什么。

## 隐私与同步

- **邮箱**　Windows 版通过 IMAP 只读收信，通过 SMTP 发信。已读、星标、归档和草稿只保存在本机。[本机数据说明](./docs/guide.md#local-data)
- **AI**　默认关闭。可在「设置 → AI 待办」连接有 GPT-6.3 Astra 使用权限的 ChatGPT 套餐或 OpenAI API 密钥。开启后，Tudo Mail 会自动将符合条件的新邮件的主题和部分正文发给 OpenAI。识别出的验证码和取件码留在本机。[哪些内容会发给 AI？](./docs/ai-actions.md#what-leaves-your-device)

## 开发预览

Windows 预览版已支持以下功能。Tudo Mail 在正式发布前统一使用 `0.x` 版号，本次预览版比此前的 `1.x` 版本更新。

**保留邮件排版**　原文和译文共用标题、表格、按钮和内嵌图片。外部图片默认隐藏，Windows 版可点「显示图片」，也可在「设置 → 邮件」开启「自动显示外部图片」。直接加载图片可能让发件人知道你的 IP 地址和开信时间。旧邮件打开后会从已连接的邮箱补取排版。以前从文件导入的邮件，重新导入同一份 `.eml` 即可恢复排版。

**双向翻译**　在「设置 → 双向翻译」把阅读语言设为简体中文，回复语言设为「跟随来信」。收到日文邮件，就能用中文读信、写回复，点「预览译文」核对将发出的日文。点「查看原文」可核对来信。

双向翻译默认关闭。翻译真实邮件需要连接 AI，可能会将邮件正文和暂停输入时的回复草稿发给 OpenAI。根据连接方式，翻译会消耗 ChatGPT 套餐额度或按 OpenAI API 用量计费。

<details>
<summary><b>如何翻译历史邮件？</b></summary>

- **单封翻译**　关闭自动翻译或选择「保留原文」时，仍可打开一封邮件单独翻译。已有译文可在「更多」中重新翻译。回复旧邮件时可直接「跟随来信」，无需先翻译原文。
- **批量翻译**　开启双向翻译并选择阅读语言后，点「翻译历史邮件」。本机所有账号中符合条件的邮件都会发给 OpenAI，包括归档和已发送。批量翻译会跳过废纸篓、草稿、已识别的敏感邮件和已有目标语言译文的邮件。关闭设置后任务继续运行，可随时暂停或继续。

</details>

## 从源码构建

安装 Node.js 24 和 npm，在仓库根目录运行以下命令。

```sh
npm ci
npm run desktop
```

[构建与测试](./docs/development.md) · [使用指南](./docs/guide.md) · [快捷键](./docs/guide.md#keyboard-shortcuts) · [用户故事](./docs/user-stories.md)

## 许可证

Tudo Mail 采用 [MIT 许可证](./LICENSE)。[第三方代码与素材](./docs/development.md#credits)遵循各自的许可条款。
