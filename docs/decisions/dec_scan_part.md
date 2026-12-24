---
id: dec_scan_part
kind: decision
status: accepted
origin: human
human_input: in_3455
date: 2026-12-24
---
# Scan part: a photo of a flat part becomes a sketch

The ⋯ list has **Scan part…**. It opens a screen of its own where a photo is chosen (an image for now; video is not built). The trace is
shown over the photo, one **Cleanup** dial sets how much is put right, and **Make sketch** adds an ordinary sketch with its constraints
(`interaction/scan.ts`, `compiler/phototrace.mjs`). Everything after that is sketching.

The AI's choices while building, **not asked** (to be said to the owner): the width of the part is typed (default 100 mm); the dial starts
at Tidy; the sketch goes on the selected plane or face, else XY; the photo is not kept in the project; the camera is taken to look straight
down (no tilt correction); the trace runs on the page, not in a worker. Never tried on real parts with caliper sizes (`q_photo_to_cad`).

## Rationale

The human asked for the real process in the app. The dial alone, with corrections by sketching, is what was talked through before (the
plan, `docs/photo_to_sketch_plan.md`).
