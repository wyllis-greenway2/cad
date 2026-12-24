---
id: dec_standard_terms
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2698, in_2699, in_2700, in_2701
date: 2026-12-12
depends_on:
  - dec_untouched_items_2026_12_12: the words of the sketch's state line ("Free: n ways left to move", constraints-03) are that entry's and are what this one changes
alternative_to:
---
# Standard CAD terms outright for the two that were put, and three wordings mended

**Where it came from.** The walkthrough of 2026-12-12 found the app's plain words carrying no standard term even in a tooltip (`laptop-wording-for-incoming-cad-users`), and the AI proposed the standard term second, in brackets (question 30b of `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`). The owner did not see why there should be two names (`in_2691`: "there would be two tool tips?"; `in_2698`: "are you saying that my words are not trade words, and instead of replacing mine you want to put in two tool tips?"), asked whether the real terms should simply be used (`in_2699`: "maybe we should just use real terms"), stopped a read of all the app's text as too thorough (`in_2700`), and answered the AI's two points (`in_2701`): "1 yes, 2 lets just move over to standard terms".

**Decided.**
1. **The two terms that were put are replaced by the standard ones outright**: not the app's words with the term in brackets, and not only in the detailed display.
   - "Free: 2 ways left to move" (the sketch's state line, `frame.ts` `sketchStateWords`) becomes **"Under-defined"** with its degrees of freedom.
   - "The selected plane lies across Z" (the title of the X Y Z buttons, `ui/controls.ts`) becomes **"normal to Z"**.
2. **Three unclear wordings are mended:**
   - "Stop sketching (or right click)", the title on the button that puts the tool away (`ui/toolchip.ts`): mended. The input's note does not give the new words; they are to be shown to the owner.
   - "Put this away" on the tutorial card's cross (`ui/guide.ts`) becomes **"Close"**.
   - the Settings row "A scroll" (`ui/settings.ts`) becomes **"Scrolling"**.

**Not decided.** Whether other names the testers remarked on in passing (**Hollow, Round, Repeat, Push pull**) change too: it was not asked and is open. No list of all the app's words beside the standard terms exists (the read begun for `in_2699` was stopped by `in_2700` and nothing came of it). The exact words of the state line (how the degrees of freedom are written, and what "Fully defined" and "Over-constrained" beside it read) were not put.

**Not built yet (2026-12-12): all of it.**

## Rationale

A person from another program searches the screen for the word they know, and a new person will meet that word in every tutorial and forum; two names for one thing in a tooltip serve neither. The owner's own words are kept wherever they were not put to the question: only what was asked was decided.
