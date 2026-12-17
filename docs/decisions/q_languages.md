---
id: q_languages
kind: question
status: open
origin: ai-unreviewed
human_input: in_3034, in_3036
date: 2026-12-17
depends_on:
  - dec_settings_page: the language would be a row of the page
alternative_to:
---
# Languages: translate the app's messages in batches, and keep them from drifting

**The owner's idea (`in_3036`).** The app has few messages and texts in all; translate them in batches once and serve the language chosen. A way is needed to update every language when one message changes, so they do not drift. The date should be the system's (`in_3034`).

**The AI's proposal, not yet approved.**
- Every shown string is a key in one table (`en` is the source). Each other language is a file of the same keys.
- Each translated entry keeps the hash of the English it was translated from. `check_words`-style tool (`tools/check_i18n.py`): a changed English string makes every other language's entry **stale** and the check fails until it is retranslated; a missing key is also a failure. So a change to one message cannot drift unseen.
- Until retranslated, the app shows the English for a stale entry, never a wrong translation.
- Machine translation in batches, reviewed by a person who reads the language, for the first pass.
- The date is the system's date, in ISO form (`2026-12-17`) in drawings and files.
- The cost is mostly the first step: moving the texts out of the code into the table. A first count of the strings would say how large that is.

## Rationale
Open until the owner approves the table, the check and which languages come first.
