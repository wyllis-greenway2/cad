---
id: dec_one_pull_push
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2311, in_2314, in_2351, in_2354, in_2358, in_2359, in_2360, in_2361
date: 2026-12-09
depends_on:
  - dec_rounds_belong_to_edges: the pull is made early, in front of the rounds and chamfers after it, which follow their edges; this entry extends that order to the one pull
  - dec_face_edit_by_step: the first case below is its rule (change the step that made the face while that comes to the same thing); this entry replaces its prism fallback
  - dec_extrude_cut_or_add_rule: pull adds, push removes only its own body; the mode is read from the volume; unchanged
alternative_to:
---
# One push/pull of a face: reposition its surface, rounds follow their edges; no face-extrude kind

**The AI's reading of what the human asked for (`in_2311`, `in_2351`, `in_2354`, `in_2359`), approved to be built (`in_2361`, "yes go ahead and update the old entries and build it"). Built in `app/`, not tested, not seen in the page** (Handoff below the date of this entry in `docs/handoff.md`): the chip, `faceKind` and the prism fallback are gone (`options.ts`, `controller.ts`, `operations.ts` `opCommand`, `runop.ts`, `facecaps.ts`, `frame.ts`); every new pull step is `extend: 1`, and `early: 1` when rounds trail it and the face has a lasting name; the kernel's refusal for a cone, sphere, torus or free-form neighbour now says so (`interpreter.mjs`). `test/facekinds.test.ts` and `test/options.test.ts` were brought up to date and not run.

**What the human asked for.** A single push/pull method that works consistently as they would expect; faces repositioned as surfaces, the new intersections being the body's edges; fillets and chamfers belong to edges and follow them; the order of the current method kept (additive, or editing earlier history, as now); no separate extrude tool for a face (a person can sketch the face and extrude it) (`in_2359`).

**The method.**
1. If the face has a step that made it and changing that step comes to the same thing as doing the pull now, change that step (its depth, radius or size). Unchanged from `dec_face_edit_by_step` and its order rule (`in_2032`).
2. Otherwise the face's surface is repositioned along its normal: the faces beside it are carried on until they meet it (the kernel's `faceExtend` region). Pull adds, push removes only its own body's material (`dec_extrude_cut_or_add_rule`). The numbers saturate: past the point where the neighbours meet it adds or takes nothing more (`dec_edits_saturate`), it does not refuse. It is made **early**, in front of the rounds and chamfers made after the step that made the face, which are made again on it (`dec_rounds_belong_to_edges`, stage 1 extended to this pull).
3. A round or chamfer whose edge is lost or whose size no longer fits stays in the History, not applied, marked with why, and is tried again when the model changes (already so in `dec_rounds_belong_to_edges`, `in_2050`). A step that needs a round's shape (a sketch on its face, a cut from it) depends on the round and is made after it; decoration faces can be sketched on and cut from (`in_2359`).
4. No Extrude kind and no kind chip: the three kinds Move, Extend and Extrude (`facekindchip`) go; so does the prism fallback of `dec_face_edit_by_step`. Several selected faces are each repositioned along their own normal by the same amount.
5. No compatibility with files made before is kept for this (`in_2359`).

**A flat side tangent to round walls (`in_2363`, the human chose "move the arcs with the side"; built, not run).** Carried on as cylinders, round walls tangent to the face never meet the moved plane, so a pull outward would add nothing (found by the testing session: `hollow.test.ts` 25, 32, 35). When every round wall beside the face (outline only) is tangent to it on the body's side, the body is stretched along the normal at the level of the walls' axes (`faceExtend`, `tangentWalls`): the part beyond that level moves whole, the gap is filled by the body's section there drawn out along the normal, so the walls keep their size and what they sweep is straight and tangent to them (a stadium widens: arc, straight, arc). A push is the same stretch the other way and stops with a sliver left. Walls whose axes are not level with each other cannot move together: the step says so. Not handled: tangent walls on the far side (a slot's end), on a hole in the face. The volume added is the section at the walls' level times the distance, not the side's area times it, so the three old tests' expected volumes are stale.

**Lines of accepted entries this replaced (edited in place, `in_2361`).** `dec_edits_saturate`, A (1): the three kinds on a chip. `dec_face_edit_by_step`: "a prism is added as before" where the step cannot be told, and "several faces selected together still use prisms"; its open item (a side pulled as a prism cuts into the chamfer, extend makes it grow or shrink) is what step 2 made early is meant to remove.

**Open, for the human.**
- *Faces beside the pulled face that are not flat or cylinders* (cone, sphere, torus): the pull refuses, and the message says why (built as the AI suggested; the human did not choose a fallback, so a fallback is still theirs to choose).
- A pull of a face made by a round or chamfer step changes that step's size, as before (not changed; the human did not say otherwise).

**Not looked at / not known.** How often the fallback in step 2 is met in real models; whether the interrupted-edge case (a round that ends against a later hole's wall) is a problem; a scratch run on 16 old fixtures with rounds moved to the end (Handoff 1964) gave 7 unchanged, 1 different, 5 rounds lost by the old coordinate naming, 2 not replayable.

**Walls beside the face that are not level (`in_2417`):** the stretch above needs the tangent walls' axes level with each other. Where they are not, the face's prism is added or taken, as a face no step made always was; the stretch is used where the walls are level.

**A notch or channel along the edge of the face (`in_2413`, `in_2414`, `model_74`):** a round wall on the outline of the pulled face with the air inside it (a scoop along the top edge) is a cut, not a bound. The old rule kept the inside of its cylinder, so a pull added a positive half cylinder. Now the new material is bounded by every flat face of the body that has all of the body on one side (the top of the block, though the moved face does not touch it) and the scoop's cylinder is cut out of it, so the surfaces' intersections say what they say: pull a face back out and the block comes back with its scoop going on through it. A face parallel to the moved one bounds nothing across its way. Pulled past the top of the scoop, both parts of the plane it splits rise together and the scoop becomes a closed tunnel (`model_79`, confirmed `in_2432`); the new material is joined to the body first and the scoop cut after, so the two cylinder faces never lie on each other.

## Rationale

The human wants one push/pull that behaves as expected on any body. The existing order (change the maker's step when equivalent, else a step made early in front of the rounds) is the one they said works well (`in_2359`); what is left is the choice of three kinds, which makes the same drag mean different things, and the prism fallback, which cuts into chamfers. Repositioning the surface with the rounds made again on it is the model of `in_2311` and `in_2314` and the order of `dec_rounds_belong_to_edges`.
