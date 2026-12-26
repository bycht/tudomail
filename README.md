<div align="center">
  <h1><img src="./release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tudo Mail</h1>
  <p><b>An open-source AI email client built around tasks and conversations.</b></p>
  <p><a href="#mailos">mailOS</a> · <a href="#ai-actions">AI Actions</a> · <a href="#two-way-translation">Translation</a> · <a href="#conversation-mode">Conversations</a></p>
  <p><a href="https://github.com/bycht/tudomail/releases/tag/v0.14.4">Windows preview</a> · <a href="#get-started">Try the demo</a> · <a href="./README.zh-CN.md">简体中文</a></p>
  <a href="./package.json"><img src="https://img.shields.io/badge/preview-0.14.4-287B65?style=flat-square" alt="Preview 0.14.4"></a>
  <a href="./docs/guide.md#get-started"><img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" alt="Windows x64"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT license"></a>
</div>

## mailOS

**One workspace for all your mailboxes.** Start in **Today** with the messages that need a reply or a follow-up. Open **Inbox** to find the original email. When you have time to read, catch up on newsletters by publication in [Briefing](./release/previews/briefing.png).

The sample inbox has **18 messages and 3 things to do**. Copy a GitHub sign-in code, reply to Mia’s invitation, and decide whether to apply for Claude API credits. Each card highlights one next step. Open it to check the original email.

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/mobile-dark.png">
    <source media="(max-width: 600px)" srcset="./release/previews/mobile.png">
    <source media="(prefers-color-scheme: dark)" srcset="./release/previews/dark.png">
    <img src="./release/previews/day.png" width="1000" alt="Today shows a sign-in code, a review invitation and a credit offer above the newsletter briefing.">
  </picture>
</p>

Waiting on someone else? Choose [Remind me if no reply](./docs/guide.md#codes-and-follow-ups) before sending and pick 1, 3 or 7 days. A matching reply cancels the reminder. Tudo Mail never sends a follow-up on its own.

## AI Actions

**Pick two seats right in Today.** Your coworker Wang Ning has set aside two tickets for Friday’s comedy show and wants to know where you and a friend would like to sit. Click **B3** and Tudo Mail selects **B4** next to it. Choose **拟一封选座回信** to put both seat numbers in a draft you can review before sending.

<p align="center">
  <picture>
    <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/seat-card-mobile-dark.png">
    <source media="(max-width: 600px)" srcset="./release/previews/seat-card-mobile.png">
    <source media="(prefers-color-scheme: dark)" srcset="./release/previews/seat-card-dark.png">
    <img src="./release/previews/seat-card.png" width="822" alt="Wang Ning’s message about Friday’s comedy show in Today, with B3 and B4 selected and options to draft a reply or mark it as needing no reply.">
  </picture>
</p>

Try this card in the Simplified Chinese [offline demo](#get-started). On your own mail, [AI Actions](./docs/ai-actions.md#what-you-see-in-today) can identify requests and deadlines. To request a custom tool like this chart, open the email, choose [Design an action](./docs/ai-actions.md#request-a-custom-tool) and describe what you need.

## Two-way translation

**Read and write in your own language.** Mia wants to know if you can join Friday’s review. Write your answer in English and preview the Japanese text she’ll receive before you send it.

![An English draft for Mia with the outgoing Japanese translation directly below it.](./release/previews/reply.png)

Set your [reading and reply languages](./docs/ai-actions.md#two-way-translation) separately. Switch between the original and the translation with tables, buttons and inline images in place. **Match incoming message** follows the language of the specific email you’re answering. You can also choose a different language for just one reply.

## Conversation mode

**Follow a person across addresses or focus on one discussion.** In **People**, you can group several addresses for a person or organization. Open Claude to see support replies, billing notices, a developer invitation and your own messages in chronological order.

![The Claude conversation in People shows six messages across three addresses, with a link to the four-message invoice discussion.](./release/previews/chats.png)

Will next month’s invoice use the new name? Select **Invoice details** to narrow six messages down to the four related ones in [Topics](./release/previews/topics.png). The last reply confirms that future invoices will use **Harbor Studio** automatically. Open any bubble to read the original email or [reply to that specific message](./docs/guide.md#inbox-views).

## Get started

**Try the sample inbox.** Open the [offline demo](./release/Tudo%20Mail.html) on GitHub, select **Download raw file**, and open the saved HTML file in your browser. The Windows app starts with the same sample inbox. No sign-in or AI connection is needed. Sending and applications are simulated.

<details>
<summary>Try picking seats, translating a reply and finding an invoice</summary>

| Example | Where to find it |
| --- | --- |
| Comedy show seats | Choose **简体中文** in **Settings → Language**. At the bottom of **今天** (Today), choose **体验 AI 操作 → 试用按需工具**. Find **周五晚的脱口秀选座** from **王宁**, pick **B3** and choose **拟一封选座回信** to draft your reply. |
| Two-way translation | In English, turn on **Settings → Two-way translation**. Read in English and reply in Japanese. In **Today**, find Mia’s invitation and choose **Reply → Reply suggestions → I’ll be there → Preview translation**. The offline demo translates only Mia’s built-in reply suggestions. |
| Invoice conversation | In **Inbox**, switch from **List** to **People**, open **Claude**, then choose **Invoice details**. |

</details>

The screenshots and offline demo follow `main`. The Windows preview uses an earlier sample email that you open to pick seats. Grouped conversations in that build don’t yet show a separate sender badge.

**Connect your own mail.** Download the Windows x64 installer or portable ZIP from the [preview release](https://github.com/bycht/tudomail/releases/tag/v0.14.4). Both are unsigned. [Verify the SHA-256 checksum](./docs/guide.md#get-started). For the ZIP, extract the whole folder and open `Tudo Mail.exe`. [Add an account](./docs/guide.md#connect-your-mail-on-windows) with your provider’s app password or authorization code. Your provider must support password-based IMAP and SMTP over TLS. OAuth-only mailboxes are unsupported.

## Data and privacy

- **Local storage.** Tudo Mail reads mail over a read-only IMAP connection and sends via SMTP. Read status, stars, archiving and drafts stay on this device. External images are off by default. [Storage and sync](./docs/guide.md#local-data)
- **AI Actions and two-way translation are off by default.** On Windows, [connect a ChatGPT plan or OpenAI API key](./docs/ai-actions.md#connect-on-windows) with GPT-6.3 Astra access to use them on your own mail. ChatGPT plan usage or API charges apply.
- **What reaches OpenAI?** AI Actions sends the subject and excerpts of eligible new messages. Recognized sign-in and pickup codes stay local. With translation enabled, OpenAI may receive new, recent and opened messages, plus reply drafts when you pause typing. [Data sharing and controls](./docs/ai-actions.md#what-leaves-your-device)

## Run from source

Use Node.js 24 and npm. Run these commands from the repository root.

```sh
npm ci
npm run desktop
```

[Build and test](./docs/development.md) · [User guide](./docs/guide.md) · [Keyboard shortcuts](./docs/guide.md#keyboard-shortcuts) · [User stories](./docs/user-stories.md)

Tudo Mail is available under the [MIT License](./LICENSE). [Third-party code and assets](./docs/development.md#credits) retain their own licenses.
