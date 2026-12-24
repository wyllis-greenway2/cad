---
id: dec_boolean_cut
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3352, in_3348, in_3343, in_3330, in_294, in_2703, in_2704, in_2705, in_3353, in_3368
date: 2026-11-14
depends_on:
  - dec_independent_bodies: the bodies that are combined are the independent bodies, named by the steps that made them
alternative_to:
---
# Boolean operations: one Combine, each part kept or tossed

The human approved (`in_294`, after `in_293`) replacing Add / Subtract / Intersect / "keep the tools" with this one action:

- **Combine bodies…** (one item; `in_298` merged Add into it, the human: "lets merge the menu on boolean subtract or add so it is just the one method"): the selected bodies are shown as the **parts they make together** (only the first, only the second, where they overlap, and so on for three or more: each part is named by the bodies it is in, `A`, `B`, `A∩B`). Each part has a control: **plus** (kept) or **minus** (tossed); a click changes it. It starts as an add (every part kept). A **button** above says whether **the kept parts are joined** into one body where they touch, or **stay separate** (also "subtract, keep the tool", and "split every body on its intersections and keep all of it": every part plus, separate; `in_298`). Enter, the tick, or a right click (a tap in free space on a phone) makes it, Esc gives it up, choosing something else gives it up. The result is shown as it would be while it is set up.

Choosing the parts covers every combination: all kept and joined is add; only the first = A minus B; only the overlap = intersect; only the two outer parts = what does not overlap (new); kept apart = the tools kept. It is **one `combine` step** (`mode: regions`, `regions`: the numbers of the kept parts, `join`) and one undo; the older steps (subtract, intersect, keep) still open in saved files, the menu no longer offers them.

Parts are offered where the bodies' boxes meet; if a part is really empty (the boxes meet, the bodies do not) choosing it changes nothing.

## Rationale

The human's idea is simpler than four menu items and says more. The case that needs an extra control, touching kept parts that must stay separate bodies, is the join toggle (`q_boolean_regions` before it was built).

## Built: regions that touch are one figure when extruded together (`in_1306`)
Selected together, regions that share a side (the two halves a line across a ring makes of it) are one figure for an extrude, a push or a cut: their shared sides are taken away and the outline that is left is followed round (the biggest loop is the outside, the others are holes) in `mergedFigures` (`interaction/operations.ts`). Before, each region was a step of its own, and the second had to meet the faces the first one left, which the kernel refused ("kernel returned an invalid solid"): only one half was cut. A group whose outline cannot be followed (a corner where more than two sides meet) is left as separate figures. Test `ringhalves.test.ts`, with the user's model as `fixtures/ring-through.cad.json`.

## Built: Boolean, a group of Add, Subtract, Intersect and Parts (`in_1320`, for review)
The human: "can we just seperate out into three types, boolean, add, subtract, and intersect?". Under Shape the Combine item is now a **Boolean** group: **Add**, **Subtract** and **Intersect** each make one plain combine step on the selected bodies (the first body chosen is the one that stays; the others are used up, `keep` off), and **Parts** is the parts picker above, kept for the cases the three cannot say (the two outer parts, parts kept apart). This reverses `in_298`'s merge of the menu into one item for the plain cases: the human asked for it. The names of the three and the group, the icons, and keeping Parts are my choices, for review.

A part a parts combine made (`x_s_198.1`) has no step of its own, so Delete did nothing: the step now records the numbers of the parts deleted (`skip`) and the kernel leaves them out of the result.

## The Boolean tools ask what to keep, by plus and minus bubbles on the bodies (`in_2703`, `in_2704`, `in_2705`; built, see the section after this one)
The walkthrough of `in_2689` found that Subtract uses up its cutter with no way on Subtract to keep it, and the AI proposed a "Keep the cutting bodies" switch, and separately a notice when bodies overlap (items F6, sections 14 and 15 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner answered with the plus and minus that Parts already has. `in_2703`: "Dont we already have subtract that keeps its cutter? the intersect options just let the user click plus or minus bubbles to say what they want to keep. I think a notice on overlap would be annoying, how would you make it not annoying?" `in_2704`: "F6, when boolean operations happen we can just ask the user what they want to keep with plus or minus symbols in the bodies. That basically solves everything right?"

**Approved in principle (`in_2704`):** when a Boolean operation is made, the user is asked what to keep by plus and minus symbols on the bodies, and no separate "keep the cutter" switch is added.

**Decided (`in_2705`).** That left open which of the tools ask, what each symbol starts as, and whether the symbols stand on whole bodies. The AI put its answer back as point 3 of ten, and the owner approved it: "3 yes, I believe parts tool already has bubbles we could look at how that works maybe, anyway yes".
- **Subtract** shows a plus or minus bubble on the cutter (each body that is taken away).
- **Intersect** shows a plus or minus bubble on both bodies.
- **Each bubble starts at minus**, which is what the tool does today (the body is used up), so the plain case is still one confirm. A click turns it to plus: that body is kept.
- **The bubbles are modelled on those of Parts** (the picker at the top of this entry: a plus or minus on each part, a click changes it). The owner's word is to look at how Parts does it; the look and the click are to be the same, not a second kind of control.
- **Add** was not among them and asks nothing.

This changes "the first body chosen is the one that stays; the others are used up" above for Subtract and Intersect: used up is where the bubble starts, no longer the only outcome. What tells the three tools from Parts stays what it was: their bubbles stand on whole bodies, Parts' on the parts the bodies make together.

**Not said, left to the build:** how a kept body is written in the step, and what Intersect keeps of a body whose bubble is plus. Both are answered in the next section and marked there as the AI's.

**The overlap notice is dismissed:** the owner found it annoying, and its entry (`dec_feature_overlap_notice`, a provisional proposal of the AI) is deleted. No check or notice of overlapping bodies is built.

## Built: plus and minus bubbles on Subtract and Intersect (`in_2705`; checked by reading and `npm run typecheck` only, nothing run or seen in a page)
**What is built (`app/`):**
- **Intersect** no longer makes its step at once. It shows a bubble on every body it works on (the bodies selected, or every body of the model when fewer than two are selected, as before), each a minus. Enter, the check, a right click or a tap in free space makes it; Esc, or choosing something else, gives it up. With every bubble left at minus the step and the result are what they always were. The result is shown while the bubbles are set, as for Parts.
- **Subtract** keeps its two prompts and its two Enters. While the cutters are clicked (the second prompt) each cutter clicked has a bubble, a minus; the bodies to cut have none. Enter makes it. There is no third stage.
- **A click on a bubble** turns it to plus: that body stays as a body of its own beside the result, whole, under its own name. A second click turns it back.
- **Add** asks nothing and is made at once.
- **The step** records the choice (`kept`: the names of the bodies kept). The pencil of a Subtract or an Intersect step in History opens the bubbles again as they were left, standing where the bodies stood before the step; Enter changes the step in place (one undo), and with nothing changed nothing is recorded. Undo of a new step takes it away in one.
- **Old files read as before:** a step with no word of it keeps nothing; a step that says `keep: 1` (the engine's older setting, every cutter kept) is made as it was, and opens with a plus on each cutter.
- **Deleting a kept body** leaves what the step made (the step notes the body as gone, as it did for a kept cutter, `in_436`); this now also holds for the first body of an Intersect when it was kept.
- **One code path with Parts, not a copy:** the same state (`CutState` in `interaction/cut.ts`, with `whole` for the two tools), the same function for where a bubble stands (`cutParts`, the place of "only this body"), the same function that writes the step (`cutStep`), the same input (`cut`, `toggle`), the same drawing code (`ui/cutparts.ts`) and so the same colours and sizes from `shared/style.ts`. Tests: `app/test/booleankeep.test.ts` (written to be run later).

**The AI's own choices, for the owner to confirm or change:**
1. *A kept body is written by name, in a new `kept` list, not by the older `keep: 1`.* `keep: 1` can only say "every cutter" and cannot say the first body of an Intersect; a bubble per body needs a name per body. `keep: 1` is still read.
2. *Intersect, a body at plus: the whole body stays beside the overlap.* (The plain reading named above.) The overlap takes the name of the first body that is used up; when every body is kept, the overlap is a new body named by the step.
3. *Subtract shows its bubbles during the second prompt, not as a third stage,* so the plain case is the same number of confirms as before. Intersect gained one confirm (it had none): that is what "asks" needs.
4. *A bubble on a whole body shows the sign alone, with no letter* (Parts shows A, B, A∩B): it stands on the body it is about. Its tooltip says "Removed by Subtract (click to keep it as a body of its own)" or "Kept as a body of its own after Subtract (click to have it removed)"; the words are "kept" and "removed" (`dec_standard_terms`), where Parts says "kept" and "tossed". Parts' words were left as they are.
5. *While Intersect's bubbles are up the bar has a switch for each (by the body's name, "Body 2 kept" / "Body 2 removed"),* as Parts has, so the keyboard reaches them; Subtract's second prompt has the bubbles only. No Joined / Separate for the two tools: a kept body is always a body of its own.
6. *Intersect with more than two bodies has a bubble on each of them* (the owner's word was "both bodies").

**Not built:** no key binding (the bubbles are on the screen, for a finger as for a mouse); no words for it in the tutorial; the History row of the step does not say which bodies were kept; in a step opened again, a bubble cannot be given to a body the step did not have (the bodies of a step are not changed there). Subtract's result is not shown before Enter (it was not before either).

**After review (`in_2705`; five defects a reviewer named in the build above, each real and each fixed; checked by reading and `npm run typecheck` only):**
- *Deleting what an Intersect made when its first body was kept* left the step naming a body that was gone, so it failed. The delete took the first body of a step for the one its result is named after; for an Intersect with bodies kept by name that is the first body not kept. It now asks one function for that name (`resultBody` in `interaction/cut.ts`, which follows the engine's rule), and the step goes with the body it made. A step whose kept bodies were all deleted earlier is looked at the same way.
- *Undo while the bubbles are up* undid the step before and left the bubbles standing. Now the first undo puts the bubbles away and undoes nothing, as it does Subtract's prompt; on a step opened again by its pencil it is Esc, and the model goes back to the end of History.
- *An Intersect begun with nothing selected (so on every body) survived a jump to an earlier step in History,* and Enter added it there. The bubbles (the Parts tool's too) are now given up whenever the place in History moves under them.
- *The check and cross chip showed the Subtract icon and the name "Cut" for Intersect.* It now shows the tool's own icon and name, Subtract or Intersect, for a new step and for one opened again. The Parts tool's chip is as it was.
- *Four expected volumes in `app/test/booleankeep.test.ts` were wrong* (3700 for 3400: the bar takes 600 out of each 4000 block). Corrected, and tests added for each fix above.

The AI's own choices in these fixes, for the owner:
7. *Redo, while a Subtract or Intersect step opened again has its bubbles up, is refused with a line* ("Subtract: apply it (Enter) or leave it (Esc) before Redo"), as it is for an open repeat. Giving the bubbles up silently would leave the model part way through History.
8. *Any move in History gives the bubbles up without a message,* as choosing something else already did.

Seen while fixing and not changed (not of this task): a Subtract that cuts several bodies cannot lose one of them by Delete (the step still names it and fails); Subtract's own prompt, once its bodies to cut are taken, is not given up by a jump in History; Ctrl+Z on an operation opened by a step's pencil (`in_2670`) appears to close the operation without taking the model back to the end of History.

**Touches what everything shares:** the engine's `combine` and `trackBodies` (`compiler/kernel/occt/interpreter.mjs`, `bodies.mjs`: a kept body is told to the naming of bodies outright, since it often shares its middle with the result; only steps that name kept bodies take that path), the delete of a body (`interaction/actions.ts`), and `controller.ts` (the rule that a change of selection gives up Parts now spares the input that opened it; the rule that goes back to the end of History waits while a step's bubbles are open; after review, the rule that a move in History gives the bubbles up, and `doUndo` / `doRedo` in `control/modal.ts`). These most need a real page and a testing session.

## Subtract works as Parts does, with a swap (`in_3330`; replaces Subtract's two prompts above)
- Subtract opens with the bodies see-through and nothing chosen for the person (bodies selected already are taken). A click on a body takes it in or out: the first is the one cut, the rest cut it; each cutter has a plus or minus. **Nothing is shown cut until Enter** (a step opened again does show its result). The move orb and arrows are hidden while any boolean's controls are up (`in_3343`).
- **Swap** (a ⇄ control on each body that is cut, and a button in the bar) exchanges the two sides: what was cut now cuts. Any plus stays with being a cutter.
- A step opened again by its pencil can be swapped too: `setStepParams` then takes the new `parts`. The result is then named after the other body, so later steps that used the old one may fail and say so.

## Built: ONE boolean tool; Add, Subtract, Intersect and Parts are its starting states (`in_3348`, `in_3352`; replaces every section above about bubbles, kept bodies, Swap and the Parts picker)
Every body taken into the tool is marked **+** (adds) or **−** (cuts), and three switches say what is done: **Fuse positive**, **Delete negative**, **Cut at intersections**. A click on a body takes it in or out, a click on its mark turns it over, the result is previewed, Enter or a right click makes it. Where every body is −, what all of them share counts as solid.

| Menu item | Marks | Fuse positive | Delete negative | Cut at intersections |
|---|---|---|---|---|
| Add | all + | on | – | off |
| Subtract | first picked +, rest − | off | on | off |
| Intersect | all − | off | on | off |
| Parts | all − | off | off | on |

The usual settings are saved as the plain `combine` steps (`add`, `subtract`, `intersect`); the rest as `mode: marks`. Older files, `regions` steps included, build as before. A step opened by its pencil shows its marks and switches (an old Subtract with only some cutters kept shows Delete negative off, and a change then keeps all of them). An Add step opens too, every body at + with Fuse positive on (added with the fault fixes of `in_3368`).

The AI's own choices, for the owner to confirm or change: in a mixed operation without Cut at intersections a kept − body stays whole; with it, on and Delete negative off, every piece stays; Cut at intersections takes eight bodies at most;

### Changed after the owner tried it (`in_3353`)
- **Add asks too.** It opens the same screen (all +, Fuse positive on) with what is selected, and nothing is made until it is confirmed; it no longer takes every body by itself.
- **A body taken away** (marked −, Delete negative on) is not drawn, and shows as a very faint outline while the pointer is on it.
- **Marks are turned in the view only** (the + / − on each body); the bottom row has the three switches and no per-body buttons.
