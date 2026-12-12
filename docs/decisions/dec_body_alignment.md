---
id: dec_body_alignment
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2647, in_2654, in_2656, in_2659, in_2662
date: 2026-12-12
depends_on:
  - dec_body_mates: the snaps between bodies and their offers (`in_2016` to `in_2018`) and the face mates are what this extends; its ring rows (a mate made and kept in one go) and its rule that two selected faces show no numbers (`in_338`) bound what the bubbles here may do (see Conflicts)
  - dec_helpers_one_rule: the look of a helper (the source amber, the guide dashed teal, a relation that nearly holds) is taken from it unchanged; a change to that look changes this
  - dec_hints_place_only: a helper only places and a constraint is made only when asked; the two stages here (move, then lock) rest on it
  - dec_modifications_are_steps: an alignment that is applied is made as ordinary move and turn steps, so it undoes, saves and replays
  - dec_anchor_geometry: a locked alignment has to find its face, edge or corner again after an edit, as anchors are found; locking for edges and corners waits on that (stage 4)
  - inv_constraint_uniformity: the bubbles, the verdict and the refusal of an alignment between bodies are those of every other constraint
alternative_to:
---
# Bodies are aligned by one table of relations, reached by a drag, by a selection or by a tool, in two stages: move, then lock

The AI's proposal, written up on request (`in_2659`) from the answers to `in_2647`, `in_2654` and `in_2656`. **Approved (`in_2662`: "yes to the bubbles, go build all the stages please"):** the bubbles over two selected parts, and all four stages of building. The names of the rows, which part moves (the first chosen, as written) and whether a standing mate holds were not answered; the choices written here stand until the human changes them. The human's own words that it rests on: bodies should snap surfaces to each other as an extension of the line snapping (`in_2647`); "two stages, move to snap alignment, which then triggers a suggested constraint which could then lock it if applied" (`in_2647`); alignment snaps that are not touching, "just like sketching", and tools where one selects parts of a body (faces, edges, vertices) and then target parts of another and the tool moves one to the other (`in_2654`); the snaps, the alignment snaps and the constraints must work "harmoniously with the alignment tool" (`in_2656`).

## What there is today (read in `app/`, 2026-12-12)

- A body dragged free stops where a flat face of it comes into the plane of another body's flat face, or a round face's axis onto another's; the face it came to is amber; when the drag ends the mate is offered (*Touching*, *Level with it*, the coaxial mate) and made only if the offer is clicked (`interaction/bodysnap.ts`, `BODY_SNAPS` in `snapmap.ts`, `dec_body_mates`).
- It runs only when all three move arrows are chosen (`control/handles.ts`, `moveBody`: `s.lockAxes.length !== 3`). In the customer walkthrough (`docs/reviews/customer_walkthrough_2026-12-11.md`, `bodies-11`, one tester, not retried by a second) a drag on one arrow passed 1.2 mm from a face with no snap and went into the other body with no sign, and the free drag was reached only by Shift and a click on each arrow.
- A mate is made from the ring for two faces of two bodies only (`mate.ts` `whyNotMate`); edges and corners have none. A flush mate leaves the body anywhere in the plane (`bodies-17`: 50 mm above the target, its bubble off the page).

## 1. A part of a body is a point, a line or a plane

| Part | Taken as |
|---|---|
| a corner, the middle of an edge, the middle of a face, the middle of a body | a point |
| a straight edge, the axis of a round face | a line |
| a flat face | a plane |

Every relation below is written over these three kinds, so a new part (the centre of an arc edge, a world axis) is a row in this list and not a new rule.

## 2. The table: each relation written once

Each row says four things: the kinds it takes, how far from true it is (mm or degrees), the **smallest motion** of the first body that makes it true (it turns only when it must), and how it is offered (`snap`: a helper while dragging and an offer for a selection; `list`: only for a selection). The first part named is of the body that moves (`in_229`).

| Mover, then target | Relations |
|---|---|
| point, point | *Together*; level with it along X, along Y, along Z (the sketch's level and upright, once more) |
| point, line or plane | *On it* |
| line, line | *In one line*; parallel; middle to middle |
| line, plane | lying in it; parallel to it |
| plane, plane | *Touching* (facing each other); *Level with it* (facing the same way); parallel at a distance; *Centred* (the middles in line along the normal) |
| axis, axis | *Same axis* |
| three bodies | equal gaps |
| body, body, no part chosen | the low side, the middle or the high side level along X, Y or Z; middle to middle; down to the ground |

*Touching*, *Level with it* and *Same axis* are the three that exist. A relation that has a number (a gap, a distance, an offset) takes a typed one. For a body that is turned, "level along" is along the target part's own directions, not the world's.

## 3. Helpers while a body is dragged (the same look as a sketch's)

- The source (the face, edge or corner of the other body) is amber; the guide is a dashed teal line **in the model**, from the source to the part of the dragged body that lines up with it (for two faces in one plane, the source face's edge carried across the gap). Never a line of the screen only: two things that look in line on the page can be far apart in depth.
- A helper acts for a drag on one arrow or two as well as for a free drag, and a press on a selected body and a drag moves it free (today a free move needs three arrows chosen).
- At most one helper for each direction (three together, as now). Which one: a relation that says a point before one that says a line, then the smallest move, then the order of the table (the fixed order of `dec_helpers_one_rule`). Only parts on the page are sources.
- Once two faces touch, a drag slides the body in that plane and the helpers are the two-dimensional ones (an edge in line with an edge, centred, a corner on a corner).

## 4. One bubble, two stages, three ways to it

The bubble names one relation of the table. **Stage 1, move:** a click moves the body so the relation is true (ordinary move and turn steps, one history entry, named for the relation: "Align: touching"). **Stage 2, lock:** the same bubble then shows a padlock, and a click on that keeps the relation as a constraint.

- **By a drag:** the helpers place the body; when the drag ends the bubble is there at stage 2 (as today).
- **By a selection:** a part of the body that moves, then Shift and a part of the other. The bubbles of the relations that fit the pair stand by the target, at stage 1: the best two or three, the rest behind the "⋯" bubble. The pointer over a bubble shows a ghost of the body where it would go; a click moves it.
- **By the tool:** ring, Move, *Align*: "click the part that moves", "click where it goes", then the same bubbles. The rows with no pair of parts (sides level, spaced evenly, down to the ground) are here.

**What keeps the three together:**
1. An alignment that was applied **holds while the body stays selected**: after *Touching* the body only slides in that plane, by a drag or by the next bubble. When the selection is dropped the ones not locked are forgotten and the body stays where it is.
2. One "lock all" bubble when several are held, beside each one's padlock.
3. The handles shown are those of what is still free (after *Touching*, the arrow through the face is gone).
4. One name and one icon for a relation in the drag's offer, the selection's bubbles, the Constraints ring and the history row.
5. Amber is what the body is aligned to, teal the body that moves, in all three.
6. A typed number is the gap of the alignment just applied, at either stage.

The Constraints ring stays as it is: a mate made and kept in one go.

## 5. Order of building (each stage is asked for on its own)

1. The helpers that exist made reachable: a press on a selected body and a drag; a drag on one arrow stops where a face comes touching or level.
2. The three kinds and the table with their motions; the selection's bubbles with the ghost; applied as move steps. No lock yet beyond the face mates.
3. The table drives the drag's helpers and their guides; the slide in the plane; holding while selected.
4. The lock for edges and corners, once they are found again after an edit as faces are.

## Conflicts and what is not known

- **`dec_body_mates`, `in_338`:** two selected faces were made to show nothing over them, and the mates were put in the menu as plain rows. Bubbles for a selected pair bring something back over the faces. They are offers (a name, no numbers). **Answered yes (`in_2662`).**
- **A lock must hold.** Mates in `app/` are placed once; the standing kind is `dec_standing_mates` (provisional) and `q_mate_persistence` is open. The walkthrough's worst finding was a locked sketch dimension that no longer held (`gaps-01`). How well a standing mate holds today was not looked at for this entry; the offers should not lean on a lock that does not hold.
- **`dec_body_placement`** (accepted, written for `next/`): one `place` step that solves the poses. Here an alignment that is only applied is move and turn steps, as `app/` makes a mate today; whether the locked ones become a `place` step in `app/` is not decided here.
- **Not decided:** the names of the rows, which two or three are shown first for each pair, a key for *Align*, whether the mover is the first or the second part chosen (the ghost is what shows a wrong guess), touch.

## Rationale

A sketch is easy because a drag snaps and the snap offers its constraint; a body is hard because a drag cannot turn it, cannot be judged in depth, and two bodies have dozens of pairs of faces. So the drag alone is not enough and a way by selection is needed. If that way had its own names and its own panel, there would be two systems to learn and they could disagree; one table that the drag, the selection and the lock all read cannot disagree, which is the pairing `snapmap.ts` already enforces for a sketch. Reducing every part to a point, a line or a plane keeps the table small (the pairs of three kinds) and is the same reduction `dec_body_placement` uses for its solver, so a later lock that is solved has the parts it needs.
