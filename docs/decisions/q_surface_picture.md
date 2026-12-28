---
id: q_surface_picture
kind: question
status: open
origin: ai-unreviewed
human_input: in_3897
date: 2026-12-28
depends_on:
  - dec_mesh_bodies: carving lives there (exact faces, history as the truth); a change to it changes how a picture is carved
alternative_to:
---
# How a picture is put on a surface, then carved

Asked for (`in_3897`): pick a surface, put a picture on it, carve it as an impression, using Scan to Impression;
a preview; a window that survives moving the view. The rest below is Claude's proposal, not yet reviewed.

1. **Crop and place are two steps.** The four corners trim the flat photo before it touches the part
   (`scan3d/compiler/straighten.ts`), so the surface's shape does not affect them.
2. **Placing:** real size in mm, aspect kept; up is up on a wall, along the axis on a cylinder; drag, turn and size on
   the face; Fit, Fill, Tile or Stretch.
3. **Surfaces:** flat first; then cylinders (unrolled, width 2πr, a full wrap has a seam and can fit whole copies
   round); then any shape, meshes included, by projection from one direction (smears where the surface turns away).
   Unwrapping a whole mesh with seams is left out.
4. **Depth:** a flat drawing is read as dark is deep, with levels and invert; a photo of a relief uses the depth model
   of `scan3d` (its licence question is open in `dec_scan3d`).

Open: does the picture also stay on the part in colour, as a feature of its own, or is it only the guide for carving?

## Rationale

The present picture carve stretches the photo over every part of the face's plane, reads raw grey as depth, keeps at
most 160 pixels and shows nothing before the step is made.
