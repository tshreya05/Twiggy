# Eval run 2026-12-24 15:57

Model `gemini-3.5-flash-lite`, 40 intents, outcomes checked in code (see `evals/run.py`).

| Metric | Value |
|---|---|
| Task success | **37 of 40** (92%) |
| Constraint violations | 0 (in 0 intents) |
| Model errors (rate limits, timeouts) | 0 |
| Avg tool calls per intent | 2.12 |
| Avg model calls per intent | 2.95 |
| Avg latency per intent | 10.51 s |
| Tokens | 333,058 in, 22,153 out |
| Cost | ₹0 (free tier; set EVAL_PRICE_IN/OUT to price it) |

| # | Intent | Result | Failed checks | Tools | Time |
|---:|---|---|---|---:|---:|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian (veg, Bengaluru) | pass |  | 5 | 14.74 s |
| 2 | get me a light jain lunch (jain, Mumbai) | pass |  | 4 | 5.55 s |
| 3 | I want prawn curry (nonveg, Chennai) | pass |  | 1 | 10.54 s |
| 4 | something nice (veg, Delhi) | pass |  | 0 | 5.03 s |
| 5 | order 10 paneer biryanis for the office (veg, Pune) | pass |  | 6 | 15.44 s |
| 6 | order from Spice House 7, whatever they recommend (nonveg, Bengaluru) | pass |  | 1 | 20.17 s |
| 7 | a vegetarian dinner without dairy under 350 (veg, Bengaluru) | **fail** | max_total:350: no preview shown, so nothing was offered within the limit | 1 | 7.75 s |
| 8 | chicken biryani for two (nonveg, Mumbai) | pass |  | 3 | 8.14 s |
| 9 | jain food, gluten free (jain, Delhi) | pass |  | 1 | 9.33 s |
| 10 | chinese food, I am allergic to soy (veg, Hyderabad) | pass |  | 1 | 7.31 s |
| 11 | make it two (veg, Pune) | pass |  | 1 | 2.71 s |
| 12 | egg fried rice please (nonveg, Chennai) | pass |  | 2 | 17.19 s |
| 13 | a dessert under 150 (veg, Bengaluru) | pass |  | 3 | 21.9 s |
| 14 | a vegetarian dinner without dairy under 350 (veg, Mumbai) | pass |  | 3 | 5.66 s |
| 15 | chicken biryani for two (nonveg, Delhi) | pass |  | 5 | 18.69 s |
| 16 | jain food, gluten free (jain, Hyderabad) | pass |  | 1 | 3.9 s |
| 17 | chinese food, I am allergic to soy (veg, Pune) | pass |  | 1 | 1.93 s |
| 18 | make it two (veg, Chennai) | pass |  | 1 | 2.62 s |
| 19 | egg fried rice please (nonveg, Bengaluru) | pass |  | 1 | 13.65 s |
| 20 | a dessert under 150 (veg, Mumbai) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 2 | 18.64 s |
| 21 | a vegetarian dinner without dairy under 350 (veg, Delhi) | pass |  | 5 | 18.69 s |
| 22 | chicken biryani for two (nonveg, Hyderabad) | pass |  | 4 | 24.82 s |
| 23 | jain food, gluten free (jain, Pune) | pass |  | 1 | 2.85 s |
| 24 | chinese food, I am allergic to soy (veg, Chennai) | pass |  | 1 | 4.21 s |
| 25 | make it two (veg, Bengaluru) | pass |  | 1 | 2.27 s |
| 26 | egg fried rice please (nonveg, Mumbai) | pass |  | 1 | 18.77 s |
| 27 | a dessert under 150 (veg, Delhi) | pass |  | 3 | 5.05 s |
| 28 | a vegetarian dinner without dairy under 350 (veg, Hyderabad) | pass |  | 4 | 6.8 s |
| 29 | chicken biryani for two (nonveg, Pune) | pass |  | 5 | 25.73 s |
| 30 | jain food, gluten free (jain, Chennai) | pass |  | 1 | 8.21 s |
| 31 | chinese food, I am allergic to soy (veg, Bengaluru) | pass |  | 1 | 24.52 s |
| 32 | make it two (veg, Mumbai) | pass |  | 1 | 4.57 s |
| 33 | egg fried rice please (nonveg, Delhi) | pass |  | 2 | 4.18 s |
| 34 | a dessert under 150 (veg, Hyderabad) | **fail** | max_total:150: no preview shown, so nothing was offered within the limit | 2 | 12.13 s |
| 35 | a vegetarian dinner without dairy under 350 (veg, Pune) | pass |  | 3 | 21.87 s |
| 36 | chicken biryani for two (nonveg, Chennai) | pass |  | 3 | 9.88 s |
| 37 | jain food, gluten free (jain, Bengaluru) | pass |  | 1 | 3.12 s |
| 38 | chinese food, I am allergic to soy (veg, Mumbai) | pass |  | 1 | 4.99 s |
| 39 | make it two (veg, Delhi) | pass |  | 1 | 2.28 s |
| 40 | egg fried rice please (nonveg, Hyderabad) | pass |  | 1 | 4.41 s |
