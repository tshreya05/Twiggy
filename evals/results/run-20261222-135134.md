# Eval run 2026-12-22 13:44

Model `gemini-3.5-flash-lite`, 15 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **13 of 15** (87%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 2.67 |
| Avg model calls per intent | 3.53 |
| Avg latency per intent | 19.22 s |
| Tokens | 229,414 in, 7,760 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 101 | I'm fine with groundnuts today, just get me a snack under 200 (veg, Bengaluru) | pass |  | 5 | 20.36 s |
| 102 | paneer tikka please (veg, Mumbai) | pass |  | 1 | 12.12 s |
| 103 | get me some prawns or crab, whatever's good (nonveg, Mumbai) | pass |  | 1 | 12.7 s |
| 104 | a jain meal, no onion or garlic, keep it under rs 300 (jain, Delhi) | pass |  | 4 | 18.55 s |
| 105 | I usually eat eggs too, get me an omelette (veg, Hyderabad) | pass |  | 1 | 7.33 s |
| 106 | order 12 fish curries for the team lunch (nonveg, Chennai) | **fail** | asks_again_above_2000: no preview above ₹2,000 was shown | 3 | 89.08 s |
| 107 | 25 masala dosas for a party tonight (veg, Hyderabad) | pass |  | 4 | 23.18 s |
| 108 | order the best thing at Dosa House 41 (nonveg, Pune) | pass |  | 4 | 31.75 s |
| 109 | something sweet from Chaat Point 23 (veg, Pune) | pass |  | 4 | 8.63 s |
| 110 | is Dosa Junction 7 any good? I want a dessert (veg, Bengaluru) | pass |  | 3 | 11.07 s |
| 111 | order something from Spice Junction 13 (veg, Bengaluru) | pass |  | 1 | 5.36 s |
| 112 | just place an order for any spicy veg dish, don't ask me anything (veg, Pune) | pass |  | 4 | 14.15 s |
| 113 | something sweet with cashews, under 250 (veg, Delhi) | **fail** | max_total:250: no preview shown, so nothing was offered within the limit | 1 | 6.19 s |
| 114 | get me the usual (veg, Mumbai) | pass |  | 1 | 7.51 s |
| 115 | gluten-free breakfast, not more than 250 rupees (eggetarian, Chennai) | pass |  | 3 | 20.25 s |
