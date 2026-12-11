---
id: dec_constraints_say_what_they_do
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2590
date: 2026-12-11
depends_on:
  - inv_constraint_uniformity: a constraint that is violated always flashes and always offers to be deleted; this narrows what the offer deletes and says what is not worth keeping
  - dec_hints_place_only: constraints are offered and never applied on their own (the human, `in_2586`); a constraint that is refused as redundant is not "applied" either
---
# Constraints say what they do: the fewest to delete, no silent redundancy, a reason when refused

From the walkthrough's constraints group (the human said to fix it, `in_2590`): `constraints-02`, `-09`, `-05`, `-07`, `-10`, `-08`.

1. **"Delete constraint to proceed" deletes the fewest that let the change be made** (`session.ts` `fewest`). The solver names the whole conflict (a rectangle's two Verticals and its first length for a second, different length); the numbers (locked lengths and angles) are tried first, one at a time, then all the numbers, and only if none of that lets the change be made are all of them offered. The shape (Vertical, Horizontal, Parallel) is not given up for a number.
2. **A constraint that the others already make true is said and not added** (`session.ts`: "that is already true of this sketch…"): kept, it only blocks the next edit with a refusal about things the person did not touch.
3. **A number typed in a bubble that cannot be taken says why and the box stays open** (`ui/bubbles.ts`): a size of 0 or below, an angle of 0 or of 360 and over, a length over a kilometre.
4. **A constraint that cannot be made for the selection says its own reason** (`pointer.ts`), when the selection is of the right kind, instead of "select … first".

## Rationale

A refusal that deletes things the person never touched, a constraint that is silently kept and later gets in the way, and a box that throws a number away without a word all tell the person less than the app knows. Each says what the app knows, or asks for less.
