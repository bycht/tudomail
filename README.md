# <img src="./release/previews/mascot.svg" width="40" align="middle" alt=""> Tudo Mail

Read email by message, topic, or person. Tudo Mail brings your accounts together on Windows, with optional AI to spot requests and deadlines.

**[Download for Windows](https://github.com/bycht/tudomail/releases/latest)** · [Demo](#try-the-demo) · [中文](./README.zh-CN.md)

<picture>
  <source media="(max-width: 600px) and (prefers-color-scheme: dark)" srcset="./release/previews/mobile-dark.png">
  <source media="(max-width: 600px)" srcset="./release/previews/mobile.png">
  <source media="(prefers-color-scheme: dark)" srcset="./release/previews/dark.png">
  <img src="./release/previews/day.png" alt="Today shows three actions from 18 sample emails. Copy a code, reply to an invitation and apply for API credits.">
</picture>

## Start with Today

In the demo, 18 emails leave you with three things to do. Copy a sign-in code, reply to Mia’s invitation, and apply for API credits. [Briefing](./release/previews/briefing.png) collects the latest newsletter highlights.

[AI actions](./docs/ai-actions.md) can summarize a message without adding a task. When something needs your attention, **Today** shows one next step. Comparing two print quotes? Ask AI for a calculator, then change the quantity to see which costs less.

## Try the demo

The app opens with sample mail. To try it in a browser, select **Download raw file** on the [offline demo](./release/Tudo%20Mail.html) and open the saved HTML. No account required.

**Will the new studio name appear on next month’s invoice?** Find out in **Inbox**.

1. **[List](./release/previews/inbox.png)** opens by default, with one row per email.
2. Switch to **[People](./release/previews/chats.png)** and open **Claude**. Six messages across three addresses appear in one chat, including your replies.
3. Select **Invoice details** to switch to **[Topics](./release/previews/topics.png)**. The four messages about the name change include the answer.

## Connect your mail

- [Verify the download](./docs/guide.md#get-started) before running the Windows x64 installer or extracting the portable ZIP. Both builds are unsigned. For the ZIP, run `Tudo Mail.exe` from the extracted folder.
- Choose **Add account** for IMAP and SMTP, or [import mail](./docs/guide.md#import-mail). Read status, stars and archiving stay on this device.
- AI is off by default. Connect a ChatGPT plan or OpenAI API key with GPT-6.3 Astra access in **Settings → AI actions**. Detected sign-in and pickup codes stay local. [What gets shared?](./docs/ai-actions.md#what-leaves-your-device)

[User guide](./docs/guide.md) · [Build](./docs/development.md) · [User stories](./docs/user-stories.md) · [Credits](./docs/development.md#credits)

## License

Tudo Mail is available under the [MIT License](./LICENSE). [Third-party code and assets](./docs/development.md#credits) retain their respective licenses.
