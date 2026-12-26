# Using Tudo Mail

[Overview](../README.md) · [Mailboxes](#connect-your-mail-on-windows) · [Inbox](#inbox-views) · [Newsletters](#briefing) · [Import](#import-mail) · [Shortcuts](#keyboard-shortcuts) · [AI actions](./ai-actions.md)

## Get started

1. Choose the installer or ZIP from the [Windows preview](https://github.com/bycht/tudomail/releases/tag/v0.14.4). Both builds are unsigned. Compare the SHA-256 hash of your download with the matching entry in the `.sha256` file.
2. Run the installer and open **Tudo Mail** from Start. For the portable version, extract the entire ZIP and run `Tudo Mail.exe` inside the extracted folder. Keep the files together.
3. The app opens with sample mail. Choose **Add account** when you are ready to connect your mailbox. The demo simulates sending, applying for offers and unsubscribing. **Settings → Reset demo inbox** resets only the sample data.

In the download folder, replace `filename` with the name of the installer or ZIP and run this in PowerShell.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\filename'
```

If the hash differs from the entry in the release file, discard the download.

### Explore the demo

| In Today | Try this |
| --- | --- |
| Sign-in code | Copy the code and paste it into search to check the leading zero. Choose **New code** if the demo code has expired. |
| Request | Open Mia’s reply editor. Write a reply and close the editor. Your draft will be waiting when you come back. |
| Offer | Review the amount and deadline, confirm the demo application and check the receipt. |
| Newsletters | Read the latest highlights. Open Briefing to browse seven publications and eight issues. Only Manage subscriptions starts the review flow. |

The greeting follows your device clock. Click the icon beside your name to switch between light and dark modes, or choose **System** in **Settings → Appearance**.

### Change the language

Open [**Settings → Language**](../release/previews/language.png) or press **Ctrl+,** and choose **English**, **简体中文** or **日本語**. English is the default. Both inboxes use your selection immediately. It is remembered on this device. [Chinese preview](../release/previews/zh-CN.png)

Built-in examples, dates and controls follow the selected language. Imported messages, draft text and saved AI titles stay as they were. New AI requests ask for headings and summaries in the selected language, with replies in the source language. Switching languages never triggers a new request.

## Connect your mail on Windows

Select **Add account** or open **Settings → Mail accounts**. Enter your address, use your provider’s app password or authorization code and choose **Connect account**. Tudo Mail verifies both IMAP and SMTP without sending a test message. Add another address from the same panel.

[Mail accounts](../release/previews/accounts.png) · [Choose a sender](../release/previews/sender.png) · [Snooze](../release/previews/snooze.png)

Use a provider that accepts password-based IMAP and SMTP over TLS. See [Google app passwords](https://support.google.com/accounts/answer/185833?hl=en), [iCloud settings](https://support.apple.com/en-us/102525), [Fastmail settings](https://www.fastmail.help/hc/en-us/articles/1500000279921-IMAP-POP-and-SMTP) and [Alibaba Mail settings](https://help.aliyun.com/zh/document_detail/36576.html). Your plan or organization may restrict access. This version cannot connect to mailboxes that require OAuth for mail access.

### Your own domain

| What you have | How to connect |
| --- | --- |
| A hosted mailbox for your domain | Add the full address. Check the suggested servers. If needed, open [**Server settings**](../release/previews/custom.png), choose the hosting provider or select **Other (IMAP)**. Expand **Login and sender** for a separate username or SMTP password. |
| An address that forwards into another inbox | Connect the receiving inbox. In **Mail accounts**, use its **More actions → Add sending address**. Enter the domain address and select the authorized sending account or **Other SMTP server**. Leave forwarding in place with your provider. |
| A domain without mail service | Set up hosting or forwarding with your provider first. Sending also needs an SMTP service that permits the address. |

Tudo Mail tries a local copy of [Thunderbird’s server directory](https://github.com/thunderbird/autoconfig) first. For other domains it checks public mail service records, recognized hosting providers and HTTPS configuration on the domain. Lookups use the domain only. The app sends credentials to the configured servers when you choose to connect. Review their names before connecting. See [how discovery works](./mail-client.md).

### Use several mailboxes

- In **Settings → Mail accounts**, click an account’s colored envelope to set a [local label and color](../release/previews/mailbox-label.png). Labels appear in the [shared inbox](../release/previews/mailboxes.png), Today, message details and the sender picker. The name your recipients see stays the same. With two or more mailboxes, use **All mailboxes** to filter the inbox.
- **Inbox**, **Today**, search and unread counts cover all connected accounts. Each starts with its newest 50 messages. Choose **Load earlier mail** for older pages. Matching duplicate deliveries share one item. IMAP IDLE brings in new mail while the app is running, with periodic checks for other servers.
- Opening **Topics**, **People** or **Sent** also reads the latest 50 messages from the provider’s Sent folder when it can be identified. **Load earlier mail** fetches older pages. Local SMTP receipts stay available even if the provider has no readable Sent folder.
- IMAP access is read-only. Read state after download, stars, archive, trash, rules and drafts are local. Changes in other clients do not update saved copies. Messages over 32 MB or with unreadable bodies show header information. Save supported attachments from the reader while the original is still available. Local SMTP receipts retain attachment names.
- Open **Mail accounts** to change the default sender, edit credentials, pause sync or remove an account. Removal clears its credentials and downloaded mail from this device, keeping shared copies, drafts and sent records. It leaves server mail alone. Windows protects stored passwords with Electron safeStorage. Local message text and drafts use the app’s IndexedDB storage.

### Send and undo

- **Compose** uses your default sender. **Reply** uses the receiving account or a matching sending address from the original To or Cc fields. Check **From** when a forwarding service rewrites these fields. A paused or missing saved sender requires a new selection. The provider makes the final decision about permitted senders.
- Separate up to 50 different addresses with commas. Expand **Cc / Bcc** for copies. Attach up to 10 files totaling 15 MB. Choose **Send** or press **Ctrl+Enter** to start sending. If the mail server accepts only some recipients, the remaining addresses stay in an editable draft. A server’s acceptance does not guarantee delivery.
- If your new text mentions an attachment and none is present, the paperclip offers a shortcut to add one. You can still send. Direct sends wait five seconds before delivery. **Undo** reopens the saved draft with its recipients and files. Closing the app during this window cancels the delivery. Sending through another mail app follows its own behavior.

For real messages, review the destination first. The connected desktop app sends via SMTP. Without a connected mailbox, imported messages can open a draft in your default mail app. Provider sites handle applications. Marking an action done affects your local copy.

### Codes and follow-ups

- Today removes a code at its stated expiry and keeps the original message. Codes without a recognized lifetime remain until you deal with them.
- Leave Tudo Mail running or minimized. Click **Copy code** or the Windows notification itself to copy a new sign-in code. The notification hides the digits. The shortcut expires with the code or after ten minutes, whichever comes first. Initial sync, imported files, previously read messages and loading older mail do not trigger a code notification.
- While composing, choose [**Remind me if no reply**](../release/previews/follow-up.png) and select 1, 3 or 7 days. The timer starts when the provider accepts the message. Until then, a saved draft keeps the selection. A matching reply from a recipient ends the reminder. Change the time or cancel it in **Sent**. The app never sends a follow-up automatically.
- A waiting message appears in **Today → Snoozed** and moves into **To do** when due. The Windows alert waits for a successful inbox check. **Settings → Desktop notifications** controls code and reminder alerts separately. Windows must also allow notifications. If a reply lacks thread headers or comes from a different address, cancel the reminder manually.
- Snoozed items return when they are due or when you reopen the app. No background service runs after you quit.

## Inbox views

**Inbox** opens in **[List](../release/previews/inbox.png)** by default. Each received email has its own row. Select a row to read the original, reply or archive just that message.

- **[Topics](../release/previews/topics.png)** groups related replies into one row. Open a discussion to read the exchange across participants, including sent and archived messages. A single email opens directly.
- **[People](../release/previews/chats.png)** shows your synced history with a person or organization in time order. Select a subject between messages to follow one discussion.

Inbox remembers which view you choose. In an original email, **View discussion** or **Open chat** takes you to the conversation without changing that preference. Use the back arrow to return to the list.

In the demo, choose **People**, open Claude and select **Invoice details**. Click a bubble to see the original email. The arrow on a message lets you reply to that specific turn. Check the destination above the editor. A changed address or multiple outgoing recipients opens the full composer for review.

### How conversations are grouped

The Topics view uses mailbox thread IDs, reply headers, local replies and linked updates. For mail without these identifiers, a matching subject, participant and reply or change of direction can reconnect a recent exchange. Archiving a topic moves only its inbox messages. You can still find the exchange in People. On Windows, opening Topics or People fills in missing thread information by reading headers. Choose **Load earlier mail** to bring in older messages.

In People, click the conversation header to rename, merge or separate contacts. People groups service addresses across subdomains and known domain aliases, including Claude and ChatGPT. It keeps personal mail and shared publishers separate. Employers using the same recruiting mailbox can have separate conversations. Your manual choices take priority.

In a two-person chat, the header identifies the other person. In a group discussion, click a name to reveal the address. A change in sender, destination, account or direction starts a new group.

Logos come from a local directory first. For missing marks, the Windows app sends only the public organization domain to [Twenty](https://github.com/twentyhq/favicon) when the avatar is visible. Turn off **Settings → Mail → Look up missing logos** to stay local. The web app, HTML edition, sample inbox and import preview use only bundled marks, generated patterns and initials. A logo cannot verify the sender.

### Find an attachment

Press **Ctrl+K** to search by attachment name. The most recent exact matches come first. Selecting a file takes you to its position in the message. Search uses names only and skips inline signature images. Download availability depends on the original message and the connected account.

## Briefing

**[Briefing](../release/previews/briefing.png)** groups newsletters by list, mailbox and available recipient address. Today previews new highlights since the last issue you read from each list. Repeated items and issues with no new highlight stay in the full briefing. Open a highlight for the issue, search older editions or choose **Manage subscriptions**. Reading a briefing keeps subscriptions intact.

- On Windows, open a newsletter and choose **One-click unsubscribe**, or open **Briefing → Manage subscriptions**, select lists and click **One-click unsubscribe**. This sends real requests. Tudo Mail checks the original message and verifies the [RFC 8058](https://datatracker.ietf.org/doc/html/rfc8058) headers with DKIM before contacting each publisher. The recipient and publisher domain are shown before submission. The confirmation records receipt of the request. The publisher controls when mail stops.
- Tudo Mail reads synced messages again by IMAP UID when needed, including older messages with a saved unsubscribe URL. For new desktop imports offering one-click, the original message bytes (including any attachments) stay in local storage for signature verification until submission or permanent deletion. Verification uses DNS only when you click. Unsupported letters and offline HTML offer a publisher page when available. Auto-archive affects local mail only.
- **Auto-archive** moves selected newsletters and future imports from the same list into Archive. Removing a rule from Settings leaves older messages in Archive. The original mailbox is unchanged.

## Import mail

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

For a file import, expand **Identify my sent mail** in the preview and enter your own From addresses. Matching messages with visible recipients join Sent for that import. Leave the field empty to treat files as incoming mail.

## Local data

- Local rules find requests, codes, offers and newsletters in English, Simplified Chinese and Japanese. If the suggested action is wrong, change the message type in the original. You can use all local rules with AI disconnected.
- The floating reading pane adjusts to the window. Drag its left edge to choose a width for future messages. Double-click the edge to return to automatic sizing. With the divider focused, use the left and right arrow keys to resize or Enter to reset. Small screens use the full width.
- The reader preserves supported HTML formatting, tables, links and embedded images. Responsive messages adapt to the reading pane. Translations replace the visible wording in place. Original text remains where a translation is unavailable. Switching back to the original keeps buttons, loaded images and expanded quotes in place. The message menu offers a plain-text view. Long delivery links there show the host and retain the destination when the address is complete.
- On Windows, **Show images** requests external HTTPS pictures for the open message. **Settings → Mail → Automatically show external images** enables this for messages you open. It is off by default. Direct image requests can reveal your IP address and when you read a message. The web and standalone editions leave external images hidden. Embedded PNG, JPEG, GIF and WebP pictures can display offline.
- Opening a message synced before this update can fetch its layout from the connected mailbox. To restore formatting for a previously imported file, import the same original `.eml` again. The reader keeps up to 120,000 text characters, metadata, attachment names and a bounded local layout. Very large or unsupported messages fall back to text. Keep your originals.
- Each desktop profile, browser origin and standalone HTML file keeps its own IndexedDB data. There is no cloud sync or extra database encryption. Clearing app or site data removes saved copies, drafts and preferences.
- [AI actions](./ai-actions.md#what-leaves-your-device) are optional. Review which parts of a message can leave the device before connecting.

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
| `[` | Toggle the sidebar |
| Esc | Close a panel |
| ? | View all shortcuts |
