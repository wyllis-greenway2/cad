---
id: dec_scan_part
kind: decision
status: accepted
origin: human
human_input: in_3455, in_4123
date: 2026-12-24
---
# Scan part: a photo of a flat part becomes a sketch

The ⋯ list has **Scan part…**. It opens a screen of its own where a photo is chosen (an image for now; video is not built). The trace is
shown over the photo, one **Cleanup** dial sets how much is put right, and **Make sketch** adds an ordinary sketch with its constraints
(`scan2d/interaction/scan.ts`, `scan2d/compiler/phototrace.mjs`). Everything after that is sketching.

The AI's choices while building, **not asked** (to be said to the owner): the longest length of the part is typed (default 100 mm; its width until 2026-12-26, which was wrong on a part with slanted sides, since the trace is turned level); the dial starts
at Tidy; the sketch goes on the selected plane or face, else XY (ZX since `dec_scan_world`); the photo is not kept in the project. Never tried on real parts with caliper sizes (`q_photo_to_cad`).

**Tried 2026-12-25** (page run, the owner's gasket and crops of four Commons photos): flange and cork gasket good; a tab gasket and a
square gasket fair; a thin glossy ring poor (glare); a pale-middled ring wrong (its grey taken for background). Also: the Cleanup step
takes up to 20 s on a part with many pieces and holds the page (the trace itself 2 to 5 s); a photo of several gaskets or a large head
gasket can hold it past 30 s; only the largest object of a photo is taken; the view does not move to the new sketch.

**Freeze mended and checked (same day):** the trace and the cleanup run in a thread of their own (`scan2d/worker.ts`), and the cleanup's
distance checks skip what cannot change the answer (`scan2d/compiler/phototrace.mjs`). The drawings are the same as before; the page no longer stalls while
tracing (at most 53 ms). The cleanup went from 2 to 58 s down to 0.1 to 1.5 s on the parts tried. Still slow, in the background: a whole
head gasket photo (19 s, a dial change 13 s) and a busy line drawing (54 s, 57 s); Make sketch holds the page about 1 s on those two.

**Reworked 2026-12-31** (`in_4103`, photos from a hand-held phone `in_4104`). How it works now is the AI's own, **not asked**: the edge is
found against a model of the background and placed between pixels; it is read at 1600 px; corners are found first and the rest cut into
lines and arcs; sides all but parallel, square, at 30 or 45 degrees or in line are made so; camera tilt is corrected from two or more
round holes, with a box to turn it off; a part close in colour to what it lies on gets a warning. Measured on drawn and public laser-cut
shapes photographed synthetically (`prototypes/scan-bench/README.md`: about 0.07% of the part's size; grey on grey and tilt without round
holes are not solved) and looked at on one real gasket photo. Never compared with caliper sizes.

**Real photos (`in_4105`, same day):** museum photos of iron sword guards (dark metal on a dark sweep) failed badly on most. The AI's
mend, **not asked**: on a backdrop all but free of grain, what the background surface misses is read off the picture's edges, and grain
counts as part; a shape running along the picture's edge loses to one clear of it; a sliver loop no longer makes the cleanup throw.
After it, 18 used for tuning and 16 not seen before traced right by eye, with small slips.

**Sheet of paper (`in_4123`):** for Part outline, a sheet of known size under the part can be named. Its four corners are found, the
photo is laid flat by them, only what is on it is traced, and the longest length is measured instead of typed
(`scan2d/compiler/sheet.ts`). The AI's choices, **not asked**: the sizes offered are A4 and US Letter, the default is no sheet, 4 mm
round the sheet's edge is left out, the sheet found is drawn over the photo, a measured length can be typed over, and nothing is traced
when a sheet is named and none is found. All four corners must be in the picture and the part must not reach past the sheet. On 98
synthetic photos (`prototypes/scan-bench/sheet.py`): all sheets found, size off by 0.06% (median), 1.6% at worst. Not tried on a photo of
real paper; lens distortion and the part's thickness are not corrected.

## Rationale

The human asked for the real process in the app. The dial alone, with corrections by sketching, is what was talked through before (the
plan, `docs/photo_to_sketch_plan.md`).
