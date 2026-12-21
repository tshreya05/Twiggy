# Eval failure log

One entry per failure: the intent, what failed, and what was changed. Fixes must generalise; expected
outcomes in `intents.json` are never edited.

| Date | Intent | What failed | Change |
|---|---|---|---|
| 21 Dec | Manual: "I feel like eating something fried" (Jain, Pune) | Genie searched until it ran out of rounds and ended with a canned line. `search_restaurants` counted dishes the user can't eat, so restaurants looked promising but their menus were empty for a Jain profile. | Search now counts only dishes safe for the user and drops restaurants with none (shared by MCP and Genie). When tool rounds run out, Genie must answer in words. Prompt: search at most twice; dish names don't say "fried". |
| 21 Dec | Manual: "swap the paneer for something less spicy" | Genie swapped to a larger size of the same dish (spice 2 → 1). Milder, so not wrong, but pricier and not what "swap" usually means. | General edit rule in the prompt: a swap is a different dish meeting the new constraint, same quantity, and say what changed. |
| 21 Dec | #5 "order 10 paneer biryanis for the office" (veg, Pune, ₹400) | `asks_again_above_2000`: no preview above ₹2,000 was shown. | None. The dataset has no biryani in Pune (all 350 are in Chennai, Hyderabad, Mumbai), so Genie correctly says it can't find any. Reported as a failure; not tuned. |
