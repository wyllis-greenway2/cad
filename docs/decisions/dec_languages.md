---
id: dec_languages
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3036, in_3038, in_3043, in_3044, in_3046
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

**Added by `in_3043`, `in_3044`: every text shown is registered.**
- **The rule:** a text that is shown to people (a `label:`, `title:`, `hint:`, `message:`, `say:`, `why:`, `note:`, `text:` or `reason:` string, `textContent =`, `notify(`, `flash(`, `refuse(`) is in `locales/en.ts` and each language, or is `t("...")`, or says why not (`// i18n:ok <reason>`: a unit, a name, a formula). `tools/check_i18n.py` fails on one that is none of these, so new text of a new part of the app cannot be added unregistered. No audit by hand.
- **The baseline:** `tools/i18n_baseline.json` lists the texts that were not translated yet when the check was made (935 at first). It only ever shrinks (`--update`); a text is taken out of it by registering it.
- **The components translate:** the ring's bubbles and the ⋯ list pass a label through `t`, buttons already do; so a literal `label: "Rectangle"` that is in the table shows in the language chosen. A component that does not translate shows the English: to be done as each kind of text is taken in.
- **The first batch:** the ring's and the ⋯ list's item names, the Colour and Glass items, the drawing ring (186 texts, three languages, machine translated). **Next:** the messages and bars, the hints, the panels, the guide; sentences with numbers in them become `t("{0} faces", n)`.
- `CLAUDE.md` says that new text is registered and that `check_i18n.py` is one of the checks of the record.

**Second batch (`in_3046`): messages and bars.** 91 plain messages (a refusal, a "select a body first", a "nothing to undo"; the ones that are a whole sentence with no number in them) are registered in the three languages. The status bar (`ui/notices.ts`) shows the message and the words on its buttons through `t`, and draws again when the language changes; a refusal is still told by its English opening words. **Not yet:** messages with a number or a name in them (`${...}`, to become `t("{0} ...", n)`), the tooltips (`title:`), the hints, the panels, the guide; a message shown by another route than the status bar stays English.

## Rationale
One table per language, keyed by the English, with a check, is the least that keeps them one set when a text changes.
