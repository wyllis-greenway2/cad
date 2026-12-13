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

**Not settled:** the choices offered and the default; whether angles follow the same setting; whether a typed number is still kept as typed (it is today, and this entry does not change what is stored, only what is shown).

The same message moved the shortcuts under Settings ("Also lets move shortcuts under settings."): recorded in `dec_settings_page`.

**Not built (2026-12-13).**

## Rationale

How many decimals to show is a preference of the person and of the work, so it is a setting and not a fixed value in the code. Tolerances have nowhere to be read yet.
