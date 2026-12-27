---
id: q_photo_to_cad
kind: question
status: open
origin: ai-unreviewed
human_input: in_3409
date: 2026-12-24
---
# CAD from a photo or a video

Asked (`in_3406`): make a real CAD model of a real object from an image or video, by profiles, edges and angles, not a point cloud.

The AI's proposal, not yet decided by the human: one tool, where a single photo is the simplest case. Fit sketches and features
(revolve, extrude, sweep, loft, then a control cage) to the outlines seen in every frame; camera positions from tracked points,
best with a printed marker sheet; simplest explanation first; the output is an exact editable solid, and fine surface detail
(bark, faces) is left out of it. First step: `prototypes/photo-outline` (one photo of a flat part to a DXF sketch).

Open: whether it goes into `app/`, and what a real photograph shows.

The human's direction (`in_3409`, put as a proposal, not yet settled): capture what the picture shows with no guessing; the user says how much
to perfect and where. The AI's answer: both, by one mechanism (pick pieces, or perfect all), as a layer over the measured shape that
can be taken off. Built in the prototype (`in_3411`, "Build both"): the trace is as measured, changes are picked or "Perfect all", each can be taken back.

Proposed by the human (`in_3413`), being discussed, not built: perfect from large shapes to small (the rectangle owns its rounds, the holes
and bores are placed from its edges, then mirror and line-or-curve checks). The measured trace stays as it is.

Also proposed (`in_3415`), not built: one simplicity slider over three layers (which shape a thing is, which sizes are the same, where the
shapes sit), with rules like the app's sketch snapping guides.

Leaning (`in_3419`), not settled: in the real app; the tool tries first, the person corrects only what is wrong, then may recalculate. The
AI's proposal: the sketch keeps the photo and the trace, so a later value or constraint can refit from them, with a preview.

Preference (`in_3420`): one dial, called **cleanup**; everything else through the sketch tools.

The plan for `app/` (`in_3422`, the AI's, unreviewed): `docs/photo_to_sketch_plan.md`.

**Kinds of use (`in_3506`; the AI's answer, not decided):** one door with different outputs, sharing only the photo's loading and
cutting out: a part (lines and arcs with constraints, as Scan part), line art (splines, no perfecting), laser engraving (the picture
itself, no sketch), and relief for carving (a height field or mesh; depth guessed from one picture, measured from several).

**Line art tried (`prototypes/line-art`):** a separate path works; subject cut-out and curves in the app are the gaps.

**Perfect arrangement, free shapes (`in_3540`; the AI's answer, not decided):** keep the organic lines and perfect only how they are
arranged (a repeat averaged into one unit that is patterned; a half that is mirrored); a filled-shapes output whose outlines are closed
by construction, for extruding and cutting; an area chosen before tracing, the eraser after.

**Combining repeats, tried once (`in_3560`, a throwaway script, not kept; the panel's flower squares, about 50 px each):** a search from one
example finds most copies, with some false ones. Combining all of them gave mush (the false ones, and each side of the panel lit
differently). Nine copies of one row, lined up to a quarter pixel and combined by their middle value, gave a flower clearly cleaner than any
one. Averaging the four quarters of the hand-carved scrolls ghosted: they are not exact mirrors (no perspective correction was made). One
photo gives no depth.

**When to infer at all (`in_3561`; a throwaway measurement on the one panel; the rule is the AI's proposal, not decided).** Compare edges,
at the best position and tilt, against chance. Scrolls: mirror left-right 0.16, top-bottom 0.11, turns 0.05 to 0.07, chance about 0.02: too
weak to use. Flowers: a left-out copy is predicted by 1 other 0.37, 2 0.44, 4 0.50, 8 0.55: combining helps. Forcing symmetry on the
combined flower never helped, even with the centre searched (both mirrors 0.44, eight-fold 0.35, against 0.55). Proposed: apply a repeat or
symmetry by itself only if it predicts data it did not use better than without it; otherwise offer it, at most, as a design choice.
