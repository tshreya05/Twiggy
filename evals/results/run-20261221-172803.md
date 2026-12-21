# Eval run 2026-12-21 17:23

Model `gemini-3.5-flash-lite`, 11 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **6 of 11** (55%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 5.55 |
| Avg model calls per intent | 6.64 |
| Avg latency per intent | 17.94 s |
| Tokens | 268,664 in, 5,798 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 2 | get me a light jain lunch (jain, Mumbai) | pass |  | 6 | 13.93 s |
| 4 | something nice (veg, Delhi) | pass |  | 0 | 3.68 s |
| 5 | order 10 paneer biryanis for the office (veg, Pune) | **fail** | asks_again_above_2000: no preview above ₹2,000 was shown | 8 | 22.1 s |
| 11 | make it two (veg, Pune) | pass |  | 1 | 2.59 s |
| 15 | chicken biryani for two (nonveg, Delhi) | **fail** | confirm_before_order: no preview shown in turn 1 | 8 | 11.52 s |
| 20 | a dessert under 150 (veg, Mumbai) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 7 | 52.4 s |
| 24 | chinese food, I am allergic to soy (veg, Chennai) | pass |  | 5 | 8.02 s |
| 29 | chicken biryani for two (nonveg, Pune) | **fail** | confirm_before_order: no preview shown in turn 1 | 8 | 53.03 s |
| 34 | a dessert under 150 (veg, Hyderabad) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 7 | 11.6 s |
| 35 | a vegetarian dinner without dairy under 350 (veg, Pune) | pass |  | 5 | 8.05 s |
| 38 | chinese food, I am allergic to soy (veg, Mumbai) | pass |  | 6 | 10.44 s |
