# Scan bench: how well Scan to Sketch's part outline matches the part

Meant to learn: how far the traced outline is from the true one, on many parts and photo conditions, so changes to
`app/src/scan2d/compiler/` can be compared (`dec_scan_part`, `in_4103`). Pictures and results go outside the repository
(`SCAN_BENCH`, default `/tmp/scan-bench`). Needs Python with numpy, scipy, pillow, opencv and ezdxf, and Node 22.

- `python3 bench.py tag=NAME`: 14 drawn parts photographed (synthetically) in 11 conditions. `cmp.py A B` lists cases that changed.
- `python3 dxf.py NAME --build`: the same from 80 real laser-cutting drawings. Download Zenodo record 10991360 into `$SCAN_BENCH/dl/dxf80`
  (CC BY 4.0, Greta Tjaden; not copied here).
- `stray.py BASE`: the worst distance of each drawn piece from the traced edge. Averages hide overshoots; look at this and at pictures.
- `trace.ts`, `sketch.ts`: run the app's own trace, and its own sketch making, on prepared pictures.

## Learned (2026-12-31)

Sizes are of the part's size; "loops right" is pictures with every hole and no false one.

| | mean error | 99.5th percentile | loops right |
|---|---|---|---|
| drawn parts, before | 0.54% (median of means) | 2.87% | 130 of 154 |
| drawn parts, after | 0.06% | 0.23% | 135 of 154 |
| DXF drawings, after | 0.07% | 0.42% | 138 of 158 |

Not solved: a grey metal part on a grey surface (about 5%; the screen now warns); tilt on a part with fewer than two round
holes (1 to 3% at 15 to 28 degrees); very small holes. The scores are from synthetic photos; nothing was compared with caliper
sizes.

Real photos, judged by eye (no true outline): CC0 sword guards from the Cleveland Museum of Art found a failure the synthetic
set did not (a dark sweep backdrop). **Test on real pictures after any change to the mask**, and keep some unseen for a last look.

**Sheet of paper** (`sheet.py`): parts of known size on an A4 or Letter sheet on a table, seen at a slant; measures whether the
sheet is found, the error of the size and of the shape. First results: 98 of 98 found, size 0.06% median and 1.6% worst, shape
0.04%. A speckled table hides the paper's edge until the photo is looked at smaller. A rounded or odd-proportioned plate without
paper was at first taken for a sheet: three sharp corners and roughly the right proportions are asked for.
