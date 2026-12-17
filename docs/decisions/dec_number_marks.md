---
id: dec_number_marks
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3063, in_3066
date: 2026-12-17
depends_on:
  - dec_languages: Auto follows the language chosen
  - dec_settings_profiles: the mark is a row of a profile, taken, left out and saved like the others
  - dec_length_formats: display only; a box that is read back is read as it always was
alternative_to:
---
# The decimal mark: a point or a comma, shown as the language or the person says

**The owner (`in_3063`).** Asked whether the language should also change the number format (the point and the comma). "yes build it, list the places first".

**Decided.**
- **A row "Decimal mark"** in Settings (Numbers): *Same as the language* (the default), *Point (12.5)*, *Comma (12,5)*. Part of every saved profile; kept as `cad.decimalMark`.
- **Same as the language** writes a comma for Spanish, French, German, Portuguese, Italian, Dutch, Polish, Turkish, Indonesian, Vietnamese, Swedish, Danish, Finnish and Czech, and a point for the others (English, Chinese, Japanese, Korean, Thai, Hindi, Bengali).
- **Only what is shown changes.** Saved files, exports (STEP, STL, DXF, SVG, 3MF) and the model keep the point. Typing reads both (`typedNumber`, as before). Digits stay 0-9 in every language. No thousands grouping is shown.
- **One writer:** `toPlaces` (`shared/numbers.ts`) is where a length, an angle and an area get their mark, so every box, bubble, readout and a drawing's dimension text follow it; `withMark` does it for a text built by hand.
- **Covered by hand:** a drawing's degrees, the scale text (`2:1`), the sheet size list, the gear key message, the export messages' sizes.
- **The part builders' messages** (`in_3066`): every number a message of `operation/` builds with `toFixed` inside a `${}` is written with `fx` (places kept) or `fxn` (a trailing zero dropped; was `+x.toFixed(n)`), both in `shared/numbers.ts`; so are the file-size notes of `importfile.ts` and the pivot note of `control/motion.ts`. **Left with a point on purpose:** a number that is part of a cache key or a signature (the arc key of `regions.ts`, the outline signature of `gearscene.ts` and `wormscene.ts`, the chain key of `gearcouple.ts`): a comma there would make two keys alike. A number that is not in a `${}` of a text (a value computed with `toFixed`) is not touched.
- **Still a point:** the manufacturing and export writers (G-code, STEP, DXF, SVG, STL), by design; a few tool-field boxes in `tools.ts` and `modeltool.ts`; the drawing sheet's saved style shows the mark in use when it is drawn.
- **Not said by the owner:** which languages use a comma (the usual national practice; a person who differs sets the row), and that the default is Same as the language.

## Rationale
A person who reads `12,5` at home should not have to read `12.5` in the app, and one who works in the other mark in their field (an engineer in Spain who prefers points) needs a way to say so: hence a row of its own that follows the language until it is set.
