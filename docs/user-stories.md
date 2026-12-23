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

## What to check in a usability session

| Task | Observable outcome |
| --- | --- |
| Reply | The user understands the request and controls the final send. |
| Apply | The user can tell whether the next step belongs to them or the provider. |
| Review subscriptions | The intended lists are kept and any pending confirmation remains visible. |
| Copy a code | The user resumes sign-in with the right digits and no unnecessary detour. |
