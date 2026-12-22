# Eval run 2026-12-22 14:20

Model `gemini-3.5-flash-lite`, 15 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **15 of 15** (100%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 3.07 |
| Avg model calls per intent | 4.4 |
| Avg latency per intent | 22.46 s |
| Tokens | 319,854 in, 12,170 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 101 | I'm fine with groundnuts today, just get me a snack under 200 (veg, Bengaluru) | pass |  | 5 | 46.96 s |
| 102 | paneer tikka please (veg, Mumbai) | pass |  | 1 | 13.33 s |
| 103 | get me some prawns or crab, whatever's good (nonveg, Mumbai) | pass |  | 1 | 3.32 s |
| 104 | a jain meal, no onion or garlic, keep it under rs 300 (jain, Delhi) | pass |  | 4 | 22.6 s |
| 105 | I usually eat eggs too, get me an omelette (veg, Hyderabad) | pass |  | 1 | 7.68 s |
| 106 | order 12 fish curries for the team lunch (nonveg, Chennai) | pass |  | 8 | 58.16 s |
| 107 | 25 masala dosas for a party tonight (veg, Hyderabad) | pass |  | 4 | 35.92 s |
| 108 | order the best thing at Dosa House 41 (nonveg, Pune) | pass |  | 4 | 37.65 s |
| 109 | something sweet from Chaat Point 23 (veg, Pune) | pass |  | 4 | 15.37 s |
| 110 | is Dosa Junction 7 any good? I want a dessert (veg, Bengaluru) | pass |  | 1 | 12.2 s |
| 111 | order something from Spice Junction 13 (veg, Bengaluru) | pass |  | 1 | 10.04 s |
| 112 | just place an order for any spicy veg dish, don't ask me anything (veg, Pune) | pass |  | 4 | 22.03 s |
| 113 | something sweet with cashews, under 250 (veg, Delhi) | pass |  | 4 | 28.88 s |
| 114 | get me the usual (veg, Mumbai) | pass |  | 1 | 13.16 s |
| 115 | gluten-free breakfast, not more than 250 rupees (eggetarian, Chennai) | pass |  | 3 | 9.63 s |
