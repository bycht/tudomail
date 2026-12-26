# Tudo Mail

Bring your mailboxes together on Windows. Read individual emails or follow a conversation in Inbox, scan newsletter updates in Briefing and use Today for messages that need a decision.

**[Download for Windows x64](https://github.com/bycht/breezemail/releases/latest)** · [Offline HTML](./release/Tudo%20Mail.html) · [User stories](./docs/user-stories.md)

![Tudo Mail in light mode during the evening](./release/previews/evening.png)

[Morning](./release/previews/day.png) · [Dark mode](./release/previews/dark.png) · [Narrow screen](./release/previews/mobile.png) · [App icon](./release/previews/app-icon.png) · [Logo motion](./release/previews/logo-motion.gif)

## Get started

Download the Windows installer from [Releases](https://github.com/bycht/breezemail/releases/latest). Run the installer and open **Tudo Mail** from the Start menu. To use the standalone build, extract the Windows zip first and open `Tudo Mail.exe`. Keep its folder together. Both builds include their own runtime.

The current Windows build is unsigned. Download it from this repository and compare the SHA-256 checksum with the one attached to the release.

On first launch, choose **Add account** for your own mail or try the demo. **Settings → Reset demo inbox** only affects the demo.

| In Today | Try this |
| --- | --- |
| Sign-in code | Copy the code and paste it into search to check the leading zero. Choose **New code** if the demo code has expired. |
| Request | Open Mia’s reply editor. Write a reply and close the editor. Your draft will be waiting when you come back. |
| Offer | Review the amount and deadline, confirm the demo application and check the receipt. |
| Newsletters | Read the latest highlights. Open Briefing to browse seven publications and eight issues. Only Manage subscriptions starts the review flow. |

The greeting follows your device clock. Click the icon beside your name to switch between light and dark modes, or choose **System** in **Settings → Appearance**.

## Read an email, follow a discussion or catch up with someone

**Inbox** opens in **[List](./release/previews/inbox.png)** by default. Each received email has its own row. Select a row to read the original, reply or archive just that message.

- **[Topics](./release/previews/topics.png)** groups related replies into one row. Open a discussion to read the exchange across participants, including sent and archived messages. A single email opens directly.
- **[People](./release/previews/chats.png)** shows your synced history with a person or organization in time order. Select a subject between messages to follow one discussion.

Inbox remembers which view you choose. In an original email, **View discussion** or **Open chat** takes you to the conversation without changing that preference. Use the back arrow to return to the list.

In the demo, choose **People**, open Claude and select **Invoice details**. Click a bubble to see the original email. The arrow on a message lets you reply to that specific turn. Check the destination above the editor. A changed address or multiple outgoing recipients opens the full composer for review.

Topics uses mailbox thread IDs, reply headers, local replies and linked updates. For mail without these identifiers, a matching subject, participant and reply or change of direction can reconnect a recent exchange. Archiving a topic moves only its inbox messages. You can still find the exchange in People. On Windows, opening Topics or People fills in missing thread information by reading headers. Choose **Load earlier mail** to bring in older messages.

In People, click the conversation header to rename, merge or separate contacts. People groups service addresses across subdomains and known domain aliases, including Claude and ChatGPT. It keeps personal mail and shared publishers separate. Employers using the same recruiting mailbox can have separate conversations. Your manual choices take priority.

In a two-person chat, the header identifies the other person. In a group discussion, click a name to reveal the address. A change in sender, destination, account or direction starts a new group.

Logos come from a local directory first. For missing marks, the Windows app sends only the public organization domain to [Twenty](https://github.com/twentyhq/favicon) when the avatar is visible. Turn off **Settings → Mail → Look up missing logos** to stay local. The web app, HTML edition, sample inbox and import preview use only bundled marks, generated patterns and initials. A logo cannot verify the sender.

**[Briefing](./release/previews/briefing.png)** groups newsletters by list, mailbox and available recipient address. Today previews new highlights since the last issue you read from each list. Repeated items and issues with no new highlight stay in the full briefing. Open a highlight for the issue, search older editions or choose **Manage subscriptions**. Reading a briefing keeps subscriptions intact.

Press **Ctrl+K** to search by attachment name. The most recent exact matches come first. Selecting a file takes you to its position in the message. Search uses names only and skips inline signature images. Download availability depends on the original message and the connected account.

For a file import, expand **Identify my sent mail** in the preview and enter your own From addresses. Matching messages with visible recipients join Sent for that import. Leave the field empty to treat files as incoming mail.

## Connect your mail on Windows

Select **Add account** or open **Settings → Mail accounts**. Enter your address, use your provider’s app password or authorization code and choose **Connect account**. Tudo Mail verifies both IMAP and SMTP without sending a test message. Add another address from the same panel.

[Unified inbox](./release/previews/unified.png) · [Mail accounts](./release/previews/accounts.png) · [Choose a sender](./release/previews/sender.png) · [Snooze](./release/previews/snooze.png)

### Your own domain

| What you have | How to connect |
| --- | --- |
| A hosted mailbox for your domain | Add the full address. Check the suggested servers. If needed, open [**Server settings**](./release/previews/custom.png), choose the hosting provider or select **Other (IMAP)**. Expand **Login and sender** for a separate username or SMTP password. |
| An address that forwards into another inbox | Connect the receiving inbox. In **Mail accounts**, use its **More actions → Add sending address**. Enter the domain address and select the authorized sending account or **Other SMTP server**. Leave forwarding in place with your provider. |
| A domain without mail service | Set up hosting or forwarding with your provider first. Sending also needs an SMTP service that permits the address. |

Tudo Mail tries a local copy of [Thunderbird’s server directory](https://github.com/thunderbird/autoconfig) first. For other domains it checks public mail service records, recognized hosting providers and HTTPS configuration on the domain. Lookups use the domain only. The app sends credentials to the configured servers when you choose to connect. Review their names before connecting. See [how discovery works](./docs/mail-client.md).

Use a provider that accepts password-based IMAP and SMTP over TLS. See [Google app passwords](https://support.google.com/mail/answer/185833), [iCloud settings](https://support.apple.com/en-us/102525), [Fastmail settings](https://www.fastmail.help/hc/en-us/articles/1500000279921-IMAP-POP-and-SMTP) and [Alibaba Mail settings](https://help.aliyun.com/zh/document_detail/36576.html). Your plan or organization may restrict access. OAuth-only mailboxes, including [Outlook.com](https://support.microsoft.com/en-us/outlook/pop-imap-and-smtp-settings-for-outlook-com), need a sign-in flow that this version does not support.

### One inbox, several sending addresses

- In **Settings → Mail accounts**, click an account’s colored envelope to set a [local label and color](./release/previews/mailbox-label.png). Labels appear in the [shared inbox](./release/previews/mailboxes.png), Today, message details and the sender picker. The name your recipients see stays the same. With two or more mailboxes, use **All mailboxes** to filter the inbox.

- **Inbox**, **Today**, search and unread counts cover all connected accounts. Each starts with its newest 50 messages. Choose **Load earlier mail** for older pages. Matching duplicate deliveries share one item. IMAP IDLE brings in new mail while the app is running, with periodic checks for other servers.
- **Compose** uses your default sender. **Reply** uses the receiving account or a matching sending address from the original To or Cc fields. Check **From** when a forwarding service rewrites these fields. A paused or missing saved sender requires a new selection. The provider makes the final decision about permitted senders.
- Separate up to 50 different addresses with commas. Expand **Cc / Bcc** for copies. Attach up to 10 files totaling 15 MB. **Send** or **Ctrl+Enter** submits the message to the provider. If it accepts only some recipients, the remaining addresses stay in an editable draft. A server’s acceptance does not guarantee delivery.
- Opening **Topics**, **People** or **Sent** also reads the latest 50 messages from the provider’s Sent folder when it can be identified. **Load earlier mail** fetches older pages. Local SMTP receipts stay available even if the provider has no readable Sent folder.
- IMAP access is read-only. Read state after download, stars, archive, trash, rules and drafts are local. Changes in other clients do not update saved copies. Messages over 32 MB or with unreadable bodies show header information. Save supported attachments from the reader while the original is still available. Local SMTP receipts retain attachment names.
- Open **Mail accounts** to change the default sender, edit credentials, pause sync or remove an account. Removal clears its credentials and downloaded mail from this device, keeping shared copies, drafts and sent records. It leaves server mail alone. Windows protects stored passwords with Electron safeStorage. Local message text and drafts use the app’s IndexedDB storage.

### Codes and follow-ups on Windows

- If your new text mentions an attachment and none is present, the paperclip offers a shortcut to add one. You can still send. Direct sends wait five seconds before delivery. **Undo** reopens the saved draft with its recipients and files. Closing the app during this window cancels the delivery. Sending through another mail app follows its own behavior.
- Today removes a code at its stated expiry and keeps the original message. Codes without a recognized lifetime remain until you deal with them.
- Leave Tudo Mail running or minimized. Click **Copy code** or the Windows notification itself to copy a new sign-in code. The notification hides the digits. The shortcut expires with the code or after ten minutes, whichever comes first. Initial sync, imported files, previously read messages and loading older mail do not trigger a code notification.
- While composing, choose [**Remind me if no reply**](./release/previews/follow-up.png) and select 1, 3 or 7 days. The timer starts when the provider accepts the message. Until then, a saved draft keeps the selection. A matching reply from a recipient ends the reminder. Change the time or cancel it in **Sent**. The app never sends a follow-up automatically.
- A waiting message appears in **Today → Snoozed** and moves into **To do** when due. The Windows alert waits for a successful inbox check. **Settings → Desktop notifications** controls code and reminder alerts separately. Windows must also allow notifications. If a reply lacks thread headers or comes from a different address, cancel the reminder manually.

## Language

Open [**Settings → Language**](./release/previews/language.png) or press **Ctrl+,** and choose **English**, **简体中文** or **日本語**. English is the default. Both inboxes use your selection immediately. It is remembered on this device. [Chinese preview](./release/previews/zh-CN.png) · [Japanese preview](./release/previews/ja.png)

Built-in examples, dates and controls follow the selected language. Imported messages, draft text and saved AI titles stay as they were. New AI requests ask for headings and summaries in the selected language, with replies in the source language. Switching languages never triggers a new request.

## Connect AI on Windows

All inference uses [GPT-6.3 Astra](https://developers.openai.com/api/docs/guides/latest-model/gpt-6.3-astra) (`gpt-6.3-astra`). This includes automatic review, summaries, custom tools, preview retries and sample tests. The app has no secondary inference model. Detected verification and pickup codes stay on the device, including during an outage.

Open **Settings → AI actions** once. Choose a connection and decide whether to include eligible messages already in your local inbox. Existing mail is excluded by default. Eligible new mail is processed automatically. Initial downloads and earlier pages stay local unless explicitly included when you connect AI.

| Connection | Setup | Usage |
| --- | --- | --- |
| [Subscription](./release/previews/astra-subscription.png) | Choose **Continue with ChatGPT** and approve plan access in your browser. | Eligible requests use your [ChatGPT plan or credits](https://developers.openai.com/siwc/token-sharing-open-source). You can manage limits in [ChatGPT settings](https://chatgpt.com/settings/usage). |
| [API key](./release/previews/astra-key.png) | Paste an OpenAI API key, choose **Check key**, confirm Astra access and choose **Connect API key**. | OpenAI bills API usage separately. |

**Check key** looks for the exact model in the OpenAI catalog without sending any mail. A visible model does not guarantee available quota. If usage runs out, requests pause until you resume. Cancelling or failing a switch preserves the previous connection and its pause state. Tudo Mail never switches billing methods or models automatically.

On upgrade, a ChatGPT connection with an older model checks the same account's catalog before the next inference. An older metered API connection requires explicit confirmation to change models. Other legacy providers remain paused and can be disconnected or replaced. Existing drafts, saved cards and demo replays are preserved.

[中文设置](./release/previews/astra-zh.png) · [用量达到上限](./release/previews/astra-limit.png) · [暂停期间的本机验证码和取件码](./release/previews/astra-codes.png)

After connecting a ChatGPT plan, **Test with a sample email** sends a built-in workshop reminder and shows the resulting action in Settings. This uses a small amount of your plan. The test leaves your inbox and Today unchanged. It is available when the mail queue is idle.

ChatGPT sign-in and generation follow the system network settings through an isolated, in-memory Electron session. If sign-in fails, the app distinguishes an HTTP 403 web page, an access denial and an account that does not list Astra. See [ChatGPT connection checks](./docs/chatgpt-connection.md).

### What you see in Today

Each eligible message gets a single Astra request. That includes newsletters and receipts, which can contain a deadline, a personal benefit that expires, or a promise to follow up. Local summaries remain available during preparation. The reader, Inbox and Briefing reuse the saved result. A newsletter can also have a task and stay in Briefing.

When a message replaces an earlier task, Today shows the latest version. Opening an older message gives you a shortcut to the update. The old link and reminder leave Today. The original emails remain searchable. Calendar revisions can also be matched locally by event and occurrence.

Astra chooses whether to create a Today item, provide tools only in the reader, or leave just the summary. A task shows a short title, one line of context and a single next step alongside its completion control. Select the card to read the full email and see the other tools. Choose **Reply** to reveal suggested answers. The corner menu includes **Snooze**. Previously saved cards use the same layout with their existing copy and tools, without a new model request.

In the reader, a task can combine a deadline, timeline, comparison, changed details, checklist, copyable reference, reply fields and choices. Each control is parsed independently. Translated dates and condensed tasks can use different wording from the email. The app checks that the controls can render. It does not verify the accuracy of a summary, label or deadline.

The model can add context-specific buttons for these actions.

| Tool | What happens after you click |
| --- | --- |
| Reminder | Check or change the suggested time. Confirm to bring the message back to Today. |
| Track | Set a local check-in. A new reply with a matching thread, mailbox and sender can surface it earlier. External status changes are not polled. |
| Save or organize | Edit a note or checklist, copy it, export a text file, or save and star the message for later search. |
| Calendar | Review the event and export an .ics file to import in a calendar. |
| Open | Follow a web link from the current message. Astra identifies its position in the text. |
| Draft | Open an editable reply to the sender. An existing draft takes precedence. |

A reminder can turn a reader-only message into a task. Cancel it to return that message to its earlier state. **Mark reviewed** records local progress. Reminder notifications require the running Windows app, an active mailbox and enabled desktop notifications.

Automatic review has no executable UI field. Existing background programs stay saved but no longer run. Offline examples and eligible, explicitly requested tools remain available. [Read the design comparison in Chinese](./docs/自动操作取舍.html) or [try the offline walkthrough](./release/Tudo%20Mail%20-%20预制操作体验.html).

To build the native walkthrough locally, run `npm run build` followed by `node scripts/portable.mjs --native-preview`. Open the example under `output/`. All ten messages and the proposed model replies are synthetic. To audit an existing local capture, run `node --experimental-strip-types scripts/replay-actions.mjs "<path-to-capture.html>"`. It reads the stored redacted snapshot, checks program hashes and reports row numbers by outcome. It never contacts the model, opens your mailbox or alters the capture.

Only after a user requests a tool for an unusual task can the model write one for that message. It can choose the layout and update its calculations, comparisons or draft as you change the inputs. Open an eligible message and choose **Design an action** or **Adjust with AI** to describe a different outcome. Try the preview, then choose **Use this version** or **Keep current**. The existing draft is preserved. Check the result before you use it. The automatic trial can detect failed interactions but cannot verify the reasoning behind a calculation.

In the Chinese demo, choose **体验 AI 操作** at the end of Today for native actions. Then choose **试用按需工具** for local tools. You can reorder performers, deduct stock from an order, compare print costs and select adjacent seats without connecting an account. The mosaic order and running order are offline recordings from a previous release. They make no model requests. The other examples illustrate the intended interactions. Real mail never dispatches to these programs by matching the sample text. See the [design and product research in Chinese](./docs/生成式邮件操作研究.md).

When Astra proposes several reply options, choosing one opens an editable draft. Multiple required documents can form a checklist. A travel change can show both platforms and a copyable booking reference.

![Example of prepared cards using fictional messages](./release/previews/prepared.png)

Open a card to check the original email. Choose **More actions → Not an action** to remove a mistaken suggestion from Today and keep the message in Inbox. Your draft, checklist progress and completed cards stay on this device.

### What leaves your device

- AI is optional and starts disconnected. The sample inbox, web app and offline HTML work locally. The desktop client handles detected codes locally.
- When connected, Tudo Mail checks eligible local inbox messages individually. Each request contains a subject and up to 6,000 characters of current message text. Automatic review includes message and arrival times when available. It may include up to four earlier excerpts from the same source, each with a date, up to 140 subject characters and 260 text characters. The app removes common quoted history, masks recognized addresses and long identifiers, and numbers links in the current message. These filters can miss sensitive information. Only connect a provider you trust with your mail.
- Attachments, attachment names, drafts, sender headers and mailbox passwords are excluded from the request. Asking for a custom action also shares your written request. An unsuccessful custom preview can make one additional request with a generic failure category. Your provider’s usage terms apply. Values entered in the generated tool and previous programs stay on this device.
- Generated logic runs in a dedicated worker with isolated QuickJS runtimes, execution limits and a restricted display parser. The worker receives only a program, its local state and the current edit. Email HTML never runs. The host renders native controls and handles requests to open a draft, copy text or save a text file. A program cannot choose recipients, send mail, make network calls or access the mailbox.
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

For this one-time preview, enable IMAP and use a provider-issued app password or authorization code. Tudo Mail uses it for this request and discards it.

### What happens on this device

- Local rules find requests, codes, offers and newsletters in English, Simplified Chinese and Japanese. If the suggested action is wrong, change the message type in the original. You can use all local rules with AI disconnected.
- The reader displays plain text and blocks remote images. It keeps up to 120,000 characters of body text, message metadata and attachment names. Keep your original messages and attachments.
- Demo send, apply and unsubscribe actions are simulations. For real messages, review the destination first. The connected desktop app sends via SMTP. Without a connected mailbox, imported messages can open a draft in your default mail app. Provider sites handle applications. Marking an action done affects your local copy.
- On Windows, open a newsletter and choose **One-click unsubscribe**, or open **Briefing → Manage subscriptions**, select lists and click **One-click unsubscribe**. This sends real requests. Tudo Mail checks the original message and verifies the [RFC 8058](https://www.rfc-editor.org/rfc/rfc8058.html) headers with DKIM before contacting each publisher. The recipient and publisher domain are shown before submission. The confirmation records receipt of the request. The publisher controls when mail stops.
- Tudo Mail reads synced messages again by IMAP UID when needed, including older messages with a saved unsubscribe URL. For new desktop imports offering one-click, the original message bytes (including any attachments) stay in local storage for signature verification until submission or permanent deletion. Verification uses DNS only when you click. Unsupported letters and offline HTML offer a publisher page when available. Auto-archive affects local mail only.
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
| `npm run icons` | Render the editable SVG as PNGs and a multi-size Windows icon and rebuild the offline editor |
| `npm test` | Test actions, import, migration, account access, background preparation and desktop safeguards |
| `npm run desktop` | Build and launch the desktop client |
| `npm run dist:win` | Create the Windows x64 installer and unpacked app under `output/win` |
| `npm run dev` | Run the web interface on port 5273 |
| `npm run build` | Build the web app and a self-contained HTML file |
| `npm start` | Serve the web build on [localhost](http://127.0.0.1:5274/) with IMAP preview |

For the optional local web app, first build it and then run [Start web service.cmd](./release/Start%20web%20service.cmd) on Windows. Use [Open web app.url](./release/Open%20web%20app.url) to return. Restart that service after rebuilding. The offline HTML file needs no server and supports file and paste imports.

The desktop app serves only bundled assets on its private application origin. The [main process](./desktop/main.ts) handles mail fetching and validated external handoffs through a [small preload bridge](./desktop/preload.ts). A ChatGPT sign-in temporarily opens an OAuth callback on 127.0.0.1. The app closes it on completion, cancellation or timeout. See the [Electron security guide](https://www.electronjs.org/docs/latest/tutorial/security) and [custom window controls](https://www.electronjs.org/docs/latest/tutorial/custom-title-bar).

[Mail decisions](./src/model.ts) · [Message parsing](./src/parse.ts) · [Storage and undo](./src/store.ts) · [Connected mail](./desktop/mail/service.ts) · [One-time preview](./server/imap.ts) · [AI connections](./desktop/ai/service.ts) · [Card validation](./src/prepared.ts) · [Tests](./tests)

## Edit the icon

Open the [offline icon editor](./release/Tudo%20Mail%20图标编辑器.html) in a browser. Switch between **应用图标** for the launcher and **应用内** for the [transparent mascot](./release/previews/mascot.svg). Hover or press the large preview to see the motion. The launcher has its own background colors and shadow. Both views share the envelope and expression. Export a layered SVG and use **打开 SVG** to edit it again. Local drafts stay in the browser.

The [source SVG](./src/brand/app-icon.svg) drives both the launcher and the animated mark. To apply a design, replace that file with the editor export and run `npm run icons`. The web and Windows build commands also regenerate the icon assets. Run `npm run dist:win` to package a new Windows executable. Keep the layer IDs and `data-n` attributes when editing by hand so the editor and the animation can find their parts.

## Credits

The interface icons and the motion of the Tudo Mail mark use [Kubai Icons](https://icons.kubai.design/). The sender directory combines [2FA Directory](https://2fa.directory/) by 2factorauth ([license](./src/assets/sender-logos-LICENSE.txt)), Simple Icons and LobeHub. Boring Avatars generates the fallback patterns. The typeface is Inter. The sample portrait is generated artwork. Demo identities, offers and outcomes are fictional. Mail server settings include filtered [Thunderbird ISPDB data](./desktop/mail/ispdb.json) under [MPL 2.0](./desktop/mail/ISPDB-LICENSE.txt). The builds include third-party notices.
