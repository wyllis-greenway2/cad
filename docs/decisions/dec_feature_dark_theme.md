---
id: dec_feature_dark_theme
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_view_looks: the four body looks are fixed colours there; they are among the colours that move to the one place
  - dec_ui_unification: the one place belongs with the shapes everything is made of, which that entry put in `ui/look.ts`
alternative_to:
---
# Colours and styling in one place the code refers to (a dark theme is not decided)

**Where it came from.** The AI proposed a dark theme from the walkthrough of `in_2689` (section 16 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`, item F12), and reported what stood in its way: the colours are typed straight into the files. The owner approved the clean-up, not the theme. `in_2703`: "F12 Maybe, is our css and styling simple enough to just swap this without it being a massive headache?" `in_2704`: "F12 okay actually it sounds like we need to build this even if we dont offer dark mode because 459 colours typed directly into 38 files sounds like bad code. We need to clean this up and have a normal unified style section that code references. Hardcoding values is always bad."

**Decided.**
- **The app's colours and styling values live in one place** (a unified style section), and the code refers to them by name.
- **No colour or styling value is typed straight into the code that uses it.** The values typed into the files today (the AI's count, as the owner quotes it: 459 colours in 38 files) are moved there.
- **The look does not change by this.** It is a clean-up: each value keeps what it is, under a name.

**Not decided: a dark theme.** The owner's words are "even if we dont offer dark mode". No second palette and no Theme choice in Settings are built by this entry; once the colours are in one place, a dark theme is a second set of values, and it is the owner's to ask for.

**Not settled:** where the one place is (`ui/look.ts`, with the scene's `settings.theme`, or one file for both) and how the values are named; whether sizes, radii, line widths and fonts move in the same pass as the colours (the owner says "style" and "Hardcoding values is always bad", which reads as all of them; the colours are first).

**Not built (2026-12-13).** It touches nearly every file that draws. Nothing is meant to look different afterwards, which only a look in a page can show: a testing session or page checks are to be asked for.

## Rationale

A value typed in many places cannot be changed in one, and the places drift apart. The owner's rule is that hard-coded values are bad; that holds whether or not a dark theme follows.
