# Breeze Mail

Bring your mailboxes together on Windows. Read one inbox, see which messages need a decision in Today and reply from the right address.

**[Download for Windows x64](https://github.com/okht/breezemail/releases/latest)** · [Offline HTML](./release/Breeze%20Mail.html) · [User stories](./docs/user-stories.md)

![Breeze Mail in light mode during the evening](./release/previews/evening.png)

[Morning](./release/previews/day.png) · [Dark mode](./release/previews/dark.png) · [Narrow screen](./release/previews/mobile.png)

## Get started

Download the Windows installer from [Releases](https://github.com/okht/breezemail/releases/latest). Run the installer and open **Breeze Mail** from the Start menu. To use the standalone build, extract the Windows zip first and open `Breeze Mail.exe`. Keep its folder together. Both builds include their own runtime.

The current Windows build is unsigned. Download it from this repository and compare the SHA-256 checksum with the one attached to the release.

On first launch, choose **Add account** for your own mail or try the demo. **Settings → Reset demo inbox** only affects the demo.

| In Today | Try this |
| --- | --- |
| Sign-in code | Copy the code and paste it into search to check the leading zero. Choose **New code** if the demo code has expired. |
| Request | Open Mia’s reply editor. Pick a suggestion, edit it and close the editor. Your draft will be waiting when you come back. |
| Offer | Review the amount and deadline, confirm the demo application and check the receipt. |
| Newsletters | Review seven lists from eight messages. Uncheck one to keep it. A second confirmation stays in To do until you finish it. |

The greeting follows your device clock. Click the icon beside your name to switch between light and dark modes, or choose **System** in **Settings → Appearance**.

## Connect your mail on Windows

Select **Add account** or open **Settings → Mail accounts**. Enter your address, use your provider’s app password or authorization code and choose **Connect account**. Breeze verifies both IMAP and SMTP without sending a test message. Add another address from the same panel.

[Unified inbox](./release/previews/unified.png) · [Mail accounts](./release/previews/accounts.png) · [Choose a sender](./release/previews/sender.png) · [Snooze](./release/previews/snooze.png)

### Your own domain

| What you have | How to connect |
| --- | --- |
| A hosted mailbox for your domain | Add the full address. Check the suggested servers. If needed, open [**Server settings**](./release/previews/custom.png), choose the hosting provider or select **Other (IMAP)**. Expand **Login and sender** for a separate username or SMTP password. |
| An address that forwards into another inbox | Connect the receiving inbox. In **Mail accounts**, use its **More actions → Add sending address**. Enter the domain address and select the authorized sending account or **Other SMTP server**. Leave forwarding in place with your provider. |
| A domain without mail service | Set up hosting or forwarding with your provider first. Sending also needs an SMTP service that permits the address. |

Breeze tries a local copy of [Thunderbird’s server directory](https://github.com/thunderbird/autoconfig) first. For other domains it checks public mail service records, recognized hosting providers and HTTPS configuration on the domain. Lookups use the domain only. The app sends credentials to the configured servers when you choose to connect. Review their names before connecting. See [how discovery works](./docs/mail-client.md).

Use a provider that accepts password-based IMAP and SMTP over TLS. See [Google app passwords](https://support.google.com/mail/answer/185833), [iCloud settings](https://support.apple.com/en-us/102525), [Fastmail settings](https://www.fastmail.help/hc/en-us/articles/1500000279921-IMAP-POP-and-SMTP) and [Alibaba Mail settings](https://help.aliyun.com/zh/document_detail/36576.html). Your plan or organization may restrict access. OAuth-only mailboxes, including [Outlook.com](https://support.microsoft.com/en-us/outlook/pop-imap-and-smtp-settings-for-outlook-com), need a sign-in flow that this version does not support.

### One inbox, several sending addresses

- **Inbox**, **Today**, search and unread counts cover all connected accounts. Each starts with its newest 50 messages. Choose **Load earlier mail** for older pages. Matching duplicate deliveries share one item. IMAP IDLE brings in new mail while the app is running, with periodic checks for other servers.
- **Compose** uses your default sender. **Reply** uses the receiving account or a matching sending address from the original To or Cc fields. Check **From** when a forwarding service rewrites these fields. A paused or missing saved sender requires a new selection. The provider makes the final decision about permitted senders.
- Separate up to 50 different addresses with commas. Expand **Cc / Bcc** for copies. Attach up to 10 files totaling 15 MB. **Send** or **Ctrl+Enter** submits the message to the provider. If it accepts only some recipients, the remaining addresses stay in an editable draft. A server’s acceptance does not guarantee delivery.
- Inbox access is read-only. Read state after download, stars, archive, trash, rules, drafts, and sent copies are local. Changes in other clients do not update those saved copies. Incoming messages over 32 MB or with unreadable bodies show header information. Save supported attachments from the reader while the original is still available. Sent copies retain attachment names.
- Open **Mail accounts** to change the default sender, edit credentials, pause sync or remove an account. Removal clears its credentials and downloaded mail from this device, keeping shared copies, drafts and sent records. It leaves server mail alone. Windows protects stored passwords with Electron safeStorage. Local message text and drafts use the app’s IndexedDB storage.

## Language

Open [**Settings → Language**](./release/previews/language.png) or press **Ctrl+,** and choose **English**, **简体中文** or **日本語**. English is the default. Both inboxes use your selection immediately. It is remembered on this device. [Chinese preview](./release/previews/zh-CN.png) · [Japanese preview](./release/previews/ja.png)

Built-in examples, dates and controls follow the selected language. Imported messages, draft text and saved AI titles stay as they were. New AI requests ask for headings in the selected language and replies in the source language. Switching languages never triggers a new request.

## Connect AI on Windows

Open **Settings → AI actions** once. Choose a connection and decide whether to include eligible messages already in your local inbox. Existing mail is excluded by default. Eligible new mail is processed automatically. Initial downloads and earlier pages stay local unless explicitly included when you connect AI.

| Connection | Setup | Usage |
| --- | --- | --- |
| [Subscription](./release/previews/subscription.png) | Choose **Continue with ChatGPT** and approve plan access in your browser. | Eligible requests use your [ChatGPT plan or credits](https://developers.openai.com/siwc/token-sharing-open-source). You can manage limits in [ChatGPT settings](https://chatgpt.com/settings/usage). |
| [API key](./release/previews/key.png) | Select OpenAI or Anthropic, paste your own key, choose **Check key**, select a model, then choose **Connect API key**. | Your provider bills the selected key separately. Claude uses the [Anthropic API](https://code.claude.com/docs/en/legal-and-compliance). |
| Compatible API | Under **API key**, select **OpenAI-compatible** and enter your trusted base URL and key. | Your service must support model listing and JSON responses through Chat Completions. Use HTTPS or an HTTP server on the loopback interface. |

**Check key** reads the provider’s model catalog without sending any mail. It cannot verify remaining inference credit. You can change models, switch connections or disconnect in Settings. A failed switch leaves the previous connection saved. Usage limits pause requests until you resume. Breeze Mail never switches billing methods automatically.

### What you see in Today

An invitation can include time choices with a prepared reply for each one. A request for several documents can have a checklist. A travel change can show both platforms and a copyable booking reference. The provider proposes structured data and the app renders it with the same controls used throughout Today. There is no generation step in the reader.

![Example of prepared cards using fictional messages](./release/previews/prepared.png)

Check details against **View email** before acting. Choose **More actions → Not an action** to remove a mistaken suggestion from Today and keep the message in Inbox. Your draft, checklist progress and completed cards stay on this device.

### What leaves your device

- AI is optional and starts disconnected. The sample inbox, web app and offline HTML work locally. The desktop client keeps detected codes, offers and newsletter grouping on the existing local path.
- When connected, Breeze Mail checks eligible local inbox messages individually. Each request contains a subject and up to 6,000 characters of current message text. It removes common quoted history, masks recognized addresses and links, and skips recognized credentials and sign-in codes. These filters can miss sensitive information. Only connect a provider you trust with your mail.
- Attachments, attachment names, drafts, sender headers and mailbox passwords are excluded from the request. The provider’s terms apply. Generated data cannot set a recipient, run a script, choose a destination URL or send an email.
- Windows protects saved connection credentials with Electron safeStorage. Disconnecting removes local tokens or the key and preserves prepared cards. A saved ChatGPT registration can be reused for that account. If remote sign-out cannot be confirmed, review app access in ChatGPT.
- Results and no-action decisions are cached with the message. Unusable responses leave the original local classification in place. Three consecutive unusable responses pause the queue. The model may still make mistakes.

## Import without connecting an account

Press **Ctrl+O** or select **Import mail**. Preview each message before saving it. Repeated imports skip duplicates.

- **Files** accepts .eml messages and UTF-8 .txt files by drag and drop or file picker. Each batch can contain 50 files and up to 40 MB, with an 8 MB limit per message.
- **Paste** accepts the body of a message or raw email with headers. Sender and subject are optional.
- **Mailbox** reads up to ten recent inbox messages with IMAP in read-only mode. The limit is 24 MB per fetch and 8 MB per message. The app reports skipped messages. This one-time preview does not start background sync.

| Provider | Address suffix | IMAP endpoint |
| --- | --- | --- |
| Gmail | gmail.com | imap.gmail.com |
| iCloud | icloud.com | imap.mail.me.com |
| QQ Mail | qq.com | imap.qq.com |
| NetEase 163 | 163.com | imap.163.com |

For this one-time preview, enable IMAP and use a provider-issued app password or authorization code. Breeze uses it for this request and discards it.

### What happens on this device

- Local rules find requests, codes, offers and newsletters in English, Simplified Chinese and Japanese. If the suggested action is wrong, change the message type in the original. You can use all local rules with AI disconnected.
- The reader displays plain text and blocks remote images. It keeps up to 120,000 characters of body text, message metadata and attachment names. Keep your original messages and attachments.
- Demo send, apply and unsubscribe actions are simulations. For real messages, review the destination first. The connected desktop app sends via SMTP. Without a connected mailbox, imported messages can open a draft in your default mail app. Provider sites handle applications and unsubscribe requests. Marking an action done affects your local copy.
- **Auto-archive** moves selected newsletters and future imports from the same list into Archive. Removing a rule from Settings leaves older messages in Archive. The original mailbox is unchanged.
- Snoozed items return when they are due or when you reopen the app. No background service runs after you quit.
- Each desktop profile, browser origin and standalone HTML file keeps its own IndexedDB data. There is no cloud sync or extra database encryption. Clearing app or site data removes saved copies, drafts and preferences.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+K or / | Search |
| Ctrl+N or C | Compose |
| Ctrl+O | Import mail |
| Ctrl+, | Settings |
| F, then ← or → | Focus on one action and move between actions |
| Ctrl+Enter | Send from the editor |
| 1, 2, 3 | Today, Inbox, Starred |
| [ | Toggle the sidebar |
| Esc or ? | Close a panel or view all shortcuts |

## Build from source

Use Node.js 24 and npm. The isolated mail transport tests use OpenSSL 3 from PATH or the standard Git for Windows installation. Start with `npm ci`. The desktop commands compile the shared interface and the Electron main process. The first build downloads Electron and the installer tools.

| Command | Purpose |
| --- | --- |
| `npm run check` | Check TypeScript |
| `npm test` | Test actions, import, migration, account access, background preparation and desktop safeguards |
| `npm run desktop` | Build and launch the desktop client |
| `npm run dist:win` | Create the Windows x64 installer and unpacked app under `output/win` |
| `npm run dev` | Run the web interface on port 5273 |
| `npm run build` | Build the web app and a self-contained HTML file |
| `npm start` | Serve the web build on [localhost](http://127.0.0.1:5274/) with IMAP preview |

For the optional local web app, first build it and then run [Start web service.cmd](./release/Start%20web%20service.cmd) on Windows. Use [Open web app.url](./release/Open%20web%20app.url) to return. Restart that service after rebuilding. The offline HTML file needs no server and supports file and paste imports.

The desktop app serves only bundled assets on its private application origin. The [main process](./desktop/main.ts) handles mail fetching and validated external handoffs through a [small preload bridge](./desktop/preload.ts). A ChatGPT sign-in temporarily opens an OAuth callback on 127.0.0.1. The app closes it on completion, cancellation or timeout. See the [Electron security guide](https://www.electronjs.org/docs/latest/tutorial/security) and [custom window controls](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar).

[Mail decisions](./src/model.ts) · [Message parsing](./src/parse.ts) · [Storage and undo](./src/store.ts) · [Connected mail](./desktop/mail/service.ts) · [One-time preview](./server/imap.ts) · [AI connections](./desktop/ai/service.ts) · [Card validation](./src/prepared.ts) · [Tests](./tests)

## Credits

Interface icons and the app tile use [Kubai Icons](https://icons.kubai.design/). Sender marks are from Simple Icons and LobeHub. The typeface is Inter. The sample portrait is generated artwork. Demo identities, offers and outcomes are fictional. Mail server settings include filtered [Thunderbird ISPDB data](./desktop/mail/ispdb.json) under [MPL 2.0](./desktop/mail/ISPDB-LICENSE.txt). The builds include third-party notices.
