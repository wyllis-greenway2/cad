# carved-box (THROWAWAY prototype)

A carved face on an exact box (`q_organic_shapes`). Decides nothing; never import it from production code (CLAUDE.md rule 9).

**Meant to learn:** can the app's kernel (OCCT) and a mesh side (`manifold-3d`) work from one recipe, with the mesh made from the exact
body and nothing going back: what pulling a neighbour side, pulling the carved side and cutting a hole do to the carving.

## Run
`npm install` here (the app's `node_modules` must be there too), then `node run.mjs`: prints each case, writes `out/*.stl` and `out/cases.png`
(`cases.png` here is a kept copy).

## What it learned (2026-12-25; a 60 x 30 x 40 mm box, flutes 3 mm deep with an uneven ripple, one face)
**Held.**
- Every case came out closed, in one piece, with no loose slivers. Volume is within 8 mm3 of 67,000 of a separate working-out.
- **Pull a plain side in:** the carving is cut off at the new edge. **Pull the carved side in:** the carving comes with it (same carved area).
- **Flutes run off the top and bottom**, and those faces get the scalloped outline, because the carving is a solid taken from the whole body.
- **A hole** made by the kernel cuts into the carving, keeps its depth from the plain face, and moves with that face.
- **A rounded edge** made first, then carved: the flutes run over the round.
- Triangles remember their face through the cuts.

**Needs a rule.**
- **What a pattern is held to.** Held to the face's edge or fixed in space give different results when the other side is pulled (3a, 3b).
  Respacing to whole flutes (3c) is a third. Each carving step needs this as a setting.
- **Flush surfaces.** With the cutting solid lying exactly on the face where nothing is carved, the result is closed, but about 24 mm2 of
  plain strip was labelled "carving". Standing it off by 0.001 mm mends the labels.
- **Too small a face** has to be noticed by the step itself (case 8); the mesh cut would not complain.

**Speed** (one 60 x 40 mm face, one run in the cloud container): grid 0.5 mm 20,000 triangles 60 ms; 0.3 mm 55,000, 200 ms; 0.2 mm
121,000, 600 ms; 0.1 mm 480,000, 2.2 s. The kernel's part is under 40 ms. A larger or finer face will need a coarse preview while dragging.

**Not tried.** The app's own face names (here a side is known by where it lies, which is the hard part left out); a carving on a curved
face; a picture or brush strokes; a carved face that a later step splits or removes; cutting with the part splitter; the screen and
picking; STEP (it would hold the plain box only); printing a result.

## Face naming (`node naming.mjs`, 2026-12-25)
**Meant to learn:** can a carving step keep hold of its face, with the app's own kernel and lasting names, while the model changes?

**Held.** The face was found by name after: a taller body, sides moved in the sketch, the face itself pushed in, a new sketch line,
a move, turns about three axes, a rounded neighbouring edge and a notch. A redrawn front line gives "not found", not another face.

**What a carving step has to store: two faces.** The carved one, and a neighbour the pattern is counted from. That stayed put in every
case where the pattern was checked. Taking the direction from the world (as a sketch plane does) went wrong on a turn about the face's
own direction and after the neighbouring edge was rounded. Taking it from the shared edge was lost when that edge was rounded.

**A face cut in two:** the second piece has a new name (`x_cut:0`). The app's record of which face was divided finds both.

## The two gaps that showed, closed here (`node gaps.mjs`; `faces.mjs` holds what both scripts share)
- **Raised wall.** The carving shape now runs past an edge only where the body falls away, and stops where it rises. With a full wall
  and with a part half as tall, nothing is taken from beyond; a plain block comes out as before. (Before: 481 mm3 taken from a wall.)
- **Part splitter.** Linking the splitter's pieces back to the carved face would **not** be enough: on a 12 mm plate the app's dowel holes,
  placed without knowing of the carving, ran 50 mm3 into it. Cutting the carved mesh and placing the dowels in what is left gives two
  closed pieces with no hole in the carved region. The price: the splitter's rules exist a second time, for meshes. Here only one
  straight cut, with a simpler search for dowel places than the app's; no pie slices, spread, pins or notes.

**Still open.** The 3 mm the carving runs past an open edge could reach another part of the body standing closer than that. A dowel
is checked against the carved body with the app's own wall (1.5 mm), not tried in a print.

**Not tried.** The same through the app's history and screen (the kernel was called with a graph); deleting the neighbour face; a face
that is merged into another; a carved face made by a loft, sweep or import; a curved face.
