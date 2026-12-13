---
id: dec_feature_text
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_spline_and_cams: letter outlines are curves and would be drawn as that entry's sketch splines
alternative_to:
---
# Text in a sketch

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** A text tool that puts the outlines of typed letters into the open sketch as ordinary lines and splines, from one bundled font with an open licence recorded in `docs/licenses.md` first (rule 10). Geometry only in the first version.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 11b of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

The printing hobbyist looked for it; SVG import of text converted to paths is the workaround today. It is large and no tester was stopped by lacking it. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
