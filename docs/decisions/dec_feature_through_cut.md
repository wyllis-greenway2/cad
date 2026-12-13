---
id: dec_feature_through_cut
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_cut_tools: the cut that stays through is that entry's sketch-driven cut with its depth, its both-ways toggle and its ghost tool; a change to how a cut's tool is made or shown changes this
alternative_to:
---
# A cut that breaks through stays through

**Where it came from.** The walkthrough of `in_2689` found through holes turned into blind pockets when the body was made thicker, with nothing said. The AI proposed a "Through" end as an option on the cut (section 1 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner changed it to a rule and approved it.

**The owner's words.** `in_2703`: "I would expect that once a breakthrough happens then that cut through geometry would be considered infinite at that point, basically as if that negative geometry is snapped to the surface of the part at that spot or goes on forever so long as it doesn't interact with another portion of the body it didn't cut in that forever direction. I would expect this to just always be the default behavior and not be an option." `in_2704`: "F1 Yes I was thinking mainly that a cut through stays persistent, if you want a literal cut through everything in the path then you could always just use another negative extrusion for that and its cut break throughs would also be persistent if we had the cut through persistence already figured out." and "F1 okay we can do cut through."

**Decided.**
- **A cut that breaks through the body stays through.** Once a cut comes out of the far side of the portion of the body it is cutting, it keeps coming out there when the body is later made thicker or otherwise changed. It is as if the cut ended on the surface it broke through.
- **It is always so.** It is not an option, and there is no "Through" button or switch.
- **It does not go on into another portion of the body further along.** A cut that broke through one wall does not, by staying through, start cutting a second wall beyond it that it did not cut before.
- **Cutting everything in the way is a second cut.** The user makes another cut for that, and that cut's break-throughs stay through by the same rule.

**Built (2026-12-13, third pass, `in_2704`; checked by reading and `npm run typecheck` only, nothing run or seen in a page).**

- **The mark.** A step that cuts carries a number `through` beside its depth (`app/src/operation/throughcut.ts`): bit 1, it is kept through the way its depth points; bit 2, the other way of a cut that goes both ways; bits 4 and 8, that way is still to be judged. A step with no `through` is an ordinary cut. **The file's version number does not change** (it stays 1): the mark is one more number of a step. A file from before has no mark, is asked nothing when it is opened, and replays to the body it always gave. A file saved now opens in an older copy of the app as ordinary cuts.
- **When it is judged.** When a cut is made by hand, and when its depth is changed by hand, the step asks (`askThrough`, in `session.run`). The kernel judges it the next time it makes the step: the cut is through, one way, when making it longer would take nothing more from the portions of the body it reaches (`throughWay` in `kernel/occt/interpreter.mjs`). The answer is written into the very command that asked (`throughAnswered` in `session.ts`, `amend` in `history.ts`): it is not a step of its own, Ctrl+Z does not see it, and the saved file holds it.
- **On every recompute.** A way that is kept through is made long enough to pass the whole body as it is now. Of what that longer tool would take, only the portions the cut reaches at its own depth are taken. With a portion further along (the far wall of a tube or a channel) the tool stops in the gap before it; where there is no clean gap along the cut, the long tool has those portions taken out of it (`throughTool`, `throughCut`). The result is checked (a valid solid, and the volume taken is the volume of the portions reached); if the longer cut cannot be made, the cut is made at its own depth and the step says so in a message.
- **After review (2026-12-13, by reading; nothing run).** Two faults a reviewer found in the first build were mended. (a) A cut drawn on a face of the body has its cutting tool begin a thousandth of a mm behind that face (`in_426`); the judging used those tools, so a way that points out of the body (the other way of a both-ways cut on a face, or a one-way cut that points into the air) was judged through on that hair of material. The judging now uses tools that begin exactly on the plane; only the tool that cuts begins behind it. (b) A kept-through cut whose depth pokes into a wall further along drilled that wall right through. It no longer does: see choice 10 below.
- **Which steps.** An extrusion that cuts (`mode` "cut"), straight, of one or several figures; and a flat face of the body pushed in (`faceExtrude`: the push that already went through when it reached the far side, `in_2071`, now stays through).
- **Both ways.** Each way is judged and kept on its own (`graph.ts` marks the figures of the other way). Turning "both ways" on asks about the new way only; turning it off forgets the other way's mark.
- **Editing the depth.** A changed depth is judged afresh, dragged or typed alike: shorter than the body it is an ordinary cut of that depth again (the mark is cleared), still coming out of the far side it stays through. The same depth given again (the step opened and closed) asks nothing and keeps the mark. While a depth is being dragged, the picture is judged at the depth in hand, so it shows what letting go will give.
- **What is shown.** No button and no option. In the detailed display the History row reads "Cut through" (and "Cut through both ways", or "Cut 10 mm, through one way"). The step's number in the History list is labelled "Depth (mm), kept through the body". The cut's ghost (View, Show cuts, or a selected cut) is drawn as far as the kernel made the cut, a little past the far side. The "both ways" button of a selected cut says in its words that the cut stays through and what a shorter depth does.
- **Tests (written to be run later, not run):** `app/test/throughcut.test.ts` (the mark, the asking, the answer, the words; no kernel) and `app/test/throughkernel.test.ts` (a plate made thicker, a blind pocket, depth edits, undo and the saved file, a file from before, a channel's far wall, both ways, a face pushed through; after review: a cut that points into the air, and a depth that pokes into the wall beyond).

**The AI's own choices, for the owner to confirm or change (none was asked):**

1. **Cuts made before this are not marked.** Only a cut made or edited by hand from now on is judged. A through hole in an older file becomes a kept-through hole the first time its depth is changed by hand. (The other reading: judge every cut of a file when it is opened.) One exception: a file so old that its extrusions do not say whether they cut or add (from before `in_436`) is given that when it is opened, as it always was, and a step found to be a cut is judged then; the body it gives is the same.
2. **A kept cut that no longer reaches the body at all cuts nothing, and keeps its mark**, so it cuts through again when the body comes back under it.
3. **"Through" means the cut came out of the far side of every portion it reaches.** A cut that goes through one wall and ends inside a second wall is an ordinary cut.
4. **A step of several figures cut together is judged as one**: it is kept through only when all of them come out.
5. **In the plain display the History row is unchanged** ("Extrude 10 mm"); the row says "Cut through" only in the detailed display, where a cut is named a cut.
6. **A depth tied to a named parameter is not judged again when the parameter changes**; the mark it has stays.
7. **A copied or pasted cut is judged where it lands**; it does not take the mark of the cut it was copied from.
8. **Moving a kept-through cut's sketch keeps the mark**: it cuts through wherever it now stands.
9. **The ghost is drawn 1 mm past the far side** (`THROUGH_PAST` in `interaction/cutghost.ts`).
10. **Which portions a kept-through cut takes right through (added after review).** The kernel does not store which walls a cut came out of, only that it is through, so on every recompute it works that out again from the cut's depth: a portion the depth passes wholly is cut through; a portion the depth ends inside is cut through only when no wholly passed portion lies before it along the cut (it is the wall the cut was made through, thicker now); a portion the depth ends inside that lies after a wholly passed one is a wall further along, and is cut to the cut's depth and no further, as an ordinary cut would. The step then says so in a message. **The cost of this reading:** a hole made through both walls of a tube stays through both only while its depth still passes the near wall and reaches the far one wholly; if the tube grows so that the depth ends inside the far wall, the far wall gets a blind hole (with the message) and the user makes the cut deeper. The other way to do it is to store, in the step, how many walls the cut came out of; that was not done, as it is one more number in the file and the owner was not asked.

**Not built.**

- Revolve, sweep and loft cuts, slanted extrusions, a gear's own cuts, a face moved with its neighbours carried on, and a round face pushed: they are made as before.
- A cut by a formula or parameter (choice 6 above).
- The number box of the cut opened again as an operation (the pencil of its History row) shows the stored depth with no word that the cut is kept through; the words are on the History row, on the number in the list and on the button of the selected cut.
- *To next* and *To a chosen face* of the AI's first proposal were not asked for and are not part of this.

**To be tried in a real page (nothing here was run):** listed in the commit of this build and in the handoff; in short, the plate made thicker, the tube wall, both ways, the depth edited shorter and longer, undo and redo across the answer, save and open, and the speed of making a cut (a cut made by hand is now worked out one more time for the answer).

## Rationale

A person who cuts a hole through a plate means a through hole; a stored depth that silently leaves a blind pocket after an ordinary edit goes against what was meant. Making it the rule and not a choice keeps the cut's controls as they are (the owner: no clutter, and the user who wants more makes another cut). Stopping at the wall that was broken keeps the cut from damaging parts of the body the user never aimed at.
