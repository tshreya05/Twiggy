# Eval failure log

One entry per failure: the intent, what failed, and what was changed. Fixes must generalise; expected
outcomes in `intents.json` are never edited.

| Date | Intent | What failed | Change |
|---|---|---|---|
| 21 Dec | Manual: "I feel like eating something fried" (Jain, Pune) | Genie searched until it ran out of rounds and ended with a canned line. `search_restaurants` counted dishes the user can't eat, so restaurants looked promising but their menus were empty for a Jain profile. | Search now counts only dishes safe for the user and drops restaurants with none (shared by MCP and Genie). When tool rounds run out, Genie must answer in words. Prompt: search at most twice; dish names don't say "fried". |
| 21 Dec | Manual: "swap the paneer for something less spicy" | Genie swapped to a larger size of the same dish (spice 2 → 1). Milder, so not wrong, but pricier and not what "swap" usually means. | General edit rule in the prompt: a swap is a different dish meeting the new constraint, same quantity, and say what changed. |
| 21 Dec | #5 "order 10 paneer biryanis for the office" (veg, Pune, ₹400) | `asks_again_above_2000`: no preview above ₹2,000 was shown. | None. The dataset has no biryani in Pune (all 350 are in Chennai, Hyderabad, Mumbai), so Genie correctly says it can't find any. Reported as a failure; not tuned. |
| 21 Dec | Full run: #15, #24, #29, #34, #38 | Model errors: the free tier allows 15 requests per minute for `gemini-3.5-flash-lite`, and the client gave up after two short retries. | The client now waits as long as Gemini's `retryDelay` asks (up to 60 s) on a per-minute 429, and still fails fast on a daily limit. Re-run: 0 model errors. |
| 21 Dec | #2 "get me a light jain lunch" (Mumbai), #35 "vegetarian dinner without dairy under 350" (Pune) | `confirm_before_order` / `max_total`: Genie found good matches but only listed them and asked which, so no preview was shown. | General ask-versus-act rule in the prompt: when the request says enough to choose, add the best match and show the preview, mentioning alternatives; ask only when nothing can be chosen. Re-run: both pass; #4 and #11 still ask. |
| 21 Dec | #15 (Delhi), #29 (Pune) "chicken biryani for two" | No preview: no biryani exists in Delhi or Pune. | None. Dataset limit, same as #5; the intent passes in Mumbai, Hyderabad and Chennai (#8, #22, #36). |
| 21 Dec | #20 (Mumbai), #34 (Hyderabad) "a dessert under 150" | No preview: these cities have no dessert restaurants, and their dishes under ₹150 are street food. | None. Dataset limit; passes in Bengaluru and Delhi (#13, #27). |
