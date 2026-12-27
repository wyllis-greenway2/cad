---
id: dec_scan3d
kind: decision
status: accepted
origin: human
human_input: in_3779
date: 2026-12-27
---
# Scan 3: a picture of a carving becomes a 3D panel, in its own folder

**⋯ → Scan 3** takes a picture of a carved panel and makes a 3D panel that looks the same. A trial, all in `app/src/scan3d/`, so it can
be deleted (its README says how).

The AI's choices, not reviewed: the plain background is cut off; depth is guessed from light and shade with no model and no new
dependency; starting sizes 300 mm wide, 20 mm deep, 8 mm thick; "Add to model" makes a mesh body; "Save with colour" writes a `.glb`
with the picture on it; "scan 3" was taken as the row's name.

## Rationale

The approach may not work out; removing it should not disturb the rest.
