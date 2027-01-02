# Track "edges": can depth give the outlines too? (2027-01-02, `in_4271`)

Meant to learn: the scan uses the depth model only for a first outline, then carves from picture-edge outlines and
drops the depth. Would depth-guided outlines plus depth shaping give better parts?

Six dense phone renders through the app's scan steps (`pipe.py`; sheet given as A4, because its sheet measure reads
the bench lens 4% short). Found cameras, lens and outlines; truth only for scoring. Volume overlap, 1 = exact.

| part | today's scan | + depth shaping | + depth outlines and shaping |
|---|---|---|---|
| L bracket, plain | 0.44 | 0.70 | **0.83** |
| L bracket, textured | 0.43 | 0.62 | **0.69** |
| box with pockets, textured | 0.69 | 0.61 | **0.77** |
| block, plain | 0.84 | **0.93** | 0.90 |
| cup, plain | 0.24 | **0.65** | 0.57 |
| mug, textured | 0.26 | **0.53** | 0.49 |

"+ depth" columns: strict carve (no view may disagree), then `methods/mono` unchanged (its bold setting).
"Depth outlines": the scanner's own `depthcut.py` on all 72 frames, then GrabCut within 7 px of that outline
(`edges.py`, `depth_then_picture_edge`).

Outlines alone, mean overlap of the 72 outlines with truth (today's, depth-guided): bracket plain 0.937, 0.965;
bracket textured 0.919, 0.959; pocket box 0.952, 0.968; block 0.964, 0.967; cup 0.980, 0.973; mug 0.970, 0.960.

- Depth-guided outlines help where today's spill or bridge a corner (bracket, pocket box). On the round thin-walled
  cup and mug, and a little on the block, the finished model is worse, though the block's outlines are no worse on
  average: a strict carve is cut by any one bad view, so the average does not settle it.
- No rule yet for choosing between the two per part. Not tried: a carve that lets a few views disagree before mono.
- Depth shaping lowers the pocket box with today's outlines (0.61): it digs the pocket (recall 0.96) and too much
  else (false carve 0.37).
- The surfaces are rough; none of these is a clean CAD part.
- A first copy of the depth outline rule written here was wrong (it scored 0.67 to 0.86) and was replaced by a call
  to `depthcut.py`; nothing above comes from it.
- Renders only, one run each, no real video. The depth model was trained on photographs.

Run: `pipe.py SHAPE__LOOK`, `edges.py CASE`, `full.py CASE`, `picture.py` (`pictures/finished.jpg`), with
`SCAN_DEPTH_DATA` set. Needs the packages of `prototypes/scan-fresh/fit` plus openvino.

`real_scan.py SCAN_FOLDER OUT_FOLDER` runs one real scan (its two videos) three ways and draws them side by side. No truth, no score.
Tried on one rendered video only.
