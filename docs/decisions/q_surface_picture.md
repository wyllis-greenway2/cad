---
id: q_surface_picture
kind: question
status: open
origin: ai-unreviewed
human_input: in_3902
date: 2026-12-28
depends_on:
  - dec_mesh_bodies: carving lives there (exact faces, history as the truth); a change to it changes how a picture is carved
alternative_to:
---
# A skin tool: pictures on surfaces, carving from them later

Asked for: carving a picture into a part, rebuilt on Scan to Impression (`in_3901`); then, first, a full skin tool
that wraps textures on models, easier than Blender's, complex meshes included (`in_3902`). The rest is Claude's
proposal, not yet reviewed.

1. **No flat unwrap layout to edit.** Everything is done on the model itself. Three ways to put a picture on:
   - **Sticker:** press on the surface and the picture lies round that spot, following it; drag, turn, size. By the
     discrete exponential map (Schmidt, Grimm, Wyvill 2006). No seams; stretches when large on strong curvature.
   - **Material:** a repeating picture over a whole body, projected from three directions and blended. No setup.
   - **Full wrap:** one picture over everything, which needs cuts: faces of exact bodies are ready pieces, cylinders
     unroll; a mesh needs cuts proposed (`xatlas`, MIT) or drawn on the model, with stretch shown in colour. Last.
2. **A skin keeps the placement, not triangle coordinates** (spot, up direction, size, picture), and is worked out
   again when history rebuilds the body.
3. **Order:** sticker, material, carving from either, full wrap.
4. **Carving** then reads depth from the skin: a flat drawing dark is deep, a photo of a relief by the depth model of
   `scan3d` (licence open in `dec_scan3d`). Cropping is done on the flat photo first (`scan3d/compiler/straighten.ts`).

The skin stays on the part (`in_3902` asks for textures on models). Open: which of the three is wanted first.

## Rationale

The present picture carve stretches the photo over every part of the face's plane, reads raw grey as depth, keeps at
most 160 pixels and shows nothing before the step is made.
