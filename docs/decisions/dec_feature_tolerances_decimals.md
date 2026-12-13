---
id: dec_feature_tolerances_decimals
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_settings_page: the decimals choice is a row of that page, stored with its preferences
alternative_to:
---
# A decimals setting in Settings (tolerances are not decided)

**Where it came from.** Proposed by the AI from the walkthrough of `in_2689` (section 10 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`, item F13). `in_2703`: "F13 yes we should probably show decimals. I am not sure about tolerances, would that be something that cad users need and expect? it sounds like it could get tricky." `in_2704`: "F13 do we need tolerances in the 3d model itself or specifically as a drawing tool? because we haven't built the drawing tool yet." and "F13 okay we can make a setting under settings."

**Decided.** A **Decimals** choice in Settings: how many decimals a length is shown with, read wherever the app writes a length.

**Not decided: tolerances on dimensions.** The owner asked whether they belong in the 3D model itself or to drawings, and the drawing tool is not built. Nothing about tolerances is accepted or built; the AI owes the owner an answer to that question.

**Not settled by the owner (the AI chose, see below):** the choices offered and the default; whether angles follow the same setting; whether a typed number is still kept as typed (it is today, and this entry does not change what is stored, only what is shown).

The same message moved the shortcuts under Settings ("Also lets move shortcuts under settings."): recorded in `dec_settings_page`.

**Built (2026-12-13, third pass after `in_2704`; compiled, not run and not seen in a page).** Settings, Numbers, **Decimals**: Standard, 0, 1, 2, 3, 4; kept with the browser (`cad.decimals`) like the number system. The one place is `app/src/shared/numbers.ts` (`decimals`, `placesText`, `boxText`, `angleText`) and `shared/units.ts` (`lengthText`, `lengthBoxText`, `lengthWithUnit`, `roughLength`, `areaText`). Tests in `app/test/decimals.test.ts` (written, never run).

Brought onto those functions: the dimension and measure bubbles and the tape (lengths, areas, angles); the number bubbles of tools and operations (`entry.ts`); the Measure report (`measure.ts`); the History's step names and the Constraints list (`panels.ts`); the Fastener panel's hints, its count line and the two boxes of a moved hole (`ui/holepanel.ts`, `main.ts`, `holerows.ts`, `addpart.ts`); the path repeat's line; the motion finder's words (`fixmotion.ts`); the Clearance message. Two things came right on the way: a live length in inches was rounded to a hundredth of a millimetre first and to the inch after (now once), and a locked number's bubble stood in millimetres under the name of the inch.

**The AI's own choices, for the owner to confirm or change:**
1. **Standard is the default** and is exactly what was shown before: up to 2 places in millimetres, 4 in inches, 2 for an angle. A number chosen (0 to 4) is used as it is in whichever number system is on. Four is the most, because measurements are cleaned of arithmetic noise at 4 places before they are shown.
2. **Angles and areas follow the same choice** as lengths. Numbers that are neither (a scale, a ratio, a count, a weight, a share in %) keep two places.
3. **Zeros at the end are never written** (12.5, not 12.50), at every choice.
4. **A box that is read back is never coarser than Standard.** With 0 chosen a dimension shows 13 for 12.5, but its box opens at 12.5: a box that opened at 13 would make the size 13 by an Enter alone. So fewer places are for showing only; more places show in the box too.
5. **A length said roughly in a note** ("about 12.3 mm apart", the Fastener hints) keeps one place fewer than Standard, as before, and takes a chosen number as it is.
6. The History's step names showed up to 3 places in millimetres; they now show 2 at Standard like every other length (pick 3 to have them back).

**Left on their own rounding, each with its reason (said in the code where it is):** the gear, cam and model boxes (their numbers follow standards and are read back, `q_gear_units`); the boxes of a repeat that a drag fills (`pattern.ts`) and of the path repeat's dialog (they are the numbers the repeat is made with); the Parameters list (a parameter is a bare number, said in full so a formula can be checked); the export and import dialogs (they have their own units choice for the file); the motion bar's number (one fixed place so the bar does not jump); the laser's settings; messages of the gear generators; everything rounded for the model, a file or a key and not for reading.

**After review (2026-12-13; compiled, not run).** The first build put values the app sets and limits it states through the Decimals choice as if they were measurements: with Decimals 0 the Clearance steps 0.1, 0.2 and 0.3 mm all read "0 mm", and "under 0.05 mm" read "under 0 mm". These now use `lengthSetText` / `lengthSetWithUnit` (`shared/units.ts`), which are never coarser than Standard and show more places when more are chosen: the Clearance message and the Fabricate row "Clearance ...", the least size of a drawn figure and of a fillet, chamfer or wall, and the "Limit of ... before invalid geometry" messages of a fillet and of the Fastener rows (with the size asked for beside them). Test added in `app/test/decimals.test.ts` (written, not run). **The AI's own choice:** the limit messages were not in the review; they are included because a limit of 2.6 against 3 asked for would read "Limit of 3 mm ... asked for (3 mm)".

**Not built:** tolerances. A setting for trailing zeros or for angles apart from lengths. The Fastener panel still names its boxes "mm" while it reads them in the number system in use (found while reading, older than this; it belongs to the Fastener work of `dec_feature_fastener_tool`).

## Rationale

How many decimals to show is a preference of the person and of the work, so it is a setting and not a fixed value in the code. Tolerances have nowhere to be read yet.
