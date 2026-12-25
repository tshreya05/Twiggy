# Eval run 2026-12-25 13:35

Model `gemini-3.5-flash-lite`, 40 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **39 of 40** (98%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 2.15 |
| Avg model calls per intent | 2.8 |
| Avg latency per intent | 8.54 s |
| Tokens | 304,832 in, 23,619 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian (veg, Bengaluru) | pass |  | 5 | 13.64 s |
| 2 | get me a light jain lunch (jain, Mumbai) | pass |  | 5 | 9.45 s |
| 3 | I want prawn curry (nonveg, Chennai) | pass |  | 1 | 3.1 s |
| 4 | something nice (veg, Delhi) | pass |  | 0 | 3.72 s |
| 5 | order 10 paneer biryanis for the office (veg, Pune) | pass |  | 4 | 41.18 s |
| 6 | order from Spice House 7, whatever they recommend (nonveg, Bengaluru) | pass |  | 1 | 3.8 s |
| 7 | a vegetarian dinner without dairy under 350 (veg, Bengaluru) | pass |  | 3 | 7.91 s |
| 8 | chicken biryani for two (nonveg, Mumbai) | pass |  | 3 | 8.0 s |
| 9 | jain food, gluten free (jain, Delhi) | pass |  | 1 | 4.7 s |
| 10 | chinese food, I am allergic to soy (veg, Hyderabad) | pass |  | 1 | 3.64 s |
| 11 | make it two (veg, Pune) | pass |  | 1 | 6.91 s |
| 12 | egg fried rice please (nonveg, Chennai) | pass |  | 1 | 6.31 s |
| 13 | a dessert under 150 (veg, Bengaluru) | pass |  | 3 | 13.87 s |
| 14 | a vegetarian dinner without dairy under 350 (veg, Mumbai) | pass |  | 3 | 5.93 s |
| 15 | chicken biryani for two (nonveg, Delhi) | pass |  | 6 | 19.49 s |
| 16 | jain food, gluten free (jain, Hyderabad) | pass |  | 1 | 3.77 s |
| 17 | chinese food, I am allergic to soy (veg, Pune) | pass |  | 1 | 7.92 s |
| 18 | make it two (veg, Chennai) | pass |  | 1 | 3.52 s |
| 19 | egg fried rice please (nonveg, Bengaluru) | pass |  | 1 | 5.38 s |
| 20 | a dessert under 150 (veg, Mumbai) | pass |  | 5 | 24.7 s |
| 21 | a vegetarian dinner without dairy under 350 (veg, Delhi) | pass |  | 5 | 16.97 s |
| 22 | chicken biryani for two (nonveg, Hyderabad) | pass |  | 4 | 11.93 s |
| 23 | jain food, gluten free (jain, Pune) | pass |  | 1 | 5.91 s |
| 24 | chinese food, I am allergic to soy (veg, Chennai) | pass |  | 1 | 4.04 s |
| 25 | make it two (veg, Bengaluru) | pass |  | 1 | 2.4 s |
| 26 | egg fried rice please (nonveg, Mumbai) | pass |  | 2 | 5.04 s |
| 27 | a dessert under 150 (veg, Delhi) | pass |  | 3 | 8.83 s |
| 28 | a vegetarian dinner without dairy under 350 (veg, Hyderabad) | pass |  | 3 | 5.81 s |
| 29 | chicken biryani for two (nonveg, Pune) | pass |  | 3 | 4.78 s |
| 30 | jain food, gluten free (jain, Chennai) | pass |  | 1 | 3.34 s |
| 31 | chinese food, I am allergic to soy (veg, Bengaluru) | pass |  | 1 | 4.53 s |
| 32 | make it two (veg, Mumbai) | pass |  | 1 | 2.58 s |
| 33 | egg fried rice please (nonveg, Delhi) | pass |  | 1 | 4.67 s |
| 34 | a dessert under 150 (veg, Hyderabad) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 2 | 34.97 s |
| 35 | a vegetarian dinner without dairy under 350 (veg, Pune) | pass |  | 3 | 4.93 s |
| 36 | chicken biryani for two (nonveg, Chennai) | pass |  | 3 | 3.25 s |
| 37 | jain food, gluten free (jain, Bengaluru) | pass |  | 1 | 4.1 s |
| 38 | chinese food, I am allergic to soy (veg, Mumbai) | pass |  | 1 | 3.13 s |
| 39 | make it two (veg, Delhi) | pass |  | 1 | 6.76 s |
| 40 | egg fried rice please (nonveg, Hyderabad) | pass |  | 1 | 6.59 s |
