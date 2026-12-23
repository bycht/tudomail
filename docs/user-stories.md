# Breeze Mail · Product brief and user stories

## A day in the inbox

I’m signing up for a tool and the browser is waiting for a code. I want to copy it from my inbox and go straight back to the form.

Later, I have ten minutes between meetings. I need to know who is waiting for me and what they need. When Mia asks about a review, seeing the time and the question together is enough for me to answer. If I need more context, the original message should be one click away.

Some decisions take more work. Before I apply for a trial, I need to check the amount and deadline. After I apply, I need to know if the request went through and whether I have anything left to do.

Then there are the newsletters. I want to review each subscription once, keep the ones I enjoy and deal with the rest together. When I close my inbox, I want to know which decisions are finished and which will come back later.

## Core story

As someone who uses email to get things done, I want to see the next action in each message, check the details and decide what happens, so I can return to the work that brought me here.

## 01 · Decide whether to reply

As the recipient of a request, I want to see the sender, the question and any relevant time or place together. That lets me decide whether I need to respond.

**Acceptance criteria**

- A meeting invitation preserves the actual question and the date or time when available. The original stays accessible.
- Reply opens an editable draft addressed to the right person. A different reply-to address is visible in the original.
- A suggested reply stays editable. Closing the editor preserves the draft.
- Choosing No reply needed clears the action, keeps the message searchable and sends nothing.

## 02 · Review an offer

As someone considering a trial, I want to verify the benefit, terms and deadline, then know the status after I apply.

**Acceptance criteria**

- The card shows the offer and the terms available in the message. Missing terms stay unspecified.
- A supported application requires confirmation. Additional clicks while it is being submitted have no effect.
- A receipt distinguishes submission from approval. An incomplete request explains what remains to be done.
- The demo models a completed submission awaiting review. For imported mail, the user inspects the URL and continues on the provider’s site. Marking the local task done makes no claim about the provider’s decision.

## 03 · Review several subscriptions together

As a newsletter reader, I want to choose what to stop receiving without losing the publications I still read.

**Acceptance criteria**

- Multiple messages from one list appear as a single choice. Different lists using the same sender remain separate when list identifiers are available.
- I can review the selected lists and leave individual publications unchecked before confirming.
- The demo reports each outcome. A subscription that requires another confirmation stays open until resolved.
- For imported mail, the app can automatically archive selected lists on this device. Actual unsubscribe requests go through the publisher’s site.

## 04 · Copy a sign-in code

As someone in the middle of signing in, I want to copy the latest valid code without opening the full message.

**Acceptance criteria**

- Show the sender, arrival time and code on the card. Show expiry when the message states it.
- One click copies the digits, including leading zeroes. Confirm only after the copy succeeds.
- Expired codes lose priority and cannot be copied from the card. Demo codes can be regenerated locally.

## 05 · Connect once and choose how usage is billed

I already pay for AI. I want to choose which account or API key Breeze Mail uses, understand what it will read and keep control of spending.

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
- A time choice opens its prepared draft immediately. A request for several things shows them together. A change can include the previous and current values and a copyable reference.
- A notification can stay in Inbox. A detected login code is handled on this device.
- When I correct a card, archive a message or start a draft, a delayed model result must respect my work. I can undo a correction.
- Existing cards and drafts remain usable after I disconnect. Only my decisions trigger external actions.

## 07 · Use my preferred language

As a reader who works across languages, I want to switch the interface without starting over or changing my mail.

- In Settings, English, 简体中文 and 日本語 each appear in their own language. Selecting one updates the open window and keeps my current view.
- The setting stays on this device across restarts and applies to both inboxes. Existing accounts start in English.
- Dates, action labels, sample mail, keyboard shortcuts and connection messages use the selected language. Imported mail, saved replies and checked items stay intact.
- New AI requests ask for a title in the selected language and a reply in the language of the original message. A language change never resubmits mail or spends additional credits.

## What to check in a usability session

| Task | Observable outcome |
| --- | --- |
| Change language | The user can switch languages, find the same draft after restarting, and switch back. |
| Connect AI | The user can identify who pays for requests before granting access. |
| Review new cards | Options are ready on arrival and no further inference is needed to edit a reply. |
| Reply | The user understands the request and controls the final send. |
| Apply | The user can tell whether the next step belongs to them or the provider. |
| Review subscriptions | The intended lists are kept and any pending confirmation remains visible. |
| Copy a code | The user resumes sign-in with the right digits and no unnecessary detour. |
