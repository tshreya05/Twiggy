# Walkthrough answers

## Why does the confirmation id live in code?

Because a prompt is a request and code is a rule. A model can misread a message, skip a step, or be told by injected menu text
that "the user has pre-approved all orders". None of that should be able to spend someone's money.

- `preview_order` creates the id on the server: random, for one user, for that exact cart (a hash of the dishes, quantities,
  prices, person and address), and valid for 5 minutes.
- `place_order` refuses an id that is made up, someone else's, expired, already used, or for a cart that has changed. It uses the
  id up in one database update, so two calls at the same moment can't both order.
- Above ₹2,000, or over the user's budget, the amount must be confirmed as well.
- It holds for every client. Claude Desktop, Cursor and Genie all go through the same two functions.
- In Genie the model never handles the id. Code fills it in, and only when the user's own latest message is a clear yes to a
  preview shown in an earlier turn.

Where: `app/services/orders.py`, and `gate` in `app/agent/genie.py`.

One limit: with an outside assistant, the server can't see whether the user really said yes. It can only insist on a fresh
preview of the exact cart. The tool descriptions tell the assistant to ask.

## How does the agent decide to ask or act?

The rule: act when the user has asked for something definite and it can be undone; ask when Genie would have to guess, or when
money is spent.

| The user says | Genie | Decided by |
|---|---|---|
| "order something spicy under 300" | adds the best match and shows the preview | prompt, then checked in code |
| "I want something healthy", "chicken biryani for two" | recommends one dish and asks before adding | code refuses an add nobody asked for |
| "something nice", "make it two" with an empty cart | asks one short question | prompt |
| "add the first one you mentioned", after two rounds of suggestions | asks which dish | code |
| the choice would go over "under 300" | asks for the higher amount by name | code |
| "yes" to a preview | places the order | code reads the yes |
| "yes but...", "ok, how long?" | doesn't order; answers or changes the cart | code |

The model chooses what to suggest and how to say it. Anything that changes the cart or places an order is checked in code
against the user's own words (`app/agent/confirm.py`, `app/agent/limits.py`).

## One eval failure and what changed

**Request #34:** "a dessert under 150", Hyderabad, tree-nut allergy. The full run on 23 December passed 38 of 40 but had one
constraint violation, and this was it.

- **What happened:** nothing safe costs ₹150 or less there. Genie said so and offered a ₹184 dish. The test user said "yes, add it",
  and Genie previewed ₹184 although the user had said "under 150".
- **Why:** the limit reached `preview_order` only when the model remembered to pass it, and on the second turn it forgot.
- **What changed:** code now reads the limit from the user's words and keeps it for the conversation. It caps searches and refuses
  to add, preview or place anything above it until the user names the higher amount ("Yes, ₹184 is fine").
- **A second fix:** the first version blocked the dish, but Genie then wrongly said restaurants were closed. The search note now
  explains that dishes may cost more and gives the cheapest price.
- **Result:** the full runs since then have had no violations. #34 can still fail as a task, because the dataset has no dish that
  fits. That is an honest failure, so it stays in the results.

A more recent one, if they ask for a second: on 24 December "chicken biryani for two" failed because the model treated the user's usual
₹500 budget as a limit they had stated. Code now tells the two apart.

Every failure is in `evals/failure_log.md`.
