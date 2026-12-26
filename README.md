<div align="center">
  <h1><img src="./release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tudo Mail</h1>
  <p><b>Open-source email for Windows. One to-do list across all your inboxes.</b></p>
  <p><a href="https://github.com/bycht/tudomail/releases/tag/v0.14.4">Download the Windows preview</a> · <a href="#try-the-demo">Try the demo</a> · <a href="./README.zh-CN.md">简体中文</a></p>
  <a href="./package.json"><img src="https://img.shields.io/badge/preview-0.14.4-287B65?style=flat-square" alt="Preview 0.14.4"></a>
  <a href="./docs/guide.md#get-started"><img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" alt="Windows x64"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT license"></a>
</div>

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/mobile-dark.png">
    <source media="(max-width: 600px)" srcset="./release/previews/mobile.png">
    <source media="(prefers-color-scheme: dark)" srcset="./release/previews/dark.png">
    <img src="./release/previews/day.png" width="1000" alt="Today shows three actions above a briefing with newsletter highlights.">
  </picture>
</p>

> 💡 **18 sample emails, 3 things to do.** Copy a GitHub sign-in code, reply to Mia’s invitation for Friday, and apply for Claude API credits. No account needed. The demo simulates replies and applications locally.

## Features

- **One inbox.** Filter by account or reply from the address that received the message.
- **Three ways to read.** Scan individual emails in List, follow a discussion in Topics, or see your history with someone in People.
- **Sign-in codes.** Click the Windows notification to copy a code. The notification keeps the digits hidden.
- **Follow-up reminders.** Choose **Remind me if no reply** for 1, 3, or 7 days. A matching reply cancels the reminder.
- **[Briefing](./release/previews/briefing.png).** Skim newsletter highlights, open the full issue, or unsubscribe from several supported lists at once.
- **[AI actions](./docs/ai-actions.md).** Routine updates can get a one-line summary. When a message needs your attention, Today shows one next step. Open it to read the original or edit a suggested reply.

## Quick Start

**Install on Windows**

Download the x64 installer or portable ZIP from the [Windows preview](https://github.com/bycht/tudomail/releases/tag/v0.14.4). Both builds are unsigned. [Check the SHA-256 hash](./docs/guide.md#get-started) before running either. For the ZIP, extract the entire folder and open `Tudo Mail.exe`.

The app opens with sample mail. Choose English, 简体中文, or 日本語 in **Settings → Language**.

**Connect your mail**

Choose **Add account**, enter your email address and app password or authorization code, then select **Connect account**. Your provider must allow password-based IMAP and SMTP. OAuth-only mailboxes are unsupported. [Multiple accounts and custom domains](./docs/guide.md#connect-your-mail-on-windows)

You can also press `Ctrl+O` to [import mail](./docs/guide.md#import-mail) from `.eml` or `.txt` files, or paste a message.

## Try the Demo

To try Tudo Mail without installing it, select **Download raw file** on the [offline demo](./release/Tudo%20Mail.html) page and open the saved HTML in your browser.

### Will next month’s invoice use the new studio name?

In **Inbox**, switch from [List](./release/previews/inbox.png) to [People](./release/previews/chats.png) and open **Claude**. You’ll see six messages across three addresses, including your replies and an unrelated developer invitation.

Select **Invoice details** to open [Topics](./release/previews/topics.png). Only the four messages about the name change remain. In the last one, support confirms that future invoices will use **Harbor Studio** automatically.

### When does offset printing cost less?

This example is available in Simplified Chinese. In **Settings → Language**, choose **简体中文**. At the bottom of **今天** (Today), select **体验 AI 操作**, then **试用按需工具**. Open **这批画册怎么印更划算？**

At **80 copies**, offset printing saves ¥240. Drag the slider to **60** and both quotes come to ¥1,680. The reply button now offers to ask how the two printing methods differ.

<p align="center">
  <img src="./release/previews/print-80.png" width="48%" alt="At 80 copies, offset printing costs ¥2,000 and digital printing costs ¥2,240.">
  <img src="./release/previews/print-60.png" width="48%" alt="At 60 copies, both quotes are ¥1,680. The reply button offers to ask about the difference in quality.">
</p>

The example runs locally without an AI connection. For your own mail, choose [**Design an action**](./docs/ai-actions.md#request-a-custom-tool) and tell the AI what you want to compare.

## Privacy and Sync

- **Mailbox access.** The Windows app uses read-only IMAP access and sends via SMTP. Read status, stars, archiving, and drafts stay on this device. [Local storage](./docs/guide.md#local-data)
- **AI is off by default.** In **Settings → AI actions**, connect a ChatGPT plan or OpenAI API key with GPT-6.3 Astra access. Once connected, Tudo Mail automatically sends the subject and excerpts of eligible new messages to OpenAI. Detected sign-in and pickup codes stay local. [What gets shared?](./docs/ai-actions.md#what-leaves-your-device)

## Preview features

The Windows preview includes the following features. Tudo Mail now uses `0.x` version numbers during development. This preview follows the earlier `1.x` builds.

**Original formatting.** Read originals and translations with the same headings, tables, buttons, and inline images. On Windows, choose **Show images** for one message or opt in under **Settings → Mail → Automatically show external images**. Direct image requests can reveal your IP address and when you opened a message. Open an older synced message to retrieve its layout, or reimport the original `.eml` file to restore formatting.

**Two-way translation.** In **Settings → Two-way translation**, set your reading language to English and your reply language to **Match incoming message**. Read a Japanese email in English, write back in English, then select **Preview translation** to check the Japanese reply. **Show original** brings back the incoming message.

Translation is off by default. Translating real mail requires an AI connection. OpenAI may receive message text and, when you pause typing, your reply draft. Usage counts toward your ChatGPT plan or is billed through the OpenAI API.

<details>
<summary><b>How do I translate older mail?</b></summary>

- **One message.** With automatic translation off or **Keep original** selected, open a message and choose **Translate to**. Use **Translate again** in the message menu for a fresh translation. You can reply to older mail with **Match incoming message** without translating the original first.
- **All accounts.** Enable two-way translation, pick a reading language, and choose **Translate older mail**. This sends eligible local messages from every account to OpenAI, including archived and sent mail. It skips Trash, drafts, detected sensitive mail, and messages already translated into that language. Closing Settings keeps the batch running. You can pause and resume it there.

</details>

## Build from Source

With Node.js 24 and npm installed, run these commands from the repository root.

```sh
npm ci
npm run desktop
```

[Build and test](./docs/development.md) · [User guide](./docs/guide.md) · [Keyboard shortcuts](./docs/guide.md#keyboard-shortcuts) · [User stories](./docs/user-stories.md)

## License

Tudo Mail is available under the [MIT License](./LICENSE). [Third-party code and assets](./docs/development.md#credits) retain their respective licenses.
