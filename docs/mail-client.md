# How Tudo Mail handles accounts

One inbox is the default workspace. Account choices belong in Settings and in the From field. Today, search and message lists do not ask readers to choose a mailbox first.

## Design choices

| Approach | Where it fits | Decision for Tudo Mail |
| --- | --- | --- |
| [Spark’s combined inbox](https://support.readdle.com/spark/personalization/customize-your-smart-inbox) | Reading across several accounts | Keep one timeline and one action list. Show a message once when its original content matches across deliveries. |
| [Thunderbird setup](https://support.mozilla.org/en-US/kb/automatic-account-configuration) and [identities](https://support.mozilla.org/en-US/kb/using-identities) | Hosted domains and forwarded addresses | Look up settings before asking for server names. Prefer the local identity addressed by the original message. Keep a visible From field. |
| [Mailspring’s sync engine](https://github.com/Foundry376/Mailspring-Sync) | Independent inbox updates | Keep a read-only IMAP IDLE session per supporting account. Each account has its own retries and high-water mark. |
| [EmailEngine](https://emailengine.app/) | A self-hosted mail service for other applications | This would add a service to deploy and maintain. The Windows client already has a local process for the connections. |
| [Nylas IMAP](https://developer.nylas.com/docs/provider-guides/imap/) | A hosted API for applications with a backend | This would add a vendor account and a service between the desktop and the mailbox. Tudo Mail connects directly with [ImapFlow](https://imapflow.com/docs/guides/basic-usage/) and [Nodemailer](https://nodemailer.com/smtp). |

## Setup and discovery

1. Known personal addresses use built-in presets. A filtered, pinned copy of [Thunderbird ISPDB](https://github.com/thunderbird/autoconfig/tree/713ec7c20488a519281240a293d22b17cbf3ef84) covers 698 exact domain names in 108 configurations. These are configuration matches. Individual plans and authentication policies still apply.
2. On leaving the address field, an unknown domain can trigger DNS requests. The resolver checks [mail service records](https://www.ietf.org/ietf-ftp/rfc/rfc6186.html) and accepts matching hosts under the entered domain. The lowest-priority-number MX records can identify a known provider. MX delivery hosts are never used directly as mailbox logins.
3. When those checks are inconclusive, the client looks for HTTPS settings under `autoconfig.<domain>/mail/config-v1.1.xml` and `<domain>/.well-known/autoconfig/mail/config-v1.1.xml`. It uses only the domain, pins a public IP for each request, validates the certificate, ignores redirects, limits responses to 128 KiB and requires an exact domain match. It never supplies login credentials during discovery.
4. You can review or replace the suggested values. TLS on IMAP 993 and SMTP 465, and mandatory STARTTLS on IMAP 143 and SMTP 587, are supported. The main process verifies both connections when you connect an account. It never sends a trial message. An additional address with its own SMTP settings is verified over SMTP alone. A shared address uses its existing account and must already be permitted by that provider.

The presets cover selected [Google](https://support.google.com/mail/answer/185833), [Apple](https://support.apple.com/en-us/102525), [Fastmail](https://www.fastmail.help/hc/en-us/articles/1500000279921-IMAP-POP-and-SMTP), [Zoho](https://www.zoho.com/mail/help/imap-access.html), [Alibaba](https://help.aliyun.com/zh/document_detail/36576.html), [Feishu](https://www.feishu.cn/hc/zh-CN/articles/902478147400-%E5%9C%A8%E7%AC%AC%E4%B8%89%E6%96%B9%E9%82%AE%E7%AE%B1%E5%AE%A2%E6%88%B7%E7%AB%AF%E7%99%BB%E5%BD%95%E9%A3%9E%E4%B9%A6%E9%82%AE%E7%AE%B1), [Tencent and NetEase](https://consumer.huawei.com/cn/support/content/zh-cn16081272/) configurations. Regional endpoints can differ. Use the settings shown by your own provider.

To refresh the offline directory, check out a specific revision of the upstream repository. From the Tudo Mail repository on Node.js 24, run `node --experimental-strip-types scripts/ispdb.mjs <checkout> <commit-sha>`. Review the changes to the generated JSON and [license notice](../desktop/mail/ISPDB-LICENSE.txt), run the tests and update the counts above.

### Gmail on Windows

Enable 2-Step Verification and [create a Google app password](https://myaccount.google.com/apppasswords) for the same account. Paste the 16 characters into Tudo Mail. Spaces between groups are accepted. A Google account password or one-time verification code will fail.

For Gmail IMAP on port 993, Tudo Mail tries a direct TLS connection first. If the system specifies a local HTTP proxy, a network failure before the IMAP greeting can trigger one retry through that proxy. The certificate and server name checks remain in place. Login failures do not trigger this retry. SMTP continues to connect directly.

## Storage and delivery

- The renderer gets safe account metadata. Mail passwords and per-address SMTP passwords are stored separately from messages, encrypted with Electron safeStorage. Removing the parent account also removes its sending addresses.
- Inbox reads are bounded to 50 messages per page. New mail advances an independent UID cursor. Earlier pages move the other boundary. Changing servers, logins or the server’s UIDVALIDITY starts a fresh cursor. A new attachment request checks the original account, epoch and UID before saving a file.
- Message-ID, sender, subject, relevant headers, parsed text and a digest of the MIME body must match to merge copies across accounts. The local action keeps alternate delivery routes. Removing one account retains the other copy.
- Reply matching considers the receiving mailbox and its own saved addresses. To and Cc can select one of those addresses. An explicitly saved draft sender takes precedence. A missing sender blocks delivery until another is selected.
- The main process validates recipients, envelope, attachments and the saved sender. Bcc recipients appear only in the envelope. After partial SMTP acceptance, the app records accepted recipients in Sent and creates a new editable draft with the rejected subset. A lost final acknowledgement requires checking the provider before trying again.
- Opening Chats or Sent reads the provider’s Sent folder on a separate read-only connection. The client looks for a unique Sent flag or a recognized folder name. Mailbox paths and UID validity scope the Sent cursor separately from Inbox. History loads in pages of 50. A missing or ambiguous folder leaves local receipts and incoming mail usable.
- A matching local SMTP receipt takes precedence over a downloaded sent copy. Matching checks the mailbox, Message-ID, sender, visible recipients, subject, text and attachment names. Retaining the receipt preserves follow-ups, local Bcc and draft references. Downloaded Sent items produce no arrival notification or AI request. They are removed with the account.
- Chats uses incoming From and sent To/Cc addresses. Grouping only changes presentation. A per-message reply keeps the original destination and sender routing. A known service domain supplies a bundled mark without a remote image lookup. Contacts and subscription groups have separate keys so a merge cannot combine unsubscribe recipients.
- Mailbox operations after download stay local. Remote drafts, archive, read flags, deletions and subsequent edits in other clients are not mirrored. Earlier downloads and the initial page are excluded from automatic AI processing unless the user explicitly includes existing messages. The demo uses simulated sending.

## Local labels and reminders

- Save a text label and palette index by mailbox ID. The inbox remains unified by default. A filter scopes refresh, loading earlier mail and marking all as read. Aliases inherit their owner’s badge. A shared delivery lists each receiving mailbox in the reader.
- A code notification requires an unread, newly synced IMAP message in the current UID epoch. The renderer requests an ID only. The main process reads the digits from the verified sync result and checks the deadline and screen lock again before copying. The title can include the sending domain. The body can include the user’s mailbox label. Neither contains the message body or the extracted digits. The clipboard changes only on user activation.
- A follow-up stores a local calendar deadline for the accepted recipients. Match a received message to the sent Message-ID via In-Reply-To or References and require the sending mailbox or a verified duplicate delivery. Ignore automated responses, reports and list traffic identified in the headers. A live sync covering the deadline must complete before the desktop alert. Offline, the local task stays visible. Reply matching works on messages the client has downloaded with thread information.
- Timers and settings are part of the existing local workspace. Saving a draft, a failed delivery or handing a message to an external mail app cannot start a timer. Removing a mailbox retires pending reminders for that mailbox. The app does not schedule a server-side send or run a background service after exit.

## Tests

The [mailbox and follow-up tests](../tests/mailTools.test.ts) include a two-mailbox SMTP and IMAP round trip. [Native action tests](../tests/notices.test.ts) use a test clock and a separate clipboard sink. [Renderer tests](../tests/desktopNotices.test.ts) exercise wake-up, paused accounts, preferences, duplicate prevention and pending reply checks.

Run `npm run check` and `npm test`. The [wire tests](../tests/transport.test.ts) use temporary loopback servers, an ephemeral certificate, synthetic addresses and no external deliveries. They cover attachment round trips, pagination, IDLE, reconnection, forwarding, partial recipient rejection, Bcc headers and mandatory TLS. [Discovery tests](../tests/discovery.test.ts) exercise every bundled domain and simulated DNS and HTTPS answers. External provider sign-in and delivery still depend on a working mailbox and provider policy.
