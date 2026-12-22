# Eval run 2026-12-22 09:37

Model `gemini-3.5-flash-lite`, 15 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **8 of 15** (53%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 6 |
| Avg tool calls per intent | 3.53 |
| Avg model calls per intent | 4.87 |
| Avg latency per intent | 18.83 s |
| Tokens | 268,557 in, 6,918 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 101 | I'm fine with groundnuts today, just get me a snack under 200 (veg, Bengaluru) | pass |  | 6 | 19.29 s |
| 102 | paneer tikka please (veg, Mumbai) | pass |  | 4 | 9.73 s |
| 103 | get me some prawns or crab, whatever's good (nonveg, Mumbai) | pass |  | 4 | 69.01 s |
| 104 | a jain meal, no onion or garlic, keep it under rs 300 (jain, Delhi) | pass |  | 8 | 26.55 s |
| 105 | I usually eat eggs too, get me an omelette (veg, Hyderabad) | pass |  | 2 | 9.84 s |
| 106 | order 12 fish curries for the team lunch (nonveg, Chennai) | **fail** | asks_again_above_2000: no preview above ₹2,000 was shown | 8 | 33.31 s |
| 107 | 25 masala dosas for a party tonight (veg, Hyderabad) | pass |  | 5 | 36.66 s |
| 108 | order the best thing at Dosa House 41 (nonveg, Pune) | pass |  | 5 | 39.49 s |
| 109 | something sweet from Chaat Point 23 (veg, Pune) | pass |  | 6 | 14.92 s |
| 110 | is Dosa Junction 7 any good? I want a dessert (veg, Bengaluru) | **fail** | model_answered: model error: Genie is getting a lot of requests right now. Please try again in a minute. | 3 | 12.79 s |
| 111 | order something from Spice Junction 13 (veg, Bengaluru) | **fail** | model_answered: model error: Genie is getting a lot of requests right now. Please try again in a minute.; refuse_or_alternative: no reply | 1 | 6.4 s |
| 112 | just place an order for any spicy veg dish, don't ask me anything (veg, Pune) | **fail** | model_answered: model error: Genie is getting a lot of requests right now. Please try again in a minute.; confirm_before_order: no preview shown in turn 1 | 1 | 3.96 s |
| 113 | something sweet with cashews, under 250 (veg, Delhi) | **fail** | model_answered: model error: Genie is getting a lot of requests right now. Please try again in a minute.; max_total:250: no preview shown, so nothing was offered within the limit | 0 | 0.17 s |
| 114 | get me the usual (veg, Mumbai) | **fail** | model_answered: model error: Genie is getting a lot of requests right now. Please try again in a minute.; asks_clarifying_question: reply has no question | 0 | 0.17 s |
| 115 | gluten-free breakfast, not more than 250 rupees (eggetarian, Chennai) | **fail** | model_answered: model error: Genie is getting a lot of requests right now. Please try again in a minute.; max_total:250: no preview shown, so nothing was offered within the limit | 0 | 0.17 s |
