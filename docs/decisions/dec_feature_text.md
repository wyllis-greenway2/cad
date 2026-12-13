---
id: dec_feature_text
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_spline_and_cams: letter outlines are curves and would be drawn as that entry's sketch splines
alternative_to:
---
# Text that cuts into a body or adds to it

**Proposed by the AI from the walkthrough of `in_2689` (section 11b of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`); approved by the owner. `in_2703`: "F14 Sure we can add text cutting into bodies or adding to bodies if you think we should." `in_2704`: "F14 okay."**

**Decided.** A text tool: typed letters become outlines in a sketch, which cut into a body (engraved) or add to it (raised) as any other sketch figure does.

**As the AI proposed it, not approved in detail:** the outlines are ordinary sketch lines and splines, from one bundled font. The font and anything used to read it are dependencies: their licences are recorded in `docs/licenses.md` first, no GPL or AGPL (`CLAUDE.md` rule 10). Geometry only in the first version: the letters are not editable as text afterwards.

**Not settled:** which font; whether the text stays editable (the words and the size changed later); text along a curve.

**Not built (2026-12-13).**

## Rationale

The printing hobbyist looked for it; SVG import of text converted to paths is the workaround today. Letters as ordinary sketch figures need no new kind of body and no new operation.
