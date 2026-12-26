# AI actions in Tudo Mail

## Two-way translation

In **Settings → Two-way translation**, choose a reading language independently of the interface. **Match incoming message** uses the email being answered. Choose a language next to Send for a mixed conversation or a changed recipient list. **Preview translation** shows the outgoing body. Editing invalidates the preview and blocks sending until the new translation is ready. **Use my exact wording** sends the text you wrote.

Mail stays in its original language on the server. Translations for the selected language are cached with the local message. In Sent you can read your own wording and inspect the actual sent copy. Undo and failed delivery preserve your draft. Replies keep the original subject. New messages without a parent use the text you write.

Translation starts off. Built-in demo translations stay local. When enabled with a connected AI account, GPT-6.3 Astra identifies the language and translates real messages. New arrivals and the 50 most recent inbox and sent messages are prepared in the background. Older messages are translated as they appear on screen. The message, its display text and your reply draft after a typing pause can be sent to OpenAI. To maintain context, direct replies can include up to 6,000 characters of the original message. Even same-language mail uses the model to identify the language. This is separate from the history choice for AI actions.

Long messages may use more than one request. Your selected ChatGPT plan or OpenAI API billing applies. After connecting or changing providers, allow translation in Settings if prompted. Recognized sign-in and pickup codes stay local. The translator does not receive attachments or recipient headers. Check the original and preview before relying on important details.

### Older mail

**Match incoming message** also works on a direct reply to an old or archived message, including mail from before you connected AI. With **Keep original** selected, Astra can identify the language as you write without translating the received body. There is no need to run a batch first.

With automatic reading off, open an email and choose **Translate to**. The target is your reading language, or the interface language if you chose **Keep original**. When automatic translation has no permission, you can authorize just that message. The reader can reuse its saved translation. Choose **Translate again** from the message menu to request a fresh one.

For a batch, enable two-way translation, select a reading language and choose **Translate older mail**. This sends the remaining local messages from all accounts to OpenAI, including imported, archived and sent messages. It skips Trash, detected sensitive mail, drafts and existing translations in that language. Closing Settings keeps the batch running. Pausing lets the current message finish and leaves automatic reading active. After a restart, start the batch again to pick up the remaining messages.

[Overview](../README.md) · [Connect](#connect-on-windows) · [Today](#what-you-see-in-today) · [Custom tools](#request-a-custom-tool) · [Data sharing](#what-leaves-your-device)

You can use the inbox, conversations, local summaries and code detection without an AI connection. Connect Astra on Windows to get suggested replies, reminders and tools tailored to the message.

## Connect on Windows

Tudo Mail uses GPT-6.3 Astra (`gpt-6.3-astra`). This includes automatic review, summaries, custom tools, preview retries and sample tests. The app has no secondary inference model. Detected verification and pickup codes stay on the device, including during an outage.

Open **Settings → AI actions** once. Choose a connection and decide whether to include eligible messages already in your local inbox. Existing mail is excluded by default. Eligible new mail is processed automatically. The app skips messages fetched as older history.

| Connection | Setup | Usage |
| --- | --- | --- |
| [Subscription](../release/previews/astra-subscription.png) | Choose **Continue with ChatGPT** and approve plan access in your browser. | Eligible requests use your [ChatGPT plan or credits](https://developers.openai.com/siwc/token-sharing-open-source). You can manage limits in [ChatGPT settings](https://chatgpt.com/settings/usage). |
| [API key](../release/previews/astra-key.png) | Paste an OpenAI API key, choose **Check key**, confirm Astra access and choose **Connect API key**. | OpenAI bills API usage separately. |

**Check key** looks for the exact model in the OpenAI catalog without sending any mail. A visible model does not guarantee available quota. If usage runs out, requests pause until you resume. Cancelling or failing a switch preserves the previous connection and its pause state. Tudo Mail never switches billing methods or models automatically.

On upgrade, a ChatGPT connection with an older model checks the same account's catalog before the next inference. An older metered API connection requires explicit confirmation to change models. Other legacy providers remain paused and can be disconnected or replaced. Existing drafts, saved cards and demo replays are preserved.

[中文设置](../release/previews/astra-zh.png) · [用量达到上限](../release/previews/astra-limit.png) · [暂停期间的本机验证码和取件码](../release/previews/astra-codes.png)

After connecting a ChatGPT plan, **Test with a sample email** sends a built-in workshop reminder and shows the resulting action in Settings. This uses a small amount of your plan. The test leaves your inbox and Today unchanged. It is available when the mail queue is idle.

ChatGPT sign-in and generation follow the system network settings through an isolated, in-memory Electron session. If sign-in fails, the app distinguishes an HTTP 403 web page, an access denial and an account that does not list Astra. See [ChatGPT connection checks](./chatgpt-connection.md).

## What you see in Today

Astra chooses whether to create a Today item, provide tools only in the reader, or leave just the summary. A task shows a short title, one line of context and a single next step alongside its completion control. Select the card to read the full email and see the other tools. Choose **Reply** to reveal suggested answers. The corner menu includes **Snooze**. Previously saved cards use the same layout with their existing copy and tools, without a new model request.

Automatic review sends one request per eligible message to Astra. That includes newsletters and receipts, which can contain a deadline, a personal benefit that expires, or a promise to follow up. Local summaries remain available during preparation. The reader, Inbox and Briefing reuse the saved result. A newsletter can also have a task and stay in Briefing.

When a message replaces an earlier task, Today shows the latest version. Opening an older message gives you a shortcut to the update. The old link and reminder leave Today. The original emails remain searchable. Calendar revisions can also be matched locally by event and occurrence.

In the reader, a task can combine a deadline, timeline, comparison, changed details, checklist, copyable reference, reply fields and choices. Each control is parsed independently. Translated dates and condensed tasks can use different wording from the email. The app checks that the controls can render. It does not verify the accuracy of a summary, label or deadline.

When Astra proposes several reply options, choosing one opens an editable draft. Multiple required documents can form a checklist. A travel change can show both platforms and a copyable booking reference.

Open a card to check the original email. Choose **More actions → Not an action** to remove a mistaken suggestion from Today and keep the message in Inbox. Your draft, checklist progress and completed cards stay on this device.

### Tools in the reader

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

## Request a custom tool

Astra writes a tool for an individual message only when you ask. It can choose the layout and update its calculations, comparisons or draft as you change the inputs. Open an eligible message and choose **Design an action** or **Adjust with AI** to describe a different outcome. Try the preview, then choose **Use this version** or **Keep current**. The existing draft is preserved. Check the result before you use it. The automatic trial can detect failed interactions but cannot verify the reasoning behind a calculation.

Automatic review uses built-in controls. Programs created by background review in earlier versions stay saved but no longer run.

In the Chinese demo, choose **体验 AI 操作** at the end of Today for native actions. Then choose **试用按需工具** for local tools. You can reorder performers, deduct stock from an order, compare print costs and select adjacent seats without connecting an account. The mosaic order and running order are offline recordings from a previous release. They make no model requests. The other examples illustrate the intended interactions. Real mail never dispatches to these programs by matching the sample text. See the [design and product research in Chinese](./生成式邮件操作研究.md).

[Compare the designs in Chinese](./自动操作取舍.html) · [Download the offline walkthrough](../release/Tudo%20Mail%20-%20预制操作体验.html) · [Build the walkthrough](./development.md#action-walkthrough)

## What leaves your device

- AI is optional and starts disconnected. The sample inbox, web app and offline HTML work locally. The desktop client handles detected codes locally.
- When connected, Tudo Mail checks eligible local inbox messages individually. Each request contains a subject and up to 6,000 characters of current message text. Automatic review includes message and arrival times when available. It may include up to four earlier excerpts from the same source, each with a date, up to 140 subject characters and 260 text characters. The app removes common quoted history, masks recognized addresses and long identifiers, and numbers links in the current message. These filters can miss sensitive information. Only connect a provider you trust with your mail.
- Attachments, attachment names, drafts, sender headers and mailbox passwords are excluded from the request. Asking for a custom action also shares your written request. An unsuccessful custom preview can make one additional request with a generic failure category. Your provider’s usage terms apply. Values entered in the generated tool and previous programs stay on this device.
- Generated logic runs in a dedicated worker with isolated QuickJS runtimes, execution limits and a restricted display parser. The worker receives only a program, its local state and the current edit. Email HTML never runs. The host renders native controls and handles requests to open a draft, copy text or save a text file. A program cannot choose recipients, send mail, make network calls or access the mailbox.
- Windows protects saved connection credentials with Electron safeStorage. Disconnecting removes local tokens or the key and preserves prepared cards. A saved ChatGPT registration can be reused for that account. If remote sign-out cannot be confirmed, review app access in ChatGPT.
- Results and no-action decisions are cached with the message. Unusable responses leave the original local classification in place. Three consecutive unusable responses pause the queue. The model may still make mistakes.
