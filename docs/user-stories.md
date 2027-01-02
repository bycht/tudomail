# Tako Mail · Product brief and user stories

## A day in the inbox

I’m signing up for a tool and the browser is waiting for a code. I want to copy it from my inbox and go straight back to the form.

Later, I have ten minutes between meetings. I need to know who is waiting for me and what they need. When Mia asks about a review, seeing the time and the question together is enough for me to answer. If I need more context, the original message should be one click away.

Some decisions take more work. Before I apply for a trial, I need to check the amount and deadline. After I apply, I need to know if the request went through and whether I have anything left to do.

I also want to catch up on newsletters without opening every issue. If I find a story worth reading, I can go straight to it. I only need subscription controls when I decide to change what I receive.

When support tells me that an invoice was fixed, I want to see what I asked for and what the billing team sent back, even if those messages used different addresses and subjects.

## Core story

As someone who uses email to get things done, I want to see the next action in each message, check the details and decide what happens, so I can return to the work that brought me here.

## 01 · Decide whether to reply

As the recipient of a request, I want to see the sender, the question and any relevant time or place together. That lets me decide whether I need to respond.

**Acceptance criteria**

- A meeting invitation preserves the actual question and the date or time when available. The original stays accessible.
- Reply opens an editable draft addressed to the right person. A different reply-to address is visible in the original.
- A suggested reply stays editable. Closing the editor preserves the draft.
- Ticking a card off clears the action, keeps the message under Done and sends nothing.

## 02 · Review an offer

As someone considering a trial, I want to verify the benefit, terms and deadline, then know the status after I apply.

**Acceptance criteria**

- The card shows the offer and the terms available in the message. Missing terms stay unspecified.
- Applying happens on the provider’s page. I see where the link really goes before it opens.
- When I come back, I say whether it is done. Until then the card stays. Marking it done makes no claim about the provider’s decision.

## 03 · Catch up on newsletters and manage subscriptions

As a newsletter reader, I want to understand what is new and decide which issues to read. I also want to stop receiving specific publications without losing their past issues.

**Acceptance criteria**

- Subscriptions shows the newest issue of each publication with the one line that stands out, apart from the tasks on Today. I can open the issue, read earlier ones and mark them all read. None of these actions starts an unsubscribe request.
- Under Manage, multiple messages from one list appear as a single choice. Different lists using the same sender remain separate when list identifiers are available.
- I can review the selected lists and leave individual publications unchecked before confirming.
- The demo reports each outcome. A subscription that requires another confirmation stays open until resolved.
- On Windows I can send a one-click request for an eligible list from an open issue. Under Manage I can select several lists and send one verified request per list and receiving address. My original messages stay available. One box at the top selects every list I have not left yet.
- Each accepted request is labeled as submitted. Failed, unverified and uncertain requests stay open. I can use a publisher link if available. Sending new issues straight to Done remains a separate local choice.

## 04 · Copy a sign-in code

As someone in the middle of signing in, I want to copy the latest valid code without opening the full message.

**Acceptance criteria**

- Show the sender and the code on the card, and how long it is valid when the message states it.
- With Tako Mail running on Windows, I can copy a newly received code directly from a notification and keep typing in my browser. The notification hides the digits. A newer code from the same sender replaces the previous shortcut.
- One click copies the digits, including leading zeroes. Confirm only after the copy succeeds.
- Expired codes cannot be copied from the card and leave Today after half an hour.
- A code that could not be recognized keeps its card, which leads to the email.

## 05 · Connect once and choose how usage is billed

I already pay for AI. I want to choose which account or API key Tako Mail uses, understand what it will read and keep control of spending.

**Acceptance criteria**

- Settings offers a subscription and an API key. Each path identifies who will receive message text and how requests are billed.
- I can authorize an eligible ChatGPT plan through my browser. Without plan permission, no mail goes to the model.
- With a key, I can check the provider's model catalog without sharing a message and confirm a model before processing begins.
- I see how many existing messages are eligible. I can leave those messages untouched and start with new mail.
- I can cancel a switch and retain my previous connection. A limit pauses processing. The app never silently chooses a different billing method.

## 06 · Open Today and make the decision

An email offers me several times. Another lists the documents I need to bring. I want to open Today and deal with each request right there, without opening the message to ask for help first.

**Acceptance criteria**

- After I connect, the desktop app prepares incoming local messages in the background. I can keep reading mail or switch inboxes.
- A message leads with the outcome, change or next step and retains relevant dates, amounts and conditions. An informational message can have a summary without a task. The original stays available.
- A choice on a card writes the reply, and I check it before it goes. I get a normal reply field for open questions. A request for several required items shows them together. A change can include the previous and current values and a copyable reference.
- A notification can stay in Inbox. A detected login code is handled on this device.
- When I correct a card, finish a message or start a draft, a delayed model result must respect my work. I can undo a correction.
- A card that is not sure, misses a fact or does not add up says so and offers to ask.
- Existing cards and drafts remain usable after I disconnect. Only my decisions trigger external actions.

## 07 · Use my preferred language

As a reader who works across languages, I want to switch the interface without starting over or changing my mail.

- In Settings, English, 简体中文 and 日本語 each appear in their own language. Selecting one updates the open window and keeps my current view.
- The setting stays on this device across restarts and applies to both inboxes. Existing accounts start in English.
- Dates, action labels, sample mail, keyboard shortcuts and connection messages use the selected language. Imported mail, saved replies and checked items stay intact.
- New AI requests ask for a title in the selected language and a reply in the language of the original message. A language change never resubmits mail or spends additional credits.

## 08 · Read several mailboxes together

I use a personal mailbox and an address on my website. I want one place to find mail and decide what needs my attention.

- I can connect a mailbox using its full address. If Tako Mail finds no configuration, I can choose a host or enter my IMAP and SMTP details separately.
- Inbox, Today, search and unread counts combine all active mailboxes. Reading a message requires no account switch.
- I can name a mailbox in Settings. I see the same name on messages and when I choose a sender. It never changes my outgoing name.
- When two providers deliver the same message, I see one item and one decision. A second message with different content stays separate.
- Pausing a mailbox stops its network activity. Other accounts keep receiving messages. Removing it leaves the original mailbox alone and preserves shared items, drafts and sent records.
- After I restart, new mail can arrive without another sign-in. Adding a mailbox does not automatically spend AI credits on its initial history.

## 09 · Send from the right address

As someone whose personal domain may forward to another mailbox, I want my replies to carry the address the sender originally contacted.

- I can attach an authorized sending address to a mailbox, using that account’s SMTP connection or a separate server. This adds no duplicate inbox.
- A new message starts with my default address. A reply uses the receiving mailbox or its matching address in To or Cc. I can inspect and change From before sending.
- When I reopen a draft, my chosen address is preserved. If it is no longer available, I choose another before sending.
- I can attach files and add visible or blind copies. The message headers delivered to recipients exclude blind addresses.
- A rejected message remains editable. If the server accepts only some addresses, I see a draft with the remaining addresses in their original fields. Retrying it skips everyone the server already accepted.

## 10 · Return to an action at a specific time

I want to defer a decision without losing its context or copying a date into another app.

- I can choose a preset or pick a date on the calendar, adjust the time with the keyboard and check the result before saving.
- I can move across months and years. Past or impossible times cannot be saved.
- Putting it off keeps the message and its draft together. It returns when due or when I next open Tako Mail.

## 11 · Follow up if nobody replies

While writing, I can choose a reminder for 1, 3 or 7 days after sending. I can leave it off for routine messages.

- The timer starts after my provider accepts the message. In Sent, I can change the time or cancel the reminder.
- A matching reply from a recipient clears the task. A vacation response or another email with the same subject keeps it active.
- When the deadline passes, I can review the sent message from Today or a desktop alert. Writing a follow-up opens a draft for me to review and send.

## 12 · Read a conversation across addresses and subjects

As someone who keeps in touch by email, I want to follow the conversation with a person or organization without rebuilding it from separate folders.

**Acceptance criteria**

- Inbox defaults to Mail, where every received email opens individually. I can select Topics or Conversations, and the app remembers my choice. Looking up a conversation from a message keeps my preferred view, filters and place in the list.
- Conversations place incoming and finished messages on the left and my sent replies on the right. Dates, subjects, addresses and attachments provide context. I can search, read the original and answer an earlier message.
- The list tells me how many emails from each contact or topic are unread. The numbers leave out what I finished or put off, and mail that arrives in the conversation I am looking at counts as read.
- A known service can have several addresses under one name and logo. A matching display name alone cannot merge contacts. I can rename, merge and separate contacts locally without changing the original messages.
- My visible recipients determine where a sent copy appears. Bcc never becomes a chat contact. The reply editor shows its actual destination. A different Reply-To or a group of recipients requires review.
- On Windows, a provider’s readable Sent folder supplies earlier replies in pages. On file import I can identify my sending addresses for that batch. Drafts remain available after restart.

## 13 · Turn an unusual email into the tool I need

The print shop lists two prices. I want to see which costs less at my quantity, then work backwards from the money I have left. I can describe that goal in the reader without choosing an action category.

**Acceptance criteria**

- A pure receipt stays in Inbox. A request for outstanding documents inside a receipt is still considered. Codes and clear requests to acknowledge receipt can be handled locally.
- A connected model can supply a new layout and interaction logic with an eligible message. There is no required business category. A useful summary alone is sufficient for informational mail.
- A custom preview works before I apply it. Trying an input, cancelling or keeping the current version preserves the original message, current action and existing draft. The host displays which provider will receive my request and discloses the possible retry.
- Edits recalculate locally. I can change a value, reset it or return to saved values after a restart. If an edit fails I can correct it using the last working view. An unfinished calculation cannot be adopted.
- I can inspect a proposed reply before sending. The tool cannot change recipients, automatically submit a form or open an external page. I can still reply or finish the task using the mailbox controls.

## 14 · Read and reply across languages

I want to read a conversation and compose a reply in my preferred language while my correspondent receives the message in the language they used.

- I can set reading and reply languages separately, review usage terms and leave translation off.
- Inbox, Today, the reader and conversations show translated content when available. I can check the original without changing a reply or a task.
- I can translate one older message without turning on automatic translation, or process older mail in the background and pause or resume from Settings.
- I can reply to an untranslated archive message in my own language and preview the reply in the original sender's language.
- A reply matches the message I am answering. I can preview the outgoing wording, select another language or choose my own text. Ambiguous destinations require a choice.
- A failed or stale translation cannot be sent. Undo and retry retain my draft. Sent lets me compare the text I wrote with the text actually submitted.

## What to check in a usability session

| Task | Observable outcome |
| --- | --- |
| Copy a code | The user resumes sign-in with the right digits and no unnecessary detour. |
| Pick two seats | The reply names both seats, and the user knows that nothing was sent before choosing Send. |
| Answer in another language | The user can point out what the other side will read. |
| Finish and bring back | The user finishes an email in any of the three ways, finds it under Done and puts it back. |
| Put something off | The user selects a date next month and the email returns at the chosen local time. |
| Correct a card | The user changes what a card is about without asking how. |
| Make a tool | The user splits an amount between people and can say where the numbers come from. |
| Find an invoice | The user can see their request and the revised invoice in a single conversation and reply to the right address. |
| Read a newsletter | The user finds what stands out and a prior issue without entering subscription management. |
| Review subscriptions | The intended lists are kept and any pending confirmation remains visible. |
| Notice a false sender | The user sees why the links are off and moves the email to the junk. |
| Connect two accounts | One inbox shows new messages from each address, including a single copy of one shared delivery. |
| Reply to a forwarded message | The expected domain address appears in From and stays selected after a restart. |
| Fix one rejected address | The next submission includes only the previously rejected address. |
| Change language | The user can switch languages, find the same draft after restarting, and switch back. |
| Connect AI | The user can identify who pays for requests and what is sent before granting access. |
| Read a routine receipt | The acknowledgement is in Inbox and creates no task. |
