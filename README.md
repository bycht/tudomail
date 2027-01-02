<div align="center">
  <h1><img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/mascot.svg" width="80" align="middle" alt=""><br>Tako Mail</h1>
  <p><b>An open-source AI email client that lets you act on mail where you read it.</b></p>
  <p><a href="#mailos">mailOS</a> · <a href="#ai-actions">AI Actions</a> · <a href="#two-way-translation">Translation</a> · <a href="#conversations-and-topics">Conversations</a></p>
  <p><a href="https://github.com/bycht/tudomail/releases/tag/v0.14.4">Windows preview</a> · <a href="#get-started">Try the demo</a> · <a href="./README.zh-CN.md">简体中文</a></p>
  <a href="./package.json"><img src="https://img.shields.io/badge/preview-0.14.4-0A73FB?style=flat-square" alt="Preview 0.14.4"></a>
  <a href="./docs/guide.md#get-started"><img src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square" alt="Windows x64"></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue?style=flat-square" alt="MIT license"></a>
</div>

## mailOS

**One workspace for all your mailboxes.** In **Today**, every email that needs something from you is a card, sorted into today, this week and later. Copy a code, choose a time, pick a poster or confirm a sign-in right on the card. Open it to check the original email. Go to **Inbox** to look things up, and to [Subscriptions](https://github.com/bycht/tudomail/blob/tako-ui/release/previews/subscriptions.png) when you have time to read. Each newsletter leads with the one line that matters.

The sample mailbox has **12 things to do and 4 on hold**. Copy a GitHub sign-in code, answer Mia’s invitation and pick two seats for Friday’s comedy show.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/today-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/today.png" width="1000" alt="Today has three columns: today, this week and later on. The cards hold a sign-in code, a sign-in check, a seat plan, two times to choose from, three posters and an invitation.">
  </picture>
</p>

Replied, paid or ticked off all mean finished. The email leaves the inbox and goes to **Done**. When the other side writes again, it comes back by itself.

Waiting on someone else? Click the bell while you write and choose [a reminder](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md#codes-and-reminders) after 1, 3 or 7 days without an answer. A matching reply cancels it. Tako Mail never sends a follow-up on its own.

## AI Actions

**Pick two seats right on the card.** Your coworker Wang Ning has set aside two tickets for Friday’s comedy show and wants to know where you and a friend would like to sit. Click **B3** and **B4** next to it is selected too. The reply is written as you pick. Check it and choose **Send**.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/seats-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/seats.png" width="406" alt="Wang Ning’s seat card with B3 and B4 selected. Below it, a drafted reply: We’ll take B3 and B4. Could you pass that on to the box office? Thanks!">
  </picture>
</p>

There are 32 kinds of cards, from expenses, new times and quotes to boarding passes, refunds and contracts. Once you [connect AI](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#connect-on-windows), it reads new mail, chooses a kind and fills in the times, amounts and options from the email. For anything else, open the email, choose [Make a tool](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#make-a-tool) and say what you want in one sentence.

## Two-way translation

**Read and write in your own language.** Mia asks in Japanese whether you can join Friday’s review. Choose **Join** and the card says “Friday at 2 works for me. See you there!”, with the Japanese text she will get right below. Change a word and the translation follows.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/reply-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/reply.png" width="1000" alt="The invitation translated into English on the left. On the right, the card with an English reply and the Japanese text Mia will get.">
  </picture>
</p>

Translations keep tables, buttons and pictures in place, and the original is one click away. Replies go out in [the language of the email you answer](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#two-way-translation). You can choose another one for a single reply.

## Conversations and topics

**Follow a person across addresses, or one matter across people.** Switch the inbox to **Conversations** to see everything with a person or organization in one line, even when they write from several addresses. Open Claude to find support replies, billing notices, a developer invitation and your own messages in order.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/conversations-dark.png">
    <img src="https://raw.githubusercontent.com/bycht/tudomail/tako-ui/release/previews/conversations.png" width="1000" alt="Six messages with Claude. The line on top holds the outcome, and the tabs below narrow the view to one subject.">
  </picture>
</p>

Will next month’s invoice use the new name? The line on top already says so: future invoices use **Harbor Studio**, nothing else to set up. Choose **Change the name on my invoice** to read only how that was settled. [Topics](https://github.com/bycht/tudomail/blob/tako-ui/release/previews/topics.png) puts what different people say about one matter into a single row.

## Get started

**Try the sample mailbox.** Open the [offline demo](https://github.com/bycht/tudomail/blob/tako-ui/release/Tako%20Mail.html) on GitHub, select **Download raw file**, and open the saved HTML file in your browser. No sign-in or AI connection is needed. Sending and applying are simulated.

<details>
<summary>Try picking seats, translating a reply and making a tool</summary>

| Example | Where to find it |
| --- | --- |
| Seats | In **Today**, find **Comedy show seats** from Wang Ning, pick B3 and choose **Send**. |
| Translation | Open **Home page review** from Mia, choose **Show original** to see the Japanese, then **Join** to see what she will get. |
| A tool made on the spot | Open **Renewal not paid** from Northshore Cloud, choose **Make a tool**, take a suggestion and drag the number of people. |
| Conversations | In **Inbox**, choose **Conversations**, open Claude, then **Change the name on my invoice**. |

</details>

The screenshots and the offline demo show the new interface, which is still in [#1](https://github.com/bycht/tudomail/pull/1). `main` and the 0.14.4 preview have the previous interface and the previous name, Tudo Mail, with [their own guide](./docs/guide.md). The new interface ships with the next preview.

**Connect your own mail.** Download the Windows x64 installer or portable ZIP from the [preview release](https://github.com/bycht/tudomail/releases/tag/v0.14.4). Both are unsigned. [Verify the SHA-256 checksum](./docs/guide.md#get-started). For the ZIP, extract the whole folder and open the program inside. [Add a mailbox](./docs/guide.md#connect-your-mail-on-windows) with your provider’s app password or authorization code. Your provider must support password-based IMAP and SMTP over TLS. Mailboxes that only allow OAuth, such as Outlook, are unsupported.

## Data and privacy

- **Local storage.** Tako Mail reads mail over a read-only IMAP connection and sends via SMTP. Read status, stars, finished mail and drafts stay on this device. Pictures from outside are not loaded by default. [Storage and sync](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md#local-data)
- **AI is not connected by default.** On Windows, [connect a ChatGPT plan or OpenAI API key](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#connect-on-windows) with GPT-6.3 Astra access to get cards and translations for your own mail. ChatGPT plan usage or API charges apply. Sign-in and pickup codes are recognized on your device without it.
- **What reaches OpenAI?** The subject and the first 6,000 characters of an email, the full text of mail that is translated, and replies that go out in another language. Attachments and recognized codes are never sent. [Data sharing and controls](https://github.com/bycht/tudomail/blob/tako-ui/docs/ai-actions.md#what-leaves-your-device)

## Run from source

Use Node.js 24 and npm. Run these commands from the repository root. The new interface is on the `tako-ui` branch. Without the first line you get the previous one.

```sh
git switch tako-ui
npm ci
npm run desktop
```

[Build and test](./docs/development.md) · [User guide](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md) · [Keyboard shortcuts](https://github.com/bycht/tudomail/blob/tako-ui/docs/guide.md#keyboard-shortcuts) · [User stories](https://github.com/bycht/tudomail/blob/tako-ui/docs/user-stories.md)

Tako Mail is available under the [MIT License](./LICENSE). [Third-party code and assets](./docs/development.md#credits) retain their own licenses.
