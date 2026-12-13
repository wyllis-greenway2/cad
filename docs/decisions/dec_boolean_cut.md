---
id: dec_boolean_cut
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_294, in_2703, in_2704, in_2705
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

## The Boolean tools ask what to keep, by plus and minus bubbles on the bodies (`in_2703`, `in_2704`, `in_2705`; approved, not built when this was recorded)
The walkthrough of `in_2689` found that Subtract uses up its cutter with no way on Subtract to keep it, and the AI proposed a "Keep the cutting bodies" switch, and separately a notice when bodies overlap (items F6, sections 14 and 15 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`). The owner answered with the plus and minus that Parts already has. `in_2703`: "Dont we already have subtract that keeps its cutter? the intersect options just let the user click plus or minus bubbles to say what they want to keep. I think a notice on overlap would be annoying, how would you make it not annoying?" `in_2704`: "F6, when boolean operations happen we can just ask the user what they want to keep with plus or minus symbols in the bodies. That basically solves everything right?"

**Approved in principle (`in_2704`):** when a Boolean operation is made, the user is asked what to keep by plus and minus symbols on the bodies, and no separate "keep the cutter" switch is added.

**Decided (`in_2705`).** That left open which of the tools ask, what each symbol starts as, and whether the symbols stand on whole bodies. The AI put its answer back as point 3 of ten, and the owner approved it: "3 yes, I believe parts tool already has bubbles we could look at how that works maybe, anyway yes".
- **Subtract** shows a plus or minus bubble on the cutter (each body that is taken away).
- **Intersect** shows a plus or minus bubble on both bodies.
- **Each bubble starts at minus**, which is what the tool does today (the body is used up), so the plain case is still one confirm. A click turns it to plus: that body is kept.
- **The bubbles are modelled on those of Parts** (the picker at the top of this entry: a plus or minus on each part, a click changes it). The owner's word is to look at how Parts does it; the look and the click are to be the same, not a second kind of control.
- **Add** was not among them and asks nothing.

This changes "the first body chosen is the one that stays; the others are used up" above for Subtract and Intersect: used up is where the bubble starts, no longer the only outcome. What tells the three tools from Parts stays what it was: their bubbles stand on whole bodies, Parts' on the parts the bodies make together.

**Not said, left to the build and to be marked there as the AI's:** how a kept body is written in the step (the plain combine step has `keep` already); what Intersect keeps of a body whose bubble is plus (the whole body beside the overlap is the plain reading).

**The overlap notice is dismissed:** the owner found it annoying, and its entry (`dec_feature_overlap_notice`, a provisional proposal of the AI) is deleted. No check or notice of overlapping bodies is built.
