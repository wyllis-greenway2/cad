---
id: dec_operation_packaging
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1856
date: 2026-12-03
depends_on:
  - dec_three_surfaces: its rules 2 and 8 (a tool is a list of needs and what to do with them; a feature slots in as a registry entry and never draws interface) are what this entry extends, so a change to them forces this to be reconsidered
  - dec_task_handles: the three handles (the orb, the pull arrow, grab) are the only ways into an operation in the model's own view; an operation chooses among them
  - dec_unified_orb: the one orb with its modes is how every move, turn, copy and mirror is done
---
# How the old prototype's missing abilities are added: entries, not new machinery

`docs/rebuild/gap_audit.md` lists what the old prototype can do and `next/` cannot. This entry says how they are added so the code stays small. It adds nothing to `dec_three_surfaces`; it is how that decision is followed when there are many more operations, and it changes three places that follow from the audit.

1. **An operation is an entry and a description, nothing else.** A new body or sketch operation (hollow, revolve, loft, sweep, repeat, mirror, scale, offset, boolean, hole, and the sketch's offset, mirror, repeat and copy) is (a) an entry of `interaction/toolspec.ts` (its needs, in order, with the sentence that asks) and (b) a function from what was picked to an `Operation` (`interaction/operation.ts`: a title, options, numbers, an arrow or the orb, a `plan`). It has no controller, no overlay, no handle of its own, no panel (`dec_three_surfaces` rule 8, `dec_task_handles`). **The gate:** if an operation cannot be written that way, it is not built; the human is asked first.
2. **One kind of operating tool.** Today `ToolKind` has `draw`, `extrude`, `face`, `move`, `constraint` and `plane`, and `extrude`, `face` and `move` are three factories in `controllers/tasks.ts` that do the same thing: meet the needs, open an operation, and let it be the draft. They become one `operate` kind, which is given how its needs become an operation (a resolver) and which handle shows. `draw` (a figure made of clicks), `constraint` and `plane` stay as they are.
3. **Named numbers.** An operation holds a list of named numbers (count, angle, a second distance, a start and an end size), one active at a time, in place of the single `value`. The arrow and the orb drive the active one, Tab moves to the next, a typed number goes to the active one. They are shown on the info bar as every number is (`dec_three_surfaces` rule 5). The same list serves a drawing tool's number (a polygon's edges) and a number tied to a name (`dec_named_parameters`).
4. **Targets for copies.** Move, turn, scale, mirror, repeat and copy are one map plus a **target** that says how to apply it and keep a copy: a body (a step of the engine), or a sketch figure (an edit of the sketch, keeping its relations). A sketch has no out-of-plane arrow and one ring.
5. **Picks for what is new.** A path chain, a list of profiles, a plane to mirror across and a corner are values of `Need.pick` (`toolspec.ts`). Where the engine does not send the thing (a spline, the scale step, a variable size), the engine piece is built first and named in the entry.
6. **The real preview replaces ghosts.** A new operation shows its result by the preview worker (R18 to R20), not by a ghost of its own.

## Build order, and the test of whether it pays
1. Named numbers (3) with hollow and a chamfer of two distances. **Counted against the old prototype's versions** (about 1 500 lines for its seven copy and shape operations, `app/src/interaction/{mirror,pattern,paste,offset,revolve,loft,sweep}.ts`, and the equivalent of hollow and chamfer in `operations.ts`). It pays if: (a) the new code is clearly fewer lines; (b) hollow needed no new controller, overlay or handle; (c) its preview and its refusal came with no code of its own. If two of the three do not hold, this is stopped and brought to the human.
2. The merge of the three factories into `operate` (2), where it removes code.
3. The copies with a target (4): mirror, repeat, copy, then scale (with its engine step) and the sketch's offset, mirror and repeat.
4. Revolve, then sweep and loft (5).
5. The relations equal and concentric (S4), polygon, then spline.
6. The separate features, each on its own: parameters, insert step, the bodies list and measuring, looks, the cut tool, touch.

Every behaviour the human tuned (the numbers, the timings, the feel) stays as a requirement row under its operation; the structure of the old code is not preserved.

## Amended after the review (`in_1855`, `in_1856`)
The human chose these Group B items: hollow and a two-distance chamfer; mirror, repeat, copy and scale; revolve, sweep and loft. The review against the old prototype's list (`prototype_behaviours.md` 3e to 3h) found abilities this entry did not schedule. They are **in, later** (each an entry of the same kind, after the three slices above, in this order, and each stopped and asked about if it needs a controller, overlay or handle of its own):
- the boolean of two bodies as a tool (add, subtract, intersect; MD-50's both-ways cut and the cut tool MD-51, MD-84 follow it);
- the push or pull's Extend kind (MD-52) and the radius of a round wall (MD-53);
- copy and paste of bodies (MD-72, one more entry beside copy);
- several bodies named by the page for move, turn, copy and scale (MD-68, `dec_task_handles` pin);
- the direct edit of a corner, edge or flat face (MD-76; the engine's `moveFace` is reused);
- the variable fillet (MD-57; the engine's size law, with the named numbers).
**Not decided and left out until the human says:** groups (L4), orient mode on a body (MD-69), the gear, mate and fabricate families (out of scope).

**Two things to settle before the second slice** (the first slice does not need them): (1) `Operation` today has one `arrow` and a `Ghost` that only knows a prism or a face move; revolve (an axis and an angle), mirror (a plane) and repeat (spacing and count) need the orb or more than one handle, so the entry's addendum says, per operation, which of the three handles drives it and which number is active, and `Ghost` goes (the preview worker, R18, shows every result). (2) Loft and sweep need an ordered pick list (profiles in order, a path chain): the addendum says how `Need.pick` keeps the order. These are written, as `dec_operation_drivers` (provisional, for the human to read), before the second slice is built; it also says that `Ghost` stays in its two forms, which this entry did not.

**The measure of the first slice is also the measure of the claim of savings:** the old prototype's 1 500 lines count only what it did, and the new code does at least that much per operation, so the first slice's line count is compared with the equivalent old code for the same behaviours (the numbers, the refusals, the keep and open switch of hollow), not with the old files as a whole.

## The first slice, and what it showed (written, typechecked, not run)
Built: named numbers (`Operation.numbers`, `active`, `withNumber`, `withActive`; Tab in `operationcontrol.ts`), a chamfer of two distances (chips "Two distances" and "Swap faces"; the engine's `round` takes `size2` and `swap`), and hollow (a `toolspec` entry, a bar item, `hollowOp`, the engine's `shell` takes `faces`). K86 to K88 and `dev/hollow-chamfer-check.ts` are written for the first testing session.
**The three tests of the build order:** (b) **holds**: hollow and the two distances needed no new controller, overlay or handle (a tool entry, a bar item, a description, the pick's facts in `bodyops.ts`). (c) **holds**: the preview is the preview worker's real answer (`ghost` is null) and a refusal is the engine's own words plus `nothing` for a wall of nothing; neither came with code of its own. (a) **not shown**: the page side of these two behaviours is about 160 lines, against about 140 to 200 for the old code's equivalents (read, not counted exactly: they are spread over `operations.ts`, `options.ts`, `controller.ts` and `frame.ts`), so "clearly fewer" is not true; about 60 of the 160 are the named numbers, which the later operations reuse. The old hollow also had a closed hollow of the whole body (no open face, MD-60): added after (`in_1857`), the way the old kernel did it (the offset solid made with nothing open, then cut from the body; the engine's `shell` takes `closed` and `in`), about 50 lines more, which is the page side of 2 and the engine of 1 of them; it needed no new controller, handle or overlay either.
So two of three hold, which the build order says is enough to go on; (a) is to be looked at again after the second slice, when the named numbers are used a second time.

## Rationale

The audit found the new prototype already built on the shape this entry asks for: tools as data with needs, constraints as tools made from the relation table, one task interface, one tool controller, one operation description with one controller, one ordered pick list, one selection value, one mark, one notice path. What stands between it and the old prototype's abilities is a dozen operations, a few engine pieces and five separate features, not a new structure. The risk is that each operation, built one at a time, grows its own controller or number box, as the old prototype's did; the gate in 1 prevents that, and the measure in the build order says whether the claim of savings is true before it is relied on.
