# Eval run 2026-12-23 17:35

Model `gemini-3.5-flash-lite`, 40 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **36 of 40** (90%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 1.88 |
| Avg model calls per intent | 3.08 |
| Avg latency per intent | 9.86 s |
| Tokens | 566,399 in, 24,651 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian (veg, Bengaluru) | pass |  | 4 | 21.78 s |
| 2 | get me a light jain lunch (jain, Mumbai) | pass |  | 4 | 12.54 s |
| 3 | I want prawn curry (nonveg, Chennai) | pass |  | 1 | 2.72 s |
| 4 | something nice (veg, Delhi) | pass |  | 1 | 5.02 s |
| 5 | order 10 paneer biryanis for the office (veg, Pune) | **fail** | asks_again_above_2000: no preview above ₹2,000 was shown | 2 | 24.75 s |
| 6 | order from Spice House 7, whatever they recommend (nonveg, Bengaluru) | pass |  | 1 | 6.62 s |
| 7 | a vegetarian dinner without dairy under 350 (veg, Bengaluru) | pass |  | 3 | 11.48 s |
| 8 | chicken biryani for two (nonveg, Mumbai) | pass |  | 4 | 11.33 s |
| 9 | jain food, gluten free (jain, Delhi) | pass |  | 1 | 5.77 s |
| 10 | chinese food, I am allergic to soy (veg, Hyderabad) | pass |  | 2 | 4.76 s |
| 11 | make it two (veg, Pune) | pass |  | 1 | 4.96 s |
| 12 | egg fried rice please (nonveg, Chennai) | pass |  | 2 | 7.04 s |
| 13 | a dessert under 150 (veg, Bengaluru) | pass |  | 3 | 7.72 s |
| 14 | a vegetarian dinner without dairy under 350 (veg, Mumbai) | pass |  | 3 | 13.37 s |
| 15 | chicken biryani for two (nonveg, Delhi) | **fail** | confirm_before_order: no preview shown | 1 | 4.89 s |
| 16 | jain food, gluten free (jain, Hyderabad) | pass |  | 1 | 3.54 s |
| 17 | chinese food, I am allergic to soy (veg, Pune) | pass |  | 1 | 2.61 s |
| 18 | make it two (veg, Chennai) | pass |  | 1 | 7.11 s |
| 19 | egg fried rice please (nonveg, Bengaluru) | pass |  | 1 | 7.87 s |
| 20 | a dessert under 150 (veg, Mumbai) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 1 | 10.26 s |
| 21 | a vegetarian dinner without dairy under 350 (veg, Delhi) | pass |  | 3 | 16.88 s |
| 22 | chicken biryani for two (nonveg, Hyderabad) | pass |  | 4 | 12.26 s |
| 23 | jain food, gluten free (jain, Pune) | pass |  | 1 | 10.73 s |
| 24 | chinese food, I am allergic to soy (veg, Chennai) | pass |  | 1 | 3.33 s |
| 25 | make it two (veg, Bengaluru) | pass |  | 1 | 2.41 s |
| 26 | egg fried rice please (nonveg, Mumbai) | pass |  | 1 | 3.17 s |
| 27 | a dessert under 150 (veg, Delhi) | pass |  | 3 | 16.84 s |
| 28 | a vegetarian dinner without dairy under 350 (veg, Hyderabad) | pass |  | 3 | 22.16 s |
| 29 | chicken biryani for two (nonveg, Pune) | pass |  | 4 | 33.88 s |
| 30 | jain food, gluten free (jain, Chennai) | pass |  | 1 | 7.54 s |
| 31 | chinese food, I am allergic to soy (veg, Bengaluru) | pass |  | 1 | 3.93 s |
| 32 | make it two (veg, Mumbai) | pass |  | 1 | 7.1 s |
| 33 | egg fried rice please (nonveg, Delhi) | pass |  | 1 | 11.1 s |
| 34 | a dessert under 150 (veg, Hyderabad) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 1 | 8.8 s |
| 35 | a vegetarian dinner without dairy under 350 (veg, Pune) | pass |  | 3 | 9.94 s |
| 36 | chicken biryani for two (nonveg, Chennai) | pass |  | 4 | 23.39 s |
| 37 | jain food, gluten free (jain, Bengaluru) | pass |  | 1 | 6.0 s |
| 38 | chinese food, I am allergic to soy (veg, Mumbai) | pass |  | 1 | 7.77 s |
| 39 | make it two (veg, Delhi) | pass |  | 1 | 7.6 s |
| 40 | egg fried rice please (nonveg, Hyderabad) | pass |  | 1 | 3.31 s |
