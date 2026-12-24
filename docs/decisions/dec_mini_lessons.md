---
id: dec_mini_lessons
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_3149
date: 2026-12-22
depends_on:
  - dec_learn_guide: the mini lessons run on the guide that entry describes and change its bar
alternative_to:
---
# Mini lessons: one per family of operations

The person asked (`in_3149`) for a lesson dropdown, a Teach me button for every operation, and a message with "Return to model" while their model is hidden, and asked for the scope to be thought through first. **The grouping below is a proposal the person has not answered in words; its building was asked for in `in_3167`.**

About 91 modeling items are on the ring, plus 8 operations on part icons. Proposed: 36 family lessons plus Beginner (the present course); a Teach me button opens its family's lesson at that operation's own chapter.

- Sketch (6): shapes; lines and curves; trim, construction, offset; project; text; offset plane.
- Constraints (4): straight and aligned; join and touch; sizes and matching; fix and collide.
- Shape (9): push pull; fillet chamfer; hollow; revolve; loft and sweep; scale; booleans; material; fastener hole and screw in.
- Gears (6): spur, ring, rack and meshing; planetary; bevel and crown; worm; clock; pulleys and sprockets.
- Models (5): drives; engine parts; bearing; wheels; keys.
- Move (4): move and rotate (bodies, faces, edges); align and mates; glue; joints.
- Repeat (2): copy, paste, mirror; line, round and path repeat.

Left out: Select, View, Delete, Undo (not modeling), Insert file (needs a file from outside), Drawings (the guide does not run there), the cam items (not reachable from the ring).

Order proposed: (1) bar buttons, the hidden-model message, and the reload fault below; (2) lesson registry, dropdown, Teach me, general operation facts, and one pilot lesson (fillet chamfer) for the person to try; (3) core lessons (about 14); (4) gears and models; (5) the lessons that need dialogs or several stages. A Teach me button shows only where its lesson exists.

Found by reading: after a reload in the middle of a lesson the page starts blank, and starting again overwrites `cad.learn.from` with the blank project, so closing does not bring the person's project back (it stays under Open). `app/src/main.ts` `practice`, `learnBack`, `offerKept`.

**Answered (`in_3154`), the rest of the proposal is not:** a finished lesson does not close by itself; it says it is complete and points at the lesson dropdown and at Close. A lesson entered by a Teach me button ends by itself after a moment and returns to the person's model (the person said "perhaps" and "maybe"). The progress slider is per lesson. None of this is built.

**Being built (`in_3167`).** A lesson is one file of `app/src/interaction/guide/mini/` (chapters, each with its practice model and steps) listed in `courses.ts`; the engine is the beginner course's. A Teach me button stands in the bottom bar on every tool or operation whose icon a chapter names. A finished lesson stays with a "Complete!" tag (`in_3154`); one opened by Teach me ends and returns. The reload fault is mended: the blank page no longer takes the place of the project kept (`learnKeepFrom`, `main.ts`), and the page was played through a reload. The mini lessons are written for a mouse; a finger gets the words with "tap". Each is played in the headless browser as it is built (`in_3168`).

**Built (2026-12-23).** 36 mini lessons in seven files of `guide/mini/`, each played to Complete with a mouse. Their words are in all 21 languages (machine translated, not read by a speaker, `q_languages`). A lesson sentence made around a menu name is one entry with `{0}`; the name put in is translated too (`named`, `shared/i18n.ts`). A finger's "tap" line has no entry of its own: in another language it shows the translation of the mouse line (`alias`). Not played: touch, pen, the Teach me button of each operation. Some chapters have more than six steps.
**How deep a lesson goes (`in_3251`, the owner's).** A lesson shows everything its operation can do, not the least: typed values, locks, switches and settings, each on a practice model set up so the feature can be seen. What is needed is picked first (a click; Shift-clicks for several), then the operation is pressed. A lesson may be long (chapters of a few steps each). This replaces the short lessons first built.

## Rationale

About a hundred separate lessons would be far more writing, translating (21 languages) and page trials than can be kept working; each lesson can get stuck in ways only a trial shows.
