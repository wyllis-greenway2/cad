---
id: dec_languages
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3036, in_3038, in_3043, in_3044, in_3046, in_3050
date: 2026-12-17
depends_on:
  - dec_settings_page: the language is a row of the page, kept as it is changed
alternative_to:
---
# Languages: the English text is the key, translated in batches, and kept from drifting

**The owner (`in_3036`, `in_3038`).** The app has few texts; translate them in batches once and serve the language chosen; a way is needed to update every language when one text changes, so they do not drift. "okay lets build 9".

**Decided.**
- **`t(text)`** (`shared/i18n.ts`) gives the text in the language chosen, and the English when that language has no entry for it (never a guess). The English text is its own key; `{0}` pieces are filled from the arguments.
- **Languages:** English, Spanish, French, German (the AI's choice of the first three), then Portuguese (Brasil), Italian, Simplified Chinese and Japanese (`in_3053`), then Korean, Turkish, Traditional Chinese (`zhtw`), Dutch, Polish and Hindi (`in_3054`; the owner named students and hobbyists as the audience, which is why Hindi), then Indonesian, Vietnamese, Thai, Bengali, Swedish, Danish, Finnish and Czech (`in_3056`). 21 languages in all. A language is added by a `locales/<code>.ts`, a line in `LANGUAGES` and one in `TABLES`. Not covered: right-to-left scripts, plural forms beyond two, dates and numbers per language.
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

**Everything catalogued (`in_3050`).** Every text of the code that is shown to people is now in `locales/en.ts` and the three languages: 1,332 texts, including those with numbers and names in them (a piece `${...}` is `{0}`, `{1}` in the key). The baseline is empty, so the check is strict: **a new text that is not registered fails it** (a session that adds text registers it in the same change; the tables are filled by `check_i18n.py --export` for the texts to translate and `--merge` for the translations, which refuses one with other `{n}` pieces).
- **The page is translated as it is drawn.** `ui/translate.ts` watches the page in any language but English, and looks each text node and tooltip (`title`, `aria-label`, `placeholder`) up as it stands, by the whole text or, for a text with pieces, by pattern (`translateText`). So text needs only to be in the tables to show in the language chosen, wherever it is drawn. In English nothing is watched. Going back to English puts the originals back.
- **Not translated:** text drawn on a canvas (the sheet, the 3D labels), what a person types, and a text built from parts in code that is not one string.
- **The 975 new translations were made by machine** (seven helpers, one list each) and are **to be read by a person who reads each language**, like the rest.

**Prose in object properties, and long option lists (`in_3069`).** The owner saw sentences left in English and one half translated ("草图 and body fully independent, ..."). The check had only looked at strings behind a known key (`label:`, `hint:` and the like), so sentences held in other properties (`fresh: "..."` in `linkstate.ts`, tables of facts, the part builders' help) were never registered. *Not said by the owner:* `tools/check_i18n.py` now also reads **any string literal that reads as a sentence** (three or more words of letters, not code or CSS, not on a `console.`/`throw new Error`/`assert`/`t(` line) as a shown text that must be registered, unless the line says `// i18n:ok <reason>`. 2,213 more texts were registered, 3,550 in all, in 21 languages, machine translated like the rest and **to be read by a person who reads each language**.
- **Settings rows with many or long options** (`choice` in `ui/settings.ts`) show a drop-down when there are more than four options or the translated options are over 34 characters together; a shorter row stays a button group that wraps instead of running off the right edge.
- **Known limits:** a `{n}` piece that stands for a plural ending ("s") is wrong in languages that do not form plurals so; a text built from several pieces in code can still be partly English; the canvas text (the sheet, the 3D labels), the right-to-left languages, and the fonts and widths of Thai, Bengali, Hindi and the Chinese/Japanese/Korean scripts are not checked.

**Short messages with pieces, fonts and keyboards (`in_3070`).** The owner saw "Keys now: ..." still English under a Chinese page, asked whether a language needs a keyboard question, and asked whether the tutorial's keys and the profiles change with it. *Not said by the owner:*
- `check_i18n.py` reads a text with pieces of its own (`${...}`) as a message from two words on, not three; 63 more were registered (3,617 in all). A sentence is never built from a translated part and an untranslated one: "Keys now: {0}." and its hint are two texts.
- **The language does not choose the keyboard, and does not touch the profiles.** The keycaps of a Chinese, Japanese or Korean keyboard are Latin, so the key names (Ctrl, Z) stay Latin in every language. A keyboard whose letters are not Latin (Russian, Greek, Arabic, Hebrew, Thai, Hindi, Bengali, Korean in Hangul mode) types a letter no binding names: `letterOf` (`interaction/keymap.ts`) then reads the key by its place (`KeyD`), the QWERTY letter its keycap also shows; `chordOf` stores a key set by hand the same way. A Latin keyboard of another layout (AZERTY, QWERTZ) keeps the character it types, as before; digits stay by place (`in_2705`).
- **The page's font** names Segoe UI, Roboto, Helvetica Neue, Arial, Noto Sans, PingFang SC and Microsoft YaHei after the system's, so a system whose plain sans-serif is a monospace face does not draw Latin text in it (the screenshot).

## Rationale
One table per language, keyed by the English, with a check, is the least that keeps them one set when a text changes.
