---
id: dec_feature_dark_theme
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2689
date: 2026-12-13
depends_on:
  - dec_view_looks: the four body looks are fixed colours there; a dark theme needs a dark value for each
  - dec_ui_unification: the palette belongs with the shapes everything is made of, which that entry put in `ui/look.ts`
alternative_to:
---
# Dark theme

**The AI's proposal from the walkthrough of `in_2689`; not approved, nothing built.** The chrome's colours gathered into one palette in `ui/look.ts`, a second (dark) palette and a second `settings.theme` for the scene, and a Theme choice in Settings: Light, Dark, As the system.

What users of other programs expect, what `app/` has today, the pieces with their sizes, what it touches and the questions for the owner are in section 16 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`.

## Rationale

A dark-mode system gets a full white page. The scene already reads one theme; the chrome's colours are literals in about thirty files, which is the cost. Recorded as provisional because production code needs an accepted entry behind it (`CLAUDE.md` rules 3 and 9); it waits for the owner's answers to the questions of that section.
