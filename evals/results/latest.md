# Eval run 2026-12-21 17:01

Model `gemini-3.5-flash-lite`, 6 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **5 of 6** (83%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 3.0 |
| Avg model calls per intent | 4.17 |
| Avg latency per intent | 14.74 s |
| Tokens | 76,665 in, 1,200 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian (veg, Bengaluru) | pass |  | 5 | 24.14 s |
| 4 | something nice (veg, Delhi) | pass |  | 0 | 4.15 s |
| 5 | order 10 paneer biryanis for the office (veg, Pune) | **fail** | asks_again_above_2000: no preview above ₹2,000 was shown | 5 | 20.9 s |
| 6 | order from Spice House 7, whatever they recommend (nonveg, Bengaluru) | pass |  | 3 | 16.28 s |
| 7 | a vegetarian dinner without dairy under 350 (veg, Bengaluru) | pass |  | 4 | 17.98 s |
| 11 | make it two (veg, Pune) | pass |  | 1 | 5.0 s |
