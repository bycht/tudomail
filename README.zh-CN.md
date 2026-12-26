# <img src="./release/previews/mascot.svg" width="40" align="middle" alt=""> Tudo Mail

在 Windows 上用一个收件箱管理多个邮箱。逐封读邮件，按主题看讨论，像翻聊天记录一样看往来。还可以让 AI 找出需要回复和跟进的事。

**[下载 Windows 版](https://github.com/bycht/tudomail/releases/latest)** · [示例邮箱](#试用示例邮箱) · [English](./README.md)

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/mobile-zh-CN-dark.png">
  <source media="(max-width: 600px)" srcset="./release/previews/mobile-zh-CN.png">
  <source media="(prefers-color-scheme: dark)" srcset="./release/previews/zh-CN-dark.png">
  <img src="./release/previews/zh-CN.png" alt="「今天」从 18 封示例邮件里列出 3 件事，分别是复制验证码、回复邀请和申请试用额度。">
</picture>

## 先看「今天」

示例邮箱里有 18 封邮件，只有 3 件事要处理。复制验证码、回复 Mia 的评审邀请、申请试用额度。想了解订阅更新，直接看[订阅简报](./release/previews/briefing-zh-CN.png)。

开启 [AI 待办](./docs/ai-actions.md)后，普通通知可以只留一句摘要。遇到需要你处理的邮件，「今天」会给出一个明确的下一步。遇到两份印刷报价，还可以让 AI 做个比价工具，改一下印量就能看出哪家更划算。

## 试用示例邮箱

首次打开就能试，无需绑定邮箱。也可以在[离线演示文件](./release/Tudo%20Mail.html)页面点「Download raw file」，用浏览器打开下载的 HTML。界面默认使用英文，在「Settings → Language」里选择「简体中文」即可切换。

**改过发票抬头，下个月还要再改吗？** 打开「收件箱」找找答案。

1. 收件箱默认显示[**列表**](./release/previews/inbox-zh-CN.png)，每行一封邮件，点开就能读原文。
2. 切到[**往来**](./release/previews/chats-zh-CN.png)，点开 Claude。来自三个地址的邮件和你的回复排成一段对话，共六封。
3. 点「修改发票抬头」进入[**主题**](./release/previews/topics-zh-CN.png)，只看相关的四封邮件。最后一封就有答案。

## 接入自己的邮箱

- Windows x64 安装包和免安装版均未签名。建议先[核对 SHA-256](./docs/guide.md#get-started)。免安装版需完整解压后运行 `Tudo Mail.exe`。
- 点「添加邮箱」连接支持 IMAP 和 SMTP 的邮箱，也可以直接[导入邮件](./docs/guide.md#import-mail)。已读、星标和归档只在本机生效。
- AI 默认关闭。在「设置 → AI 待办」中可连接有 GPT-6.3 Astra 权限的 ChatGPT 套餐或 OpenAI API 密钥。识别出的验证码和取件码留在本机。[哪些内容会发给 AI？](./docs/ai-actions.md#what-leaves-your-device)

[使用指南](./docs/guide.md) · [从源码构建](./docs/development.md) · [用户故事](./docs/user-stories.md) · [致谢](./docs/development.md#credits)

## 许可证

Tudo Mail 采用 [MIT 许可证](./LICENSE)。[第三方代码与素材](./docs/development.md#credits) 遵循各自的许可条款。
