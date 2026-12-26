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

## The whole idea, restated (`in_3624`) and the AI's proposed design (not decided)

The human's direction: capture accurately, then infer as much as the person asks, largest shapes first; general patterns (known ones and
ones learned from the picture), symmetry and closing of broken outlines, only where probably true; one system from gasket to carving to
cat; single picture and video; exact CAD bodies where possible; existing pieces reused only if they help.

**What the current tracer does (read, not run; `compiler/phototrace.mjs`).** Edges come from colour distance to one plain background. The
line and arc fit is general. The cleanup is not: fixed cases (sides square to one axis, corners between two straight sides, rows, columns,
insets from upright or level sides), no symmetry or patterns, and a change is kept if the drawing stays within a set distance of the edge.
That rule measures how far things move, not whether they are likely true: it made insets of 14 and 15 mm one (`prototypes/photo-outline`).

**Proposed (the AI's):**
1. **Evidence, never altered:** edges with a sharpness and a confidence, for each picture or frame.
2. **As measured:** curves from the evidence. A gap is closed only as a marked suggestion.
3. **Explanation, a layer that comes off:** large to small, each inside item measured from its parent.
4. **One thing for all repeats:** a unit and where it is placed (moved, turned, mirrored). A circle is a unit the app knows; a flower is
   one learned from the picture. Symmetry is the same thing with a mirrored or turned placement.
5. **One acceptance rule:** a simpler account is taken only if it explains the evidence about as well, judged against the measured noise,
   and where there are copies, predicts a left-out one. The dial sets how much worse is accepted.
6. **Outputs:** sketch and extrude; revolve, sweep, loft; a height field or mesh for relief and statues; a control cage later.
7. **Generality is measured:** made-up parts with known true shapes, rendered with blur, shadow, glare and tilt, plus real photos kept
   back from tuning. Scored on size error, **false snaps**, missed snaps and open outlines.

**Order proposed:** the scored test set; the rule of 5 on flat parts; learned units for panels, with clean outlines; depth from one
picture (marked as guessed); video of turned and pulled parts (a mug); free organic shapes last (a cat stays line art).

## Foundations and capture, brainstormed (`in_3629`; the AI's answer, not decided)

**Bones:** (1) captures kept as they were, each with where the camera and light were; (2) one scale and one frame of reference for the
object; (3) one model, large to small, each value marked measured (with its error), inferred, guessed or set by the person; (4) one judge:
draw the model as each capture would see it and compare; (5) a map of what was seen well, so the app can ask for more; (6) methods
(outline, inner edges, changing light, moving camera) add evidence to the same model. Outline first, then inner features, then a second
pass in which the details may correct the frame.

**Capture variables:** camera direction, light direction, scale, distance and sharpness, the surface (matt, shiny, clear, painted),
background contrast, lens, exposure and focus held fixed, and whether the camera or the object moves. Change one thing at a time.

**Recipes to try (numbers are starting guesses):** flat part, one photo straight on, lit from behind if possible; relief, camera still,
low light from 8 to 12 directions, plus one or two angled photos to fix the depth; solid, circle it at 2 or 3 heights in still light.

## Capture with a bare phone (`in_3630`; the AI's answer, not decided)

Require no equipment; anything extra only improves. The person taps the object; what moves as one with the tap belongs to it. A table is
asked for, not required (it gives a ground plane and up). Each pixel is object, not object or **hidden** (a hand): hidden says nothing.
A sheet of paper or a typed size gives scale. A light that follows the camera is consistent but nearly shadowless: poor for relief, so
the torch is off by default; window light from the side helps. The screen as a light in the dark is dropped.

## Capture routine and where it runs (`in_3632`; the AI's answer, not decided)

Best effort on anything; ask for the best: a hard flat table, full loops at two or three heights, the object turned between loops
**together with the paper under it** (the camera track stays tied to the object while the light on it changes). The phone picks a
hundred or two sharp, well-spread frames and sends those; the server builds the model, as `dec_routes_server_side` does for routes. The
phone keeps the video, so the server can ask for more. Ambient light turned a few times is weak for fine relief.

The whole pipeline, written up (`in_3633`; the AI's plan, unreviewed): `docs/scan_pipeline_plan.md`.

**Video trial in the app (`in_3683`).** Under the dev server, and in the copy `BUILD=1` of `tools/preview.sh` serves (no other build): Scan part has "Choose video…". Frames are picked in the browser, the serving computer works out the camera and makes a straight-down picture (`prototypes/scan-3d`), and Scan part traces the chosen area of it into a sketch as it does a photo. For flat parts only; solid objects are not built. It is a trial: whether to keep it in the app is open.

**Live capture (`in_3703`).** In the same trial, Scan part has "Scan with camera": the phone takes the pictures itself when the view is steady, lit and detailed and looks from a new side, and shows which sides are taken. It needs https (`CAMERA=1 bash tools/preview.sh`). Untried on a phone; its thresholds are guesses.

**Solid from a scan (`in_3707`).** In the same trial, a scan also makes a rough solid from the object's outlines, and Scan part's "Add 3D body" brings it in as a mesh body. It is a mesh, not a recipe of true shapes; hollows are not seen.
