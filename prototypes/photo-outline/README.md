# photo-outline (THROWAWAY prototype)

Asked for in `in_3406`: the first step of making CAD from photos or video (`q_photo_to_cad`). One photo of a flat part becomes a
sketch of lines, arcs and circles. It decides nothing by itself. Never import this code from production code (CLAUDE.md rule 9).

**Meant to learn:** can clean, closed, editable sketch geometry come out of a photo with no point cloud and no mesh, and how close
are the sizes?

## Use
Open `index.html` in a browser (one file, no install, the photo does not leave the computer).

1. Put the part on a plain sheet of a different colour, light it evenly, and photograph it from as nearly above and as far away
   as you can (zoom in).
2. Open the photo. Either type the part's width, or choose the sheet or card and click its 4 corners (this also corrects the tilt).
3. Click the part if the wrong thing was picked. "Edge threshold" moves the cut between part and background; "Tolerance" is how
   far a line or arc may stray from the traced edge (higher: fewer, simpler pieces).
4. Download the DXF and open it in the app with Import.

## How it works
Colour distance from the background, an automatic threshold, marching squares (every loop closes), then the fewest lines and arcs
that stay within the tolerance, breaks slid to the best fit, near-square lines made square, near-equal holes made equal.

## Learned (`node prototypes/photo-outline/run.ts`, 2026-12-24)
**Synthetic photos only; no real photograph has been tried, and the page has not been opened in a browser.** A drawn 120 x 80 mm
plate (rounded corners, four holes, a slot), straight on, tilted, and tilted with heavy noise: every time 6 lines, 6 arcs and
4 circles, no open ends, straights and radii within 0.04 mm, and the app's DXF importer read all 16 pieces. Fitting takes about
3 s in node.

The synthetic case is far kinder than a real one. Expected to hurt, none of it measured:
- **Thickness.** The sheet's corners set the scale at the sheet's height; the part's top is nearer the camera, so it reads large
  (10 mm thick from 400 mm: about 2.5 %). Side walls seen at an angle add to the outline.
- **Shadows**, shine, and a part close in colour to the background.
- **Lens distortion**, not corrected.
- Not done: ellipses and freeform curves (they become strings of arcs), tangency constraints, sketch constraints of any kind.
