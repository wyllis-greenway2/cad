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
4. The drawing is **as measured**: nothing is squared or made equal. To perfect it, click pieces (click again to unpick) and press
   **Equal radius**, **One circle**, **Square**, **Same centre** or **Smooth join** (one circle: one bore at a time). Or press
   move the **Simplicity** slider
   (as measured, tidy, designed, idealized; **each layer** sets shapes, sizes and positions apart). Every change is listed with how far it moves the drawing;
   red marks pieces that moved noticeably; pick one and **Release** it to keep it as measured; untick to take it back. A short straight cut picked with round corners under Equal radius becomes a corner like them.
5. Download the DXF and open it in the app with Import. (A DXF carries the shape, not the constraints.)

## How it works
Colour distance from the background, an automatic threshold, marching squares (every loop closes), then the fewest lines and arcs
that stay within the tolerance, breaks slid to the best fit. That is the measured drawing; the chosen changes are laid over a copy of it.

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

## First picture from the owner (`in_3408`, a cork gasket, 580 x 290, transparent background, soft shadow)
Run in node, not in a browser. A browser reads transparent pixels as black, which gave 222 lines and 42 arcs (reproduced by laying the
picture on black; the likely cause of "weird", not seen in the owner's browser); the page now lays it on black or white, whichever
contrasts (not run). On white: the 4 holes as equal circles, the bores as arcs, straight sides. Still wrong: each bore is 2 or 3 arcs
(radii up to 7 % apart), the grey side edge and shadow are inside the outline, and the four corners are not alike (one is a tiny chamfer).
A tighter threshold eats the speckled cork; a tighter tolerance breaks the slightly bowed sides into pieces. Also changed: neighbouring arcs
on one circle merge (did not trigger here), near-equal radii are shared, and squaring no longer tilts a line by more than 0.75 of the tolerance.

## Measured first, perfected on request (`in_3411`)
Run in node, **not in a browser**, so the clicking and the buttons are untried. Synthetic plate: "Perfect all" moves it 0.02 mm at most.
Gasket at 100 mm wide: picking each bore (One circle), then both bores and the four corners (Equal radius) and the outline (Smooth join)
gives four like corners and one arc a bore, moving 1.6 mm at most (the two bores measure 17.9 and 19.5 mm, so making them equal is the
large part). "Perfect all" makes each bore one circle and the holes equal but leaves the corners, which measure too unlike (4.7 to 10 mm).

## The simplicity slider (`in_3417`)
Replaces "Perfect all". A change is kept only if the drawing still lies within the setting's distance of the traced edge. Run in node,
**not in a browser**; about 3 to 4 s a setting. Gasket at "designed": four like corners, one circle a bore, equal bores, a straight
bridge, holes in line with equal insets (1.55 mm from the measured drawing at most). Plate at "tidy": 0.03 mm at most. **Plate at
"designed": insets truly 14 and 15 mm are made one (14.49)**, moving 0.73 mm: the setting's price. Not built: rectangle and symmetry.
