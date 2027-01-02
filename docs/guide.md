# Using Tako Mail

[Overview](../README.md) · [Mailboxes](#add-your-mailbox) · [Today](#today) · [Inbox](#inbox-views) · [Subscriptions](#subscriptions) · [Import](#import-mail) · [Shortcuts](#keyboard-shortcuts) · [AI actions](./ai-actions.md)

This guide describes the new interface. The 0.14.4 preview still has the previous one, under the previous name Tudo Mail, and comes with [its own guide](https://github.com/bycht/tako-mail/blob/v0.14.4/docs/guide.md).

## Get started

1. Choose the installer or ZIP from the [Windows preview](https://github.com/bycht/tako-mail/releases/tag/v0.14.4). Both builds are unsigned. Compare the SHA-256 hash of your download with the matching entry in the `.sha256` file.
2. Run the installer and open the app from Start. For the portable version, extract the entire ZIP and run the program inside the extracted folder. Keep the files together.
3. On the first page, choose **Add a mailbox** to connect your own mail, or **See the sample first**. The sample simulates sending, applying and unsubscribing. Open it again at any time in **Settings → Mailboxes → See the sample**, and go back with **Leave the sample**. Your own mail is not touched.

In the download folder, replace `filename` with the name of the installer or ZIP and run this in PowerShell.

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath '.\filename'
```

If the hash differs from the entry in the release file, discard the download.

### Explore the sample

| In Today | Try this |
| --- | --- |
| Sign-in code | Copy the code. The ring shows how long it is valid. |
| Comedy show seats | Pick B3. B4 next to it is selected as well and the reply is written. |
| Home page review | Open the card. Mia wrote in another language. **Show original** switches back. |
| Renewal not paid | Open it and choose **Make a tool** to split the amount between people. |
| On hold | See what you wait for: an answer, a parcel and a refund. |

### Change the looks and the language

Open [**Settings → Looks**](../release/previews/language.png) or press **Ctrl+,**. Choose light, dark or the same as your system, and **English**, **简体中文** or **日本語**. The choice is used at once and remembered on this device. Mail you received, drafts and saved AI titles stay as they were. New AI requests ask for headings and summaries in the chosen language. Switching never triggers a new request.

## Add your mailbox

Choose **Add a mailbox** on the first page or in [**Settings → Mailboxes**](../release/previews/mailboxes.png). Pick your provider, enter your address and its app password or authorization code, and choose **Connect it**. Tako Mail tries receiving and sending, shows which step is running, and never sends a test message. Add as many mailboxes as you like.

Use a provider that accepts password-based IMAP and SMTP over TLS. See [Google app passwords](https://support.google.com/accounts/answer/185833?hl=en), [iCloud settings](https://support.apple.com/en-us/102525), [Fastmail settings](https://www.fastmail.help/hc/en-us/articles/1500000279921-IMAP-POP-and-SMTP) and [Alibaba Mail settings](https://help.aliyun.com/zh/document_detail/36576.html). Your plan or organization may restrict access. Mailboxes that require OAuth, such as Outlook, cannot be connected yet. You can have them forward to a mailbox that can.

### Your own domain

| What you have | How to connect |
| --- | --- |
| A hosted mailbox for your domain | Choose **Your own domain** and enter the full address. The servers are found by themselves. If they are not, or you know better, choose [**Fill in yourself**](../release/previews/servers.png). Turn on **Sending has its own account** for a separate SMTP login. |
| An address that forwards into another mailbox | Add the mailbox that receives the mail. Open it in **Settings → Mailboxes**, and under **Addresses to send from** choose **Add an address to send from**. It can send through the same mailbox or through another server. Leave the forwarding in place with your provider. |
| A domain without mail service | Set up hosting or forwarding with your provider first. Sending also needs an SMTP service that permits the address. |

Tako Mail tries a local copy of [Thunderbird’s server directory](https://github.com/thunderbird/autoconfig) first. For other domains it checks public mail service records, recognized hosting providers and HTTPS configuration on the domain. Lookups use the domain only. Your password goes to the configured servers when you choose to connect, so check their names first. See [how discovery works](./mail-client.md).

### Use several mailboxes

- **Today**, **Inbox**, search and the numbers in the sidebar cover all mailboxes. Filter the inbox with **All mailboxes** at the top right. In **Settings → Mailboxes**, open a mailbox to change what it is called. Only you see that name.
- Each mailbox starts with its newest 50 emails. At the end of a list, **Look for earlier ones** gets the next page. Duplicate deliveries share one row. IMAP IDLE brings in new mail while the app is running, with periodic checks for other servers.
- **Sent** and **Conversations** also read the latest 50 messages from the provider’s Sent folder when it can be identified. Messages sent from here stay available even if the provider has no readable Sent folder.
- IMAP access is read-only. What you read, star, finish, delete and draft after the download stays on this device and does not change your mail on the server. Changes in other clients do not update saved copies.
- **Receive new mail** pauses a mailbox. **Take this mailbox off** removes its password and its downloaded mail from this device and keeps drafts and sent mail. The mail on the server stays. Windows protects stored passwords with Electron safeStorage.

## Today

Cards are sorted into **Today**, **This week** and **Later on**. The small badge says what an email wants. Blue waits for your answer, green is ready to use, orange is to be done somewhere else, purple is a wait.

- Do it on the card, or open the card to read the email. What a card is based on is marked in yellow. The list on the left takes you through the rest, one after the other.
- **Replied**, **paid** and **ticked off** all mean finished. The email leaves the inbox and goes to **Done**. Point at it there to see how it was finished. When the other side writes again, it comes back by itself. **Put back** undoes it at any time.
- **Later**, the clock on a card, puts an email off until [tonight, tomorrow or a time you pick](../release/previews/later.png). It waits under **Later** in the sidebar and comes back to Today by itself.
- **On hold** lists what you wait for: people who have not answered, parcels and refunds.
- If a card got it wrong, open the email and choose **More → Another kind of card**. **None of these, nothing to do here** removes the card and keeps the email. Mail like it is read that way from then on. **Add to Today** makes a card for an email that has none.

Without AI, codes and pickup numbers become cards. Everything else needs [a connection](./ai-actions.md#connect-on-windows).

### Codes and reminders

- A code leaves Today half an hour after it expired. The email stays. When a code could not be recognized, for example because it is a picture, the card says so and opens the email.
- Leave Tako Mail running or minimized. Click the Windows notification to copy a new code. The digits are not shown there. This works until the code expires or for ten minutes, whichever comes first. The first sync, imported files, read mail and older mail never trigger it.
- While writing, click the bell and choose [after how many days without an answer](../release/previews/no-answer.png) you want to hear about it: 1, 3 or 7. The time starts when your provider accepts the message. A matching reply ends it. You can change or stop it in the sent email. Tako Mail never sends a follow-up by itself.
- **Settings → Reminders** decides how long before a deadline you are reminded, and which notifications appear. **A summary every morning** puts what is due today into one notification at 8:30. Windows must also allow notifications.
- No background service runs after you quit. What came due in the meantime is on Today when you open the app again.

### Write, send and take back

- **Write** uses your default mailbox. An answer uses the mailbox or address the email was sent to. [**From**](../release/previews/sender.png) at the top shows and changes it. A paused or missing sender requires a new choice. The provider makes the final decision about permitted senders.
- Up to 50 addresses, with **Cc** and **Bcc**. Attach up to 10 files with 15 MB in total, or drop them onto the window. If your text mentions an attachment and there is none, a line above the buttons says so. You can still send.
- Sending waits five seconds. **Undo** brings the message back with its recipients and files. **Settings → Answering** changes the wait to 10 or 30 seconds. Closing the app during this time cancels the delivery. The clock next to **Send** sends at a time you pick, as long as the app is running then.
- If the server accepts only some recipients, the others stay in a draft. A server’s acceptance does not guarantee delivery.
- Words are kept as a draft while you type, also in the reply field of a card. They are still there after a crash.

## Inbox views

**Inbox** opens as a list of [**Mail**](../release/previews/inbox.png). Each received email has its own row.

- **[Topics](../release/previews/topics.png)** puts mail about one matter into a single row, with the latest outcome. With AI, one matter can span several senders and subjects. Without it, a topic is a thread of replies.
- **[Conversations](../release/previews/conversations.png)** shows everything with a person or organization in time order. Choose a subject at the top to follow one of them. Point at a message to answer that one.

In both, the number on a row is how many of its emails are unread. Mail that you finished or put off is not counted.

Inbox remembers which view you chose. In an email, **emails with them** leads to the conversation. Point at a row to finish it, put it off or open the menu. **Pin** keeps a row on top until you finish it.

To work on several emails at once, point at a picture and check the box that takes its place. **Shift** and a click select everything in between, **Select all** or **Ctrl+A** the whole list. What you can do with them appears at the bottom.

### How conversations are grouped

Topics without AI use mailbox thread IDs, reply headers, local replies and linked updates. For mail without these, a matching subject, participant and reply or change of direction can reconnect a recent exchange. Opening Topics or Conversations fills in missing thread information by reading headers.

Conversations group the service addresses of an organization across subdomains and known domain aliases. Personal mail and shared publishers stay separate, and employers using the same recruiting mailbox can have separate conversations. In the menu of a conversation you can **rename**, **merge** or **split** contacts. Your choices take priority.

An answer in a conversation goes to one person. When a sender wants replies at another address, that address is named before you send. Senders that take no answers have no reply field.

Logos come from a local directory first. For missing marks, the Windows app sends only the public domain of the organization to [Twenty](https://github.com/twentyhq/favicon) when the picture is visible. Turn off **Settings → Reading mail → Look up company logos** to stay local. Where there is no logo, you see the first letter. Click a picture to change it on this device. A logo cannot verify the sender.

### When something is wrong with an email

- If the name claims to be a company and the address is not from it, the email says so and its links are off. Choose **Mark as junk** to move it to the trash and block the address, or **It is real**.
- Every link shows where it really goes before it opens.
- Mail in the wrong character set is put right by itself where that can be proven. Otherwise you can pick one.
- Messages over 32 MB arrive with their text only. Encrypted mail cannot be opened here and can be saved for a program that has your certificate.

### Find something

Press **Ctrl+K** to search people, subjects, text and file names, or to do something, such as writing or switching to dark. Several words can be in any order. Selecting a file takes you to its place in the email. The contents of files are not searched. Attachments stay on the server until you save them.

## Subscriptions

**[Subscriptions](../release/previews/subscriptions.png)** collects newsletters, one card for the newest issue of each. The bars show how many of the last eight you opened. The ones that matter to your to-do list, such as an offer with a deadline, also appear on Today.

- **Manage** lists them with how often they come. Select several, or all with the box at the top, and choose **Unsubscribe**. This sends real requests. Tako Mail checks the original message and verifies the [RFC 8058](https://datatracker.ietf.org/doc/html/rfc8058) headers with DKIM before contacting each publisher. Others have to be finished on the publisher’s page, which **Do it there** opens. The publisher controls when mail stops.
- **Where it goes** sends new issues of one newsletter straight to Done. This affects local mail only.
- For imported files that offer one-click unsubscribe, the original message bytes, including any attachments, stay in local storage until the request is sent or the email is removed for good. Verification uses DNS only when you click.

## Import mail

Choose **Settings → Mailboxes → Import**, or drop files onto the window. You see every message before it is added, and what is here already is skipped.

- **Files** accepts .eml messages and UTF-8 .txt files. Each batch can contain 50 files and up to 40 MB, with 8 MB per message.
- **Paste** accepts the body of a message or the whole source with headers. Sender and subject are optional.
- **Which address is yours** sorts your own messages into Sent.

Nothing is uploaded.

## Local data

- Local rules find codes, pickup numbers and newsletters in English, Simplified Chinese and Japanese. They work without AI.
- The reader keeps supported HTML formatting, tables, links and embedded images, and adapts to the window. Translations replace the words in place. **More → Show plain text** shows the words only.
- On Windows, **Show pictures** requests the external HTTPS pictures of the open message. **Settings → Reading mail → Load pictures from outside** does this for every email you open. It is off by default, because a request can reveal your IP address and when you read a message. The web and standalone editions keep external images hidden.
- The reader keeps up to 120,000 characters of text, metadata, attachment names and a bounded local layout. Very large or unsupported messages fall back to text. Keep your originals.
- The trash is emptied after 30 days, on this device only.
- Each desktop profile, browser origin and standalone HTML file keeps its own IndexedDB data. There is no cloud sync or extra database encryption. **Settings → Mailboxes → Clear** removes saved mail, drafts and rules. When the data cannot be read or the disk is full, the app says so, saves a copy of what it can and keeps working with the rest.
- [AI](./ai-actions.md#what-leaves-your-device) is optional. Review which parts of a message can leave the device before connecting.

## Keyboard shortcuts

| Keys | Action |
| --- | --- |
| Ctrl+K or / | Search |
| C | Write |
| J, K | Next and previous email |
| Enter | Open what is under the pointer |
| Esc | Back or close |
| E | Finished, or put back |
| H | Later |
| S | Star |
| P | Pin |
| R | Reply |
| U | Mark as unread |
| # | Delete |
| X | Select |
| Ctrl+A | Select everything in the list |
| Ctrl+Enter | Send |
| F | The first thing to do |
| 1, 2, 3 | Today, Inbox, Subscriptions |
| Ctrl+, | Settings |
| ? | All shortcuts |
