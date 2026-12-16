---
id: dec_words_brief
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2880, in_2881, in_2882, in_2884, in_2885, in_2886, in_2887, in_2888, in_2889, in_2890, in_2891, in_2892, in_2893, in_2894, in_2895, in_2896, in_2897, in_2898, in_2899, in_2900, in_2901, in_2902, in_2903, in_2904, in_2905
date: 2026-12-15
depends_on:
  - dec_standard_terms: a shorter word must still be the standard CAD term where that entry has put one
alternative_to:
---
# The app's explaining text is short, or not there

**Asked for (`in_2880`):** the app has text explaining things all over (menus, tooltips, messages, the tutorial), most of it unnecessary because the context already says it, or too long. Audit all of it, cut it or make it succinct, and put rules in place, such as limits per section, so it stays so.

**Measured 2026-12-15** (a rough read of `app/src`, strings with words in them, kernel and maths left out; by reading only):

| Kind | Where | Count | Median words | 90th percentile | Over 20 words |
|---|---|---|---|---|---|
| Tutorial sentence (`say`) | `interaction/guide/lessons.ts` | 93 | 19 | 31 | 37 |
| Tooltip (`title`) | many | 122 | 5 | 23 | 17 |
| Message, note, hint, reason | many | 424 | 11 | 26 | 78 |

About 800 sentences of 50 or more characters in all. The longest are in `panels.ts` (63 words), `exportfile.ts` and `lessons.ts` (46).

**Proposed, not decided (the AI's, for the owner to change or refuse):**
1. **Rule of the cut first:** a sentence stays only if the person could not tell it from the screen: what a thing is called, what it will do that its picture does not say, or why something was refused. A sentence that repeats its own button, its own icon or the step just taken goes.
2. **Limits per kind** (words, checked as a rule, not by taste): tooltip 8; tool or menu row's line 12; status or notice 15 (a refusal may add its way through); tutorial sentence 20, one sentence; settings hint 25. A longer one needs a reason written next to it.
3. **Order of the work:** one kind at a time, the owner shown a short before and after for each (a table, not a diff), nothing rewritten unseen; the standard terms of `dec_standard_terms` kept.
4. **The rule kept by a check:** a read of the files (no run of the app), in the way of `tools/check_spec.py`, that lists strings over their kind's limit. 

**Started (`in_2881`):** the tutorial first. The mouse set's 53 steps are drafted as a before-and-after table in `docs/reviews/tutorial_text_2026-12-15.md`, waiting for the owner to read it; no code is changed until then.

**Applied (`in_2882`):** the mouse set's table is in `interaction/guide/lessons.ts` (the steps' sentences, `gameSay`, `gameAgain`, `BACKOUT`, `leaveSketch`): 1,086 words became 593. Not done: the trackpad, touch and pen sets have sentences of their own (`TRACKPAD`, `TOUCH`, `PEN`; about 2,100 words in all, 20 steps over 20 words), which still need their own table. Tests that name the old words are out of date until a testing session brings them up to date (`in_1384`).

**Hands' table drafted (`in_2884`):** `docs/reviews/tutorial_text_hands_2026-12-16.md`, the 66 sentences of the trackpad, touch and pen sets that differ from the mouse's (1,157 words, 795 proposed). **Applied (`in_2885`)** in `interaction/guide/lessons.ts` (`TRACKPAD`, `TOUCH`, `PEN`, `gameSay`): all 66 are as in the table; 23 of them follow from the mouse words by themselves (`touchWords`), the other 43 are the literals, with one new `rename` entry in `TOUCH`. The tutorial's sentences are done for all four ways of working; the titles and the bar's tips are not looked at.

**Notices and messages drafted (`in_2886`):** `docs/reviews/messages_text_2026-12-16.md`, 141 strings of more than 15 words found in `app/src` by a pattern read (9 of them code or developer notes, left alone; 2,981 words proposed as 1,943). **Applied (`in_2887`):** 131 of the 132 rewritten strings are in 35 files of `app/src` (the fixed words changed, each `${...}` expression kept as the code has it); #128 was the same as it was. Two things differ from a plain reading of the table: #44 no longer names the part the pin belongs to, and #111 no longer lists the file extensions. Tests that name the old words are out of date until a testing session. 

**The circle menu's tooltips (`in_2889`):** the ring's own item names are not changed unless they are over 2 words (103 of 107 leaf items are 2 or fewer; `LEAVES` in `interaction/control/pointer.ts`).

**Tooltips drafted (`in_2888`):** `docs/reviews/tooltips_text_2026-12-16.md`, the 35 tooltips over 8 words (672 words, 245 proposed) and the 5 ring names over 2 words. **Applied (`in_2890`):** 35 tooltips and the 5 ring names in 9 files of `app/src`. Where messages name "Show hidden bodies" (`frame.ts`, `control/bodies.ts`, `presets.ts`) they now say "Show hidden", as the ring does; the Settings key row of that command (`preferences.ts`) keeps its longer name. The tests that name the old words (`tools.test.ts`, `keywaymesh.test.ts` at least) are out of date until a testing session. Still not built: the check of the limits.

**The check built (`in_2891`):** `tools/check_words.py`, a read of `app/src` (nothing is run; it is not part of any `npm` script). Limits: tooltip (`title`) 8 words, tutorial sentence (`say`) 20, message (`message`, `text`, `why`, `note`, `reason`, and what is given to `notify`) 15, hint 25, circle menu item name 2 (`in_2889`). A string over its limit fails unless it is in `tools/words_baseline.json` (the 73 that were long when the check was made: 55 messages, 17 tooltips, 2 ring names) or has `// words:ok <reason>` on its line. `--list` shows them all, `--update` drops baseline entries that were shortened and refuses to add one. The baseline is meant to shrink, never grow. Its limits are the AI's proposals (`origin: ai-unreviewed`); where it counts a string wrongly it is the check that is changed. Limits: it finds strings by their key names (a message built from pieces in code, or under another key, is not seen), and it was tried once on a made-up long string, not as a test.

**In the working agreement (`in_2892`):** `CLAUDE.md` names `check_words.py` as a read that may be run when a string the person reads was written or changed, and puts it in the testing session's list after `check_spec.py`.

**Second pass (`in_2894`):** the owner wants steps in a few words, in the style of "Click and drag the view", "Hold Space down to enter game mode". Drafted for the mouse set in `docs/reviews/tutorial_text_pass2_2026-12-16.md` (593 words become 290); applied as written (`in_2895`). The trackpad, touch and pen sets follow once this one is agreed. The Pan step names Alt + the arrow keys (`dec_alt_arrow_pan`).

## Rationale

Words the person does not need cost reading time on every screen, and a phone has no room for them (`in_2845`). Limits are checkable where taste is not.
