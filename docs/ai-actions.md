# AI actions in Tako Mail

[Overview](../README.md) · [Connect](#connect-on-windows) · [Cards](#cards) · [Make a tool](#make-a-tool) · [Translation](#two-way-translation) · [Data sharing](#what-leaves-your-device)

You can use the inbox, conversations, search, codes and pickup numbers without an AI connection. Connect Astra on Windows to get cards, suggested replies, topics, translations and tools for your own mail.

## Connect on Windows

Tako Mail uses GPT-6.3 Astra (`gpt-6.3-astra`) for everything, including cards, translations, tools and the sample test. There is no second model. Codes and pickup numbers are recognized on the device, also during an outage.

Choose **Connect AI next** after adding a mailbox, or open **Settings → AI**.

| Connection | Setup | Usage |
| --- | --- | --- |
| [ChatGPT account](../release/previews/connect.png) | Choose **ChatGPT account** and agree in the browser. | Requests use your [ChatGPT plan or credits](https://developers.openai.com/siwc/token-sharing-open-source). You can manage limits in [ChatGPT settings](https://chatgpt.com/settings/usage). |
| [OpenAI API key](../release/previews/key.png) | Paste a key and choose **Check it**. | OpenAI bills API usage separately. |

**Check it** looks for the exact model in the OpenAI catalog without sending any mail. A visible model does not guarantee available quota.

On the last step, **Read the emails that are already here too** is ticked. Clear it to start with new mail only. Messages fetched later as older history are never read by themselves. Connecting also turns on translation, unless **Settings → Reading mail → Translate into** is set to **No translation**.

In **Settings → AI** you can pause reading with **Read new mail by itself**, see what was used today, and use **Try one** to send a built-in sample email. The result shows in Settings and uses a small amount of your plan.

If [usage runs out](../release/previews/limit.png), requests pause until you choose **Go on** or the limit resets. Cancelling or failing a switch keeps the previous connection. Tako Mail never switches billing methods or models by itself. A connection saved by an older version with another model checks the same account’s catalog before the next request, and an older metered API connection asks before it changes models.

ChatGPT sign-in and generation follow the system network settings through an isolated, in-memory Electron session. If sign-in fails, the app distinguishes an HTTP 403 web page, an access denial and an account that does not list Astra. See [ChatGPT connection checks](./chatgpt-connection.md).

## Cards

Astra reads each eligible email once and decides whether it asks for something. If it does, it names one of these kinds and fills in the facts. The app owns the picture, the controls and what a click does.

| Badge | Kinds |
| --- | --- |
| Blue, waits for your answer | Invitation, choose a time, time changed, approval, form, seats, pick one, documents, quotes, progress, running order, added by you |
| Green, ready to use | Code, pickup, boarding, ticket, stay, timed download |
| Orange, to be done somewhere | Payment, signature, sign-in check, price rise, assessment, credits, closing down, subscription |
| Purple, wait and see | Schedule, delivery, refund, application, new place, waiting for a reply |

- A choice on a card writes the reply. You see what goes out, can change every word, and nothing is sent before you choose **Send**. Replies in another language show both versions.
- Buttons that lead to a website show where the link really goes first. When you come back, you say whether it is done.
- The lines a card was made from are marked in yellow in the email. A card that Astra is not sure about says what is missing or does not match, for example a weekday that is not that date, and offers to ask.
- Amounts that do not add up, weekdays that do not match and days that have passed are checked on the device.
- An email that takes too long to be read keeps its place on Today with its own words.
- When a message replaces an earlier one, Today shows the newest. The older one links to it. Calendar revisions are also matched locally by event and occurrence.
- **More → Another kind of card** corrects a card. Mail from the same sender is read that way from then on.
- Emails without a task get a key sentence, a topic and, for newsletters, what stands out. Newsletters can also have a card, for example for an offer with a deadline.

Astra can make mistakes. Check the email before you rely on a summary, an amount or a deadline. A late result never replaces what you did in the meantime, such as finishing an email, correcting a card or starting a draft.

## Make a tool

Open an email and choose [**Make a tool**](../release/previews/tool.png) next to it. Say what you want in one sentence, such as “split this between people” or “compare both prices at my quantity”, or take a suggestion. Astra writes a small program for this email. It is tried out before you see it. Choose **Use this one** to keep it with the email, or **Change the tool** to describe what should be different.

Changes in the tool are calculated on the device. A tool can copy text, save a text file or open a draft for you to check. It cannot choose recipients, send mail, make network calls or read the mailbox. The trial detects programs that do not run. It cannot verify the reasoning behind a calculation.

Asking for a tool on an email from before the connection lets Astra read that one email. Programs that earlier versions created by themselves stay saved but no longer run.

The sample offers a few suggestions that work without a connection. The [design and product research in Chinese](./生成式邮件操作研究.md), the [comparison of designs](./自动操作取舍.html) and the [offline walkthrough](../release/Tudo%20Mail%20-%20预制操作体验.html) show how this started, in the previous interface.

## Two-way translation

**Settings → Reading mail → Translate into** sets the language you read, independently of the interface. Mail in that language is not translated. Everything else shows the translation, and **Show original** switches back with tables, buttons and pictures in place.

Write your reply in your own language. It goes out in the language of the email you answer, and you see what the other side will get before you send. Editing waits for the new translation. Click the language to choose another one for this reply, or **Don’t translate** to send your own words. **Settings → Answering → Translate into their language** turns this off for all replies. In Sent, you can switch between what you wrote and what went out.

When a translation fails, your text stays and nothing is sent. You can try again or send it as written. New messages without an earlier email go out as you write them. **Rewrite → In English** puts them into English.

New mail and the 50 most recent emails are translated in the background, older ones as they appear on screen. **Settings → Reading mail → Translate older mail too** works through the rest, except for the trash, mail that seems to hold a password, and what is translated already. You can stop and go on at any time. Long messages may use more than one request.

To translate a single email without turning this on, choose **More → Translate into**. Translations are saved with the local message. **More → Translate again** requests a fresh one. Mail on the server stays as it is.

## What leaves your device

- AI starts disconnected. The sample, the web app and the offline HTML work locally.
- **For cards**, each request contains a subject and up to 6,000 characters of the current message text, with the times it was sent and received. It may include up to four earlier excerpts from the same source, each with a date, up to 140 subject characters and 260 text characters, and the names of up to 12 topics, so that mail about the same matter ends up together. Common quoted history is removed, recognized addresses and long identifiers are masked, and links are replaced by their number. These filters can miss sensitive information. Only connect a provider you trust with your mail.
- **For translation**, the subject and the full text of mail in another language are sent, and your reply after a pause in typing. To keep the context, a reply can include up to 6,000 characters of the email it answers.
- **For a tool**, your request is sent with the same text as for a card. An unsuccessful program can cause one more request with a general failure category. Values you enter in a tool stay on this device.
- Attachments, attachment names, recognized codes and pickup numbers, sender headers and mailbox passwords are never part of a request. Drafts are only sent to be translated or when you choose **Rewrite**. Mail that seems to hold a password is left out.
- Tools run in a dedicated worker with isolated QuickJS runtimes, execution limits and a restricted display parser. Email HTML never runs.
- **Change picture → Let AI draw** uses the Codex you are signed in to on this computer and sends only the line you type.
- Windows protects saved connection credentials with Electron safeStorage. Disconnecting removes local tokens or the key and keeps your cards. A saved ChatGPT registration can be reused for that account. If remote sign-out cannot be confirmed, review app access in ChatGPT.
- Results are saved with the message. Three unusable answers in a row pause the queue.
