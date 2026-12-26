<div align="center">
  <h1><img src="./release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tudo Mail</h1>
  <p><b>Open-source email for Windows. One to-do list for replies and follow-ups across your inboxes.</b></p>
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

> **18 messages, 3 things to do.** Copy a GitHub code, reply to Mia’s invitation, and review an offer for Claude API credits. Newsletter highlights sit below the list.

Each card in **Today** gives you one next step. Open it to check the original email, snooze it for later, or mark it done. With [AI actions](./docs/ai-actions.md#what-you-see-in-today) enabled, Tudo Mail can pick out requests and deadlines and draft replies for you to review.

## Try the demo

Open the [offline demo](./release/Tudo%20Mail.html) on GitHub, choose **Download raw file**, then open the saved HTML file in your browser. The Windows app starts with the same sample inbox. No sign-in or AI connection is needed. Replies and applications are simulated.

### Reply in another language

Mia wants to know if you can join Friday’s review. Try answering in English and previewing what she would receive in Japanese.

1. In **Settings**, turn on **Two-way translation**. Choose **English** for reading and **Japanese** for replies.
2. In **Today**, find Mia’s invitation. Choose **Reply → Reply suggestions → I’ll be there**.
3. Select **Preview translation** to compare the draft with the Japanese text before sending.

![Mia’s review invitation with an English draft and the Japanese reply the recipient would see](./release/previews/reply.png)

The demo translates Mia’s built-in suggestions. For your own messages, [connect AI on Windows](./docs/ai-actions.md#connect-on-windows). Choose **Match incoming message** to follow the sender’s language, or select a language for one reply.

### Will next month’s invoice use the new name?

In **Inbox**, [List](./release/previews/inbox.png) shows each email separately. Switch to [People](./release/previews/chats.png) and open **Claude**. You’ll see six messages across three addresses, including a developer invitation.

Select **Invoice details** to open the four related messages in [Topics](./release/previews/topics.png). The last reply confirms that future invoices will use **Harbor Studio** automatically. Click any message to read the original.

### Compare two print quotes

Switch to **简体中文** in **Settings → Language**. At the bottom of **今天** (Today), choose **体验 AI 操作 → 试用按需工具** and open **这批画册怎么印更划算？**

At **80 copies**, offset printing saves ¥240. Move the slider to **60** and both quotes come to ¥1,680. The suggested reply changes from asking for an offset quote to asking how the two methods differ.

<p align="center">
  <img src="./release/previews/print-80.png" width="48%" alt="At 80 copies, offset costs ¥2,000 and digital costs ¥2,240.">
  <img src="./release/previews/print-60.png" width="48%" alt="At 60 copies, both cost ¥1,680. The reply button asks about the difference.">
</p>

This example runs locally. On your own mail, [Design an action](./docs/ai-actions.md#request-a-custom-tool) lets you ask AI for a comparison, calculator, or checklist you can review alongside the email.

## Use your own inbox

1. **Install on Windows x64.** Choose the installer or portable ZIP from the [preview release](https://github.com/bycht/tudomail/releases/tag/v0.14.4). Both are unsigned. [Verify the SHA-256 checksum](./docs/guide.md#get-started). For the ZIP, extract the whole folder and open `Tudo Mail.exe`.
2. **Connect an account.** Choose **Add account**, enter your address and app password or authorization code, then select **Connect account**. Your provider must allow password-based IMAP and SMTP over TLS. OAuth-only mailboxes are unsupported. You can also [import mail](./docs/guide.md#import-mail) with `Ctrl+O`.
3. **Bring accounts together.** Add another mailbox in **Settings → Mail accounts**. Each starts with its 50 newest messages. Filter by account, [set up a sending address](./docs/guide.md#your-own-domain), or load older mail. Replies default to the receiving address.

**Upgrading from an earlier build?** The project switched to `0.x` during development. The linked preview is newer than the old `1.x` builds. Quit the old app first. Extracting the ZIP to a separate folder keeps the previous installation intact. Both builds share the same local mail profile.

## Working with mail

| Task | How it works |
| --- | --- |
| Copy a sign-in code | Click the Windows notification to copy a new code without showing the digits in the alert. Keep Tudo Mail open or minimized. |
| Read a formatted email | Resize the reading pane. Tables, buttons and embedded images stay in place when you switch between the original and translation. A plain-text view is also available. |
| Follow up on a request | Before sending, choose [Remind me if no reply](./docs/guide.md#codes-and-follow-ups) for 1, 3 or 7 days. A matching reply cancels the reminder. Tudo Mail never sends a follow-up on its own. |
| Find an exchange | In People, rename a contact, change a picture, or merge and separate addresses. Use `Ctrl+K` to search by attachment name. |
| Catch up on newsletters | [Briefing](./release/previews/briefing.png) groups updates by publication. Open a highlight to read the issue or [manage subscriptions](./docs/guide.md#briefing) in batches. |

## Privacy and sync

- **Mail.** Windows reads mail over IMAP and sends via SMTP. Read status, stars, archiving and drafts stay on this device. External images are off by default. Loading one may reveal your IP address and when you read a message. [Storage and sync](./docs/guide.md#local-data)
- **AI actions.** Off by default. Connect a ChatGPT plan or OpenAI API key with GPT-6.3 Astra access. Once connected, Tudo Mail sends the subject and excerpts of eligible new messages to OpenAI. Recognized sign-in and pickup codes stay local. [What gets shared](./docs/ai-actions.md#what-leaves-your-device)
- **Translation.** Off by default. When enabled for real mail, OpenAI may receive new, recent and opened messages, plus reply drafts when you pause typing. You can also translate [one older message or a batch across accounts](./docs/ai-actions.md#older-mail). ChatGPT plan usage or API charges apply.

## Build from source

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run desktop
```

The overview screenshots and offline demo follow `main`. A grouped conversation now shows the group picture with a smaller badge for the individual sender. This change is in the source code and offline demo only.

[Build and test](./docs/development.md) · [User guide](./docs/guide.md) · [Keyboard shortcuts](./docs/guide.md#keyboard-shortcuts) · [User stories](./docs/user-stories.md)

Tudo Mail is available under the [MIT License](./LICENSE). [Third-party code and assets](./docs/development.md#credits) retain their own licenses.
