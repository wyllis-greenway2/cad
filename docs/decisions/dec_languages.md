---
id: dec_languages
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3036, in_3038
date: 2026-12-17
depends_on:
  - dec_settings_page: the language is a row of the page, kept as it is changed
alternative_to:
---
# Languages: the English text is the key, translated in batches, and kept from drifting

**The owner (`in_3036`, `in_3038`).** The app has few texts; translate them in batches once and serve the language chosen; a way is needed to update every language when one text changes, so they do not drift. "okay lets build 9".

**Decided.**
- **`t(text)`** (`shared/i18n.ts`) gives the text in the language chosen, and the English when that language has no entry for it (never a guess). The English text is its own key; `{0}` pieces are filled from the arguments.
- **Languages:** English, Spanish, French, German (the AI's choice of the first three).
- **Tables:** `locales/en.ts` lists the texts translated; `locales/<code>.ts` has each with its translation. Machine translated: **to be read by a person who reads the language** before they are relied on.
- **No drift:** `tools/check_i18n.py` (a read of the files) fails when an English text of `en.ts` is no longer in the code as written (it was edited), when a language lacks one or has one more, when the `{n}` pieces differ, or when a short text of the Settings page is not yet in the tables. Changing a message means changing it in `en.ts` and in each language, and the check says so.
- **The first batch** is the Settings page's short texts: section titles, row names, options, buttons (79). Buttons everywhere pass through `t`, so a later batch is added to the tables and shows at once. **Not yet translated:** the explaining hints of the Settings page, the ring, the bars, messages, the guide.
- **Not part of a profile**; kept as `cad.language`; English by default.
- **The date** is the system's date in ISO form, as before; no language changes it.

## Rationale
One table per language, keyed by the English, with a check, is the least that keeps them one set when a text changes.
