# Skin tool: plan (`dec_skin_tool`)

Claude's proposal, not reviewed by the owner.

## Ways of putting a picture on
1. **Press-on** (the owner's idea, `in_3921`): the picture stands still in the view, see-through; turn the model behind
   it and brush where it should take. Only what is seen and faces the view enough takes it. Stretch is 1 / cos(angle):
   1.4 at 45 degrees, 2 at 60. Parallel view while pressing, so sizes stay true. Known elsewhere as stencil or
   projection painting.
2. **Sticker:** press a spot, the picture lies round it along the surface (discrete exponential map).
3. **Material:** a repeating picture over a body, from three directions, blended.
4. **Full wrap:** one picture over everything, with slits in the surface.

## Steep and hidden places, and moving the picture (brainstorm, `in_3922`)
- A plain press leaves no gap on what is seen, only smear where it is steep; what is hidden (beside a nose) gets nothing.
- **Drape:** the picture as a rubber sheet over the surface, hidden sides too. From 0 (as seen) to 1 (stretch shared
  evenly); sharing it moves what is near, so **pins** hold the features that must stay (eye corners, nose tip).
- **Pull brush** (the owner's idea): drag the picture along the surface, falling off to the rim, never folding over
  itself; a second brush evens out stretch. It moves where the picture is taken from, not its pixels, so no blur.
- Stretch and bare places shown in colour before the press is kept.

## One base under all four
A skin is an ordered list of layers on a body, each a History step keeping how it was put on (picture, spot or view,
size, turn, brushed area), never triangle numbers. One function answers "what is the picture's value at this point of
the surface"; the view, the carving and the export all ask it.

## To settle before building
1. **Part edited:** layers are applied again from their placements; what happens to one whose face has gone.
2. **Joins between presses:** first press wins or last; soft rim; the laid picture seen through, to line the next up.
3. **Display:** a hidden automatic layout (the person never sees it) or fine per-corner colour.
4. **Limits:** picture size kept in the file; triangle count for carving (sculpting stops at 500,000).
5. **Export:** colour in GLB and 3MF; STEP gets none, and carved bodies are left out of it now.
6. **Carving:** flat drawing dark is deep, photo by the depth model (licence open, `dec_scan3d`); depth against wall
   thickness.

## Reuse
| Need | Have |
|---|---|
| Drawing on any surface (slits, outlines) | `interaction/cutmesh.ts` (`surfaceHit`, `surfacePath`); freehand drag of Traced trim (`math/molding.ts`) |
| Brush on a mesh, fine triangles | `math/sculptmesh.ts`; `refined` in `math/deform.ts` |
| Crop, depth, filters | `scan3d/compiler/straighten.ts`, `depth.ts`, `filters.ts`, `relief.ts` |
| Picture on triangles | `ui/view/trial.ts` |
| Unrolling a cylinder | `uvOnRound` in `interaction/addpart.ts` |
| Files with colour | `glbOf` in `scan3d/compiler/files.ts`; `compiler/threemf.ts` (no colour yet) |

The Part cutter's cutting is not reused: it splits the solid into pieces, a wrap only slits the surface. `scan3d` is a
removable folder: what is shared moves out of it (`tools/check_layers.py`).

New: the exponential map, what is seen from the view, three-direction blending, cut proposing (`xatlas`; licence file to
be read first).

## Order
1. Prototype press-on on a statue mesh: joins, angle limit, feel.
2. The base: layers, History, save, display. 3. Press-on. 4. Sticker. 5. Material. 6. Carving from a skin, replacing the
picture pattern of Carve face. 7. Full wrap. 8. Colour export.
