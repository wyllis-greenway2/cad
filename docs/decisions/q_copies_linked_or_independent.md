---
id: q_copies_linked_or_independent
kind: question
status: open
origin: ai-unreviewed
human_input: in_2684
date: 2026-12-12
depends_on:
  - dec_untouched_items_2026_12_12: the question came out of gaps-09, a hole that cannot be repeated
---
# Should a copy of a body stay tied to its original or stand alone?

Today a pasted body and the bodies of a linear or circular repeat are made from the original each time the model is worked out (`operation/repeat.ts`: a record of what is repeated and the numbers), so they follow it, cannot be edited on their own, and the original cannot be deleted while copies stay (`bodies-03`). A pasted drawn figure is independent. The human asked (`in_2684`): is that why copies are tied, and how do other programs handle it; should the user be asked, linked or independent; and a copy must carry all of the original's features.

**The AI's reading (for the human to correct):** the tie is the price of a repeat that keeps its numbers (change the count, the copies follow). Other parametric programs, as far as the AI knows, do one of three things: a pattern is linked to its seed feature (edit the seed, the instances follow, an instance is not edited alone); a plain copy of a body is a snapshot of its geometry with no history behind it; a part used again in an assembly is one definition with many instances, and "make unique" or "break link" cuts the tie. They do not give each copy its own copy of the history. The AI recommends: Repeat stays linked, with a Break link action that turns the copies into bodies of their own; Paste asks nothing and makes an independent copy by default. Whether an independent copy keeps the original's editable steps (a second chain of steps) or only its finished shape (no steps behind it, as an import) is the open part.

## Rationale

Recorded as a question so nothing is built against it until the human answers (`CLAUDE.md` rule 3).

## Stage 1 built (`in_2685`, compiled only, not seen in a page)

Ctrl+V of a whole body (not a drawn figure, not while a repeat is open) now makes an **independent** copy: the body's exact shape is written out as BREP and added as a frozen `import` step placed beside the original (`interaction/frozencopy.ts`, `pasteBodiesFlow` in `main.ts`, `pasteBodiesPlan` in `control/modal.ts`; the kernel's import step gained an optional `shift`). It keeps every feature of the shape, does not follow the original, and the original can be deleted. It has no editable steps of its own. Not built yet: the Linked/Independent choice on the repeat bar, "Make independent" for an existing repeat, a link badge in History, and the offer when deleting an original that has linked copies. The question stays open until the human decides the rest.

## Stage 2 built in part (`in_2686`, compiled only, not seen in a page)

The repeat bar of a body (linear, circular) has a **Linked / Independent** choice (`optionsOf`, intent `repeatLink`). Linked is the default and as before. With Independent, Apply makes one `import` step holding the body's exact shape (BREP) and the places of the copies (`places`, a turn then a move, as a path repeat does); the copies are bodies that stand alone and the original can be deleted. The refusal to delete an original with linked copies now says it can be avoided with Independent copies.
Not built: "Make independent" on an existing linked repeat (its copies are fused into one solid when they touch, so they cannot be told apart again; a rebuild from the steps before it would be needed), a link badge in History, a "Delete them too" offer, and path / mirror repeats staying linked only.

## The three missing pieces built (`in_2687`, compiled only, not seen in a page)

- **History badge:** a repeat's row reads "Linear repeat (linked)", "Circular repeat (linked)", "Mirror copy (linked)", "Path repeat (linked)"; independent copies read "<body> copy (independent)".
- **Delete with copies:** when Delete is refused because linked copies follow the body, the message says so and a second Delete press takes the copies with it (`delete-copies` action; the refusal also lifts when the copies are selected along).
- **Make independent** (Repeat ring group): for the last step when it is a linear or circular repeat: history goes back to before it and the copies are made from the body's exact shape at the same places. Only the last step (a later step could name the copies); mirror and path repeats stay linked.

## Editable history for an independent copy: looked at, not built (`in_2688`)

The model is one running shape: every step in `compiler/graph.ts` works on `prev` (the whole result so far) and a step picks one body of several only through `params.body`. A copy with steps of its own would need each step that made the original replayed as a new body beside it: the sketches copied and moved, every step type (about thirty) given a "work on this copy only" form, and every face or edge a step names (rounds, holes, mates) mapped to the copy's. That is a change to the compiler and to how steps name bodies, not an addition to copying, and it cannot be checked here without running the app. Proposed instead, in order of size: (1) copy the sketches of the body with it, independent and in place (works today with `pasteFigure`), so the copy can be redrawn and extruded again by hand; (2) a "Rebuild from steps" that replays a chosen run of steps on a new body, only for the simple cases (a sketch and an extrude, then rounds), refusing the rest. Waiting for the human to choose.
