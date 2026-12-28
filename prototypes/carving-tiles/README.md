# Pilot catalog tiles (throwaway, `q_carving_catalog`, `in_3915`)

**Meant to learn:** can we get relief tiles that repeat and carve well, computed and from photos?

Run from this folder: `python3 computed.py <outdir>`;
`python3 phototile.py photo ../../app/src/scan3d/model/depth-anything-v2-small.onnx <outdir> name mode x0 y0 x1 y1 [pmin pmax]`.
Needs numpy, Pillow, onnxruntime. The four PNGs here are the computed tiles (16-bit height, white = high, one repeat).
The six photo tiles were made from the pictures sent with `in_3914`, which are not ours: neither they nor their tiles are kept.

**Learned** (seen only as shaded pictures made by these scripts; not loaded into the app, not carved, no person's judgement yet):
- Computed tiles (flutes, dentil, guilloche, egg and dart) join exactly and are crisp. Egg and dart is plainer than a carved one.
- Photo, cut one repeat and fade its ends: the step at the join fell from 17 to 36 times a usual step to about 1. Good on the
  palmette frieze (four units in the photo). Flatter than the carving: the palmette leaves' ribs are shallow.
- The acanthus photo holds no second repeat (agreement 0.04): the tile joins, but it is one scroll repeated, not the carver's run.
- A carving that runs up and down must be read by the depth model upright and turned afterwards; turned first, the vine was faint.
- Forcing symmetry hurts: one quarter of the rosette mirrored broke the middle flower (quarters differ 16% of depth). The mirrored
  scroll panel was fair (halves differ 7%) with a crease down the middle.
- Small or soft photos (the 246 px wide vine) give soft reliefs.

**Not done:** pictures with a licence to ship (the museum sites were blocked, Wikimedia Commons answered "too many requests");
corners; loading into the app; a mesh or a cut.
