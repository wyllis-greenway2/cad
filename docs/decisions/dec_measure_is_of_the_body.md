---
id: dec_measure_is_of_the_body
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2612
date: 2026-12-11
depends_on:
  - dec_cross_section: the section is a view and the solid is untouched (in_681 makes its cut face selectable, which is a different matter from counting it)
---
# Measure is of the body, in the units in use; a crossing box takes only what is seen

From the walkthrough's measure and camera group (the human said to fix it, `in_2612`): `inspect-section-corrupts-measure`, `inspect-inches-ignored-by-measure`, `camera-02`, `camera-05`.

1. **A cross section's cut face and its edges are not counted in what is measured** (`compiler/body.ts` marks the section's edges `cut`; `measure.ts`, `mass.ts` and so the wall thickness leave out the cap and the cut edges): area, centre of mass, thinnest wall and the counts of faces, edges and corners are those of the body with the section on or off.
2. **The report is in the number system in use** (`measure.ts` `inUnitsText`): with inches, lengths, areas and volumes are in, in² and in³, and a volume is not also given in cm³.
3. **A crossing box (right to left) takes an edge only if it is seen** somewhere along the part of it inside the box, not only at its first sample (an end at a silhouette corner), so an edge wholly behind the body is not taken (`boxselect.ts`).
4. **A double click on a face takes the whole body when the pull arrow that appeared by itself is under the second click** (`pointer.ts`, the rule of `in_1954` also for an arrow of an automatic operation).

**Not done:** `camera-07`'s second half (the X, Y and Z buttons keep the target and the distance: they stay so, because a person zoomed in on a detail who squares the view up does not want the whole model back; a "fit all" button would be the way to ask for it, a question for the human).

## Rationale

A measure that changes when a view-only section is turned on, two numbers for one edge in two number systems on one screen, and a hidden edge that is taken and not shown all report something other than what the person is looking at.
