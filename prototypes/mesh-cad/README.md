# mesh-cad: the test bed of Mesh to CAD

A prototype (rule 9): nothing here is imported by app code. It imports the engine in `app/src/meshcad/compiler/`.

## What it is meant to learn

Whether the Mesh to CAD engine turns a triangle mesh back into the part it came from, and how much of a scan's noise it takes out, measured on parts whose true shape is known:

- at which level each kind of part comes out (1 exact shapes, 2 partly free outlines, 3 a smooth skin, 4 stays a mesh), on a clean export, with fine grain, and as a scan;
- how far the rebuilt part stands from the TRUE surface (not from the noisy mesh it was given), and whether that is nearer than the mesh itself was (the gain);
- how long it takes on meshes of a scan's size (20,000 to 60,000 triangles).

## What is here

- `corpus.ts`: 48 parts (`CORPUS`) in real sizes, every other one lying crooked in space. Revolves, prisms and lofts have a recipe as their truth and are meshed by the engine's own `tessellate`
  at an STL's coarseness; `mixed` and `free` parts are formulas (signed distances) meshed by surface nets. `fine()` is the true surface results are measured against.
- `noise.ts`: `noisy` (grain and lumps along the normal, on a mesh cut fine enough to carry them), `scanLike` (the mesh as the app's scanner would hand it over: distances on a 1.5 mm grid,
  surface nets, Taubin smoothing, then lumps and grain), `surfaceNets`, `meshOfField`, `refined`, `taubin`, `welded`.
- `stl.ts`: binary STL in and out.
- `bench.ts`: the scoreboard.
- `bench-scans.ts`: the same question on the scanner's real output (the meshes `prototypes/video-cad/rig.py` leaves, each with the true part beside it). It asks as the app does for a scan (the hint `scan`); `--nohint` asks as for any import; `--corpus` puts the
  corpus's scan inputs through with and without the hint, side by side.
- `check-odd.ts`: meshes and knobs the bench does not have (empty, soup, open, inside out, flat, needles, 0.01 mm and 1,000 km parts, far from the origin, NaN, T-junctions, up to 2.8 million
  triangles; every corpus part turned and mirrored; 21 extreme knob sets; every snap turned off in turn) through `convert`, each answer checked: no throw, finite numbers, a valid recipe,
  a closed tessellation, the fit measured again, the time.
- `check-*.ts`: each engine module's own check, by its author (`check-snaps.ts` reads the NUMBERS of a converted recipe against the truth's, with the snaps on and off).
- `check-kit.ts`: the self-check of `kit.ts` and `prepare.ts` (another author's).

## How to run (from the repository's root, Node 22)

    node prototypes/mesh-cad/bench.ts --check                  # the test bed's own checks: closed meshes, volumes against formulas, the scan of a block (about 20 s)
    node prototypes/mesh-cad/bench.ts --self                   # no converter: the truth's own recipe is scored in its place (about a minute)
    node prototypes/mesh-cad/bench.ts                          # every part, every noise, through convert()
    node prototypes/mesh-cad/bench.ts prism --noise=scan       # a name (or a family) and the kinds of noise
    node prototypes/mesh-cad/bench.ts --json=prototypes/mesh-cad/out/run.json
    node prototypes/mesh-cad/bench.ts mug --plans              # under each row every plan of the answer: level, kind, its fit to the GIVEN mesh, snaps on and off, notes
    node prototypes/mesh-cad/bench-scans.ts [folder] [--plans] [--nohint] [--within=1]   # the scanner's meshes: plans offered, the first plan's fit to the scan, plan and scan against the truth
    node prototypes/mesh-cad/bench-scans.ts --corpus           # the corpus's scan inputs with the scan hint beside without
    node prototypes/mesh-cad/check-odd.ts [filter] --each      # odd meshes and knobs, one process per case (about 25 minutes for all 292; --only=name for one)

Noise kinds: `exact` the mesh as tessellated; `fine` grain 0.05 mm; `scan` `scanLike` at voxel 1.5 mm with lumps 0.3 mm and grain 0.1 mm.

Columns: the part, its family, the noise, the triangles given, the level wanted / got, the recipe's kind, the given mesh's own mean distance to the true surface, the result's mean / p95 / worst
distance to it (both ways, mm), the gain (given mean / result mean), the seconds `convert` took and how many snaps are on in the first plan. After the rows: the table by family and noise, and
which kind of recipe was chosen how often in each family. `out/` is not kept in the repository.

When `app/src/meshcad/compiler/convert.ts` cannot be loaded the bench says so and goes on as `--self`: those numbers are then NOT conversions.

## Known limits of the test bed

- A formula part's sharp edges come out cut off by up to a cell (0.5 mm in `fine()`), so its "true surface" is off by that much along edges.
- `scanLike` only looks like the scanner's output (rounded edges, lumps, grain); it is not the scanner.
- Level expectations for the `mixed` parts are guesses.

## Learned

- The test bed itself, 2027-01-01: all 48 meshes closed and outward; `tessellate` holds the true volume to 0.006 % at the default sag; `scanLike` of a 50 mm block with lumps 0.3 and grain 0.1 lies
  0.26 mm (mean) from the truth, 0.8 mm off its edges and 1.2 to 1.4 mm off its corners.

### The converter on the corpus, 2027-01-01, the last run (`node prototypes/mesh-cad/bench.ts --json=prototypes/mesh-cad/out/final2.json`, default knobs, no hint, the first plan of each answer)

Distances are from the result to the TRUE surface, mm. Input and result: averages; worst: the worst case; gain: the middle one of the cases. Seconds: the middle case / the slowest, nothing else
running on the machine. The scans are one throw (voxel 1.5, lumps 0.3, grain 0.1, seed 5).

| family | noise | cases | errors | level ok | input mean | result mean | worst | gain | seconds |
|---|---|---|---|---|---|---|---|---|---|
| revolve | exact | 15 | 0 | 15 | 0.021 | 0.007 | 0.137 | 3.6 | 1.2 / 1.8 |
| revolve | fine | 15 | 0 | 15 | 0.037 | 0.007 | 0.136 | 5.6 | 1.6 / 3.0 |
| revolve | scan | 15 | 0 | 14 | 0.255 | 0.093 | 0.969 | 2.5 | 2.1 / 3.2 |
| prism | exact | 16 | 0 | 16 | 0.002 | 0.001 | 0.053 | 2.4 | 0.6 / 1.1 |
| prism | fine | 16 | 0 | 16 | 0.028 | 0.003 | 0.199 | 19.6 | 1.4 / 4.4 |
| prism | scan | 16 | 0 | 14 | 0.265 | 0.072 | 1.862 | 3.8 | 1.9 / 2.9 |
| loft | exact | 5 | 0 | 5 | 0.024 | 0.011 | 0.149 | 1.8 | 1.3 / 3.0 |
| loft | fine | 5 | 0 | 5 | 0.038 | 0.029 | 0.394 | 1.6 | 1.7 / 2.1 |
| loft | scan | 5 | 0 | 5 | 0.252 | 0.161 | 1.082 | 1.6 | 2.5 / 2.6 |
| mixed | exact | 8 | 0 | 4 | 0.018 | 0.014 | 0.524 | 1.0 | 2.0 / 3.9 |
| mixed | fine | 8 | 0 | 4 | 0.040 | 0.023 | 0.664 | 1.5 | 2.9 / 7.3 |
| mixed | scan | 8 | 0 | 4 | 0.255 | 0.173 | 1.159 | 1.4 | 3.3 / 5.8 |
| free | exact | 4 | 0 | 3 | 0.010 | 0.010 | 0.210 | 1.0 | 1.4 / 1.4 |
| free | fine | 4 | 0 | 3 | 0.030 | 0.026 | 0.283 | 1.3 | 2.1 / 2.7 |
| free | scan | 4 | 0 | 3 | 0.250 | 0.234 | 1.140 | 1.0 | 3.9 / 3.9 |
| all | exact | 48 | 0 | 43 | 0.014 | 0.007 | 0.524 | 2.4 | 1.0 / 3.9 |
| all | fine | 48 | 0 | 43 | 0.034 | 0.012 | 0.664 | 5.6 | 1.8 / 7.3 |
| all | scan | 48 | 0 | 40 | 0.257 | 0.118 | 1.862 | 2.4 | 2.2 / 5.8 |

Kinds chosen: every turned part a revolve, every pulled part a prism, every loft a loft, under all three noises. Mixed: prism 2 to 3, exact faces 1, skin 2 to 3, mesh 2. Free: skin 2, mesh 2. No
builder threw. The twelve scans of 41,000 to 71,000 triangles took 1.3 to 2.8 s.

Against the table before the hardening (`out/final.json`, the same day): level, kind, result mean and the count of snaps are the same on 144 of 144 rows. Only times moved: three-arms 2.7 to 1.0 s
(clean) and 5.5 to 2.7 s (grain), the figure 5.2 to 1.4 s and 5.6 to 2.1 s (the budget on reading loose faces, `primitives.ts` `FEW`); all 144 together 269 to 260 s. Still over 3 s: filleted-block
7.3 (grain), 5.8 (scan), 3.9 (clean); mug 5.3, 4.5, 3.1; t-profile with grain 4.4; three-arms and the figure as scans 3.9; knurled-cap 3.8 and 3.3; cross-hole-bracket as a scan 3.7.

With the scan hint on the corpus's scans (`bench-scans.ts --corpus`): one row of 48 changes, filleted-block from a skin (0.190) to a prism of lines and arcs (0.195; level 1, as wanted): level right on
41 for 40, result mean 0.118 both ways, the slowest 4.7 s for 5.9.

### The converter on the scanner's real meshes, 2027-01-01, the last run (`node prototypes/mesh-cad/bench-scans.ts --plans`: default knobs and the hint `scan`, as the app asks for a scan)

The twelve meshes the scan pipeline made of rendered videos (`prototypes/video-cad/rig.py`), each laid on its true part by the two box middles (no fitting). Mean / p95, mm. `within` is what
plans were judged with: with the hint at least 0.75 of a triangle's side (`knobs.ts` `SCAN`), about 1 mm here, for the 0.08 to 0.16 the roughness alone gives. The fit is the first plan's to the
scan (share: of the scan within `within`).

| part | triangles | within | plans offered, in order | first plan | fit to the scan: mean / p95 / share | plan to truth | truth to plan | scan to truth | truth to scan | gain | s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| block | 20536 | 1.02 | 3 loft, 4 mesh | 3 loft | 0.06 / 0.21 / 1.00 | 1.68 / 3.62 | 1.66 / 3.56 | 1.65 / 3.56 | 1.66 / 3.54 | 0.99 | 2.6 |
| bottle | 24756 | 1.02 | 1 revolve, 3 loft, 4 mesh | 1 revolve | 0.23 / 0.58 / 1.00 | 1.16 / 2.17 | 1.51 / 4.71 | 1.13 / 2.12 | 1.50 / 4.81 | 0.99 | 2.4 |
| bowl | 34424 | 0.94 | 4 mesh | 4 mesh | - | 4.27 / 18.20 | 2.81 / 6.40 | 4.27 / 18.20 | 2.81 / 6.40 | 1.00 | 1.9 |
| bracket | 21740 | 1.00 | 3 loft, 4 mesh | 3 loft | 0.13 / 0.43 / 1.00 | 4.59 / 15.39 | 4.01 / 11.44 | 4.65 / 15.43 | 3.99 / 11.43 | 1.00 | 1.4 |
| figure | 14640 | 0.98 | 4 mesh | 4 mesh | - | 1.02 / 2.28 | 1.08 / 2.77 | 1.02 / 2.28 | 1.08 / 2.77 | 1.00 | 1.5 |
| knob | 10996 | 0.97 | 4 mesh | 4 mesh | - | 1.79 / 5.75 | 2.21 / 5.98 | 1.79 / 5.75 | 2.21 / 5.98 | 1.00 | 1.8 |
| mug | 40080 | 1.03 | 4 mesh | 4 mesh | - | 2.50 / 11.12 | 3.43 / 8.73 | 2.50 / 11.12 | 3.43 / 8.73 | 1.00 | 2.1 |
| nut | 12488 | 0.97 | 1 prism, 4 mesh | 1 prism | 0.48 / 2.17 / 0.87 | 1.87 / 7.15 | 2.03 / 7.79 | 1.84 / 8.46 | 1.91 / 7.93 | 0.96 | 1.6 |
| pebble | 16048 | 0.98 | 3 loft, 4 mesh | 3 loft | 0.03 / 0.09 / 1.00 | 1.39 / 4.62 | 1.44 / 5.20 | 1.38 / 4.65 | 1.44 / 5.20 | 1.00 | 1.7 |
| plate | 14280 | 0.97 | 1 prism, 4 mesh | 1 prism | 0.56 / 2.04 / 0.83 | 2.60 / 5.40 | 2.92 / 9.62 | 2.51 / 5.39 | 2.96 / 9.98 | 0.99 | 0.9 |
| shaft | 12652 | 1.01 | 1 revolve, 3 loft, 4 mesh | 1 revolve | 0.19 / 0.47 / 1.00 | 1.11 / 2.76 | 1.29 / 3.88 | 1.09 / 2.75 | 1.26 / 3.72 | 0.98 | 1.9 |
| tee | 20588 | 1.01 | 3 loft, 4 mesh | 3 loft | 0.16 / 0.63 / 0.99 | 4.90 / 15.10 | 5.14 / 15.53 | 4.93 / 15.29 | 5.12 / 15.33 | 1.00 | 2.2 |

No error. A CAD recipe first on 8 of 12: shaft and bottle a revolve, nut and plate a prism, block, bracket, tee and pebble a skin; bowl, figure, knob and mug stay a mesh. 0.9 to 2.6 s.
**No plan is nearer to the true part than the scan itself** (gain 0.96 to 1.00): the hint buys a drawn part a person can edit, not a truer one. The nut's prism is the furthest off (1.95 mm
both ways for the scan's 1.87; it stands 0.48 mean and 2.17 p95 from the scan, 0.87 of the scan within `within`). For the bottle the skin listed second is nearer than the revolve listed first
(1.31 for 1.34).

Without the hint (`--nohint`, as for any import that is not the scanner's): the plans are the ones of the table before the hardening on all 12 (a skin first on 4: block, bottle, pebble, shaft;
the mesh kept on 8; the revolves of shaft and bottle listed last), in 1.5 to 3.7 s for 2.1 to 13.2 s then.

### What was hardened, 2027-01-01 (each claim run again at the end)

- **Time on real scans: 2.1 to 13.2 s before, 0.9 to 2.6 s now with the hint, 1.5 to 3.7 s without.** `primitives.ts` `segment` stops reading loose faces by a budget counted in seeds tried
  (`FEW`: after 12, 24 and 48 seeds the faces taken must hold 0.7, 0.8 and 0.88 of the mesh); a person asking for level 1 gets the full read.
- **Odd meshes and knobs** (`check-odd.ts --each`, 292 cases): 276 ok, 15 to read, 1 over its time at the last whole run (the mug of 99,000 rough triangles, 10.4 s; 8.4 s after the fix to
  `surfaces.ts` below). Before the hardening 18 failed: a needle box took 114 s, a `within` of 100 gave holes outside their plate and outlines crossing themselves (`tessellate.ts` `faultOf`
  now refuses such a recipe in every builder and in `perfect`), a part of 1,000 km took 14 s, a mesh with T-junctions fell into its faces, two snaps shared an id, a snap turned off came back
  under its neighbour's id.
- **Found and mended in the last run:**
  - **Knobs that are no finite number** are read as left to the mesh, and no distance asked is more than the part's size (`knobs.ts`; a `within` of Infinity kept `surfaces.ts` busy beyond
    two minutes on the mug and a scanned bracket). 5 cases failed, 0 now.
  - **The default `within` and `detail` had absolute floors** (0.02 and 0.05 mm) that are larger than a small part: capped at a hundredth and a two-hundredth of the size, `within` also at a
    tenth of the part's mean thickness (twice volume over area). Parts of 0.5 and 0.01 mm: what the part gives at its own size comes first on 12 of 12 (before: on 3 of 12; a plate came
    without its holes, a stepped shaft and a cylinder as prisms, a mug as a revolve, four were left a mesh or loose faces). No corpus part is small or thin enough to be touched (the bench is the same on 144 rows). `convert.ts` `judge` tessellates no coarser than 0.0005 of the size.
  - **A corner that is no number and that no triangle names** no longer refuses the whole mesh (`convert.ts` `sound`).
  - **The same mesh took four times as long late in a long-lived thread:** the mug with grain 5.3 s alone and 20.0 s as the 110th conversion of one process (three runs, the same to a tenth),
    after fifteen scanned turned parts. `surfaces.ts` `ensure` looks for a corner already there through the shared vector helpers, which the engine stops compiling well once other builders
    have called them with other kinds of arrays. Written out in place: 6.0 s straight after the same fifteen, 5.3 s in the bench again. Other hot rows may have the same weakness; none showed in the bench.
- **The app side** (`check-history.ts`, all ok: 21 corpus parts through import, `convert`, the first plan and the kernel, volume within 0.13 % of the recipe's; 6 cases of a part moved, turned
  and scaled after its import): a skin is lofted with degree 2 (a bottle came out 121 % too large), the CAD part is made where the body stands.

### What works

- **Clean and grainy meshes of turned and pulled parts** come back as what they were: result mean 0.001 to 0.007 mm by family, the level right on 62 of 62; the builders alone give the truth's
  own sides on every clean mesh and on 34 of 36 with grain (`check-prism.ts`, `check-revolve.ts`).
- **Scans of them (as `scanLike` makes them)** come back as the right kind on 31 of 31, with the right count of lines and arcs on 14 of 16 pulled and 16 of 20 turned parts (builders alone), the
  level right on 28 of 31, at about a third of the scan's distance from the truth on the average (0.27 and 0.36). Where every size is a round number and the snaps agree, the true part comes back:
  cylinder 0.243 to 0.004, washer 0.276 to 0.001, t-profile, c-channel and l-bracket to 0.000, milled-flat 0.249 to 0.006, cone-frustum 0.237 to 0.010.
- **Snaps read against the mesh** (`check-snaps.ts`, through `convert`): on the pulled scans 205 of 310 numbers end nearer the truth and 17 further (mean angle error 1.37 to 0.30 degrees, size
  0.262 to 0.063 mm); on the turned scans 102 of 125 nearer, 8 further.
- **Skins of scans** are nearer the truth than the scan where the part has a symmetry to average over (pebble 1.5, twisted-handle 1.8, soap 1.6, square-to-round 1.7).
- **Refusals:** the mug stays a mesh (its handle), three-arms and the figure stay a mesh, ball-and-rod stays a mesh on purpose (`SEWN`); every builder's own refusal set holds
  (`check-revolve.ts` 76 of 76, `check-prism.ts` 10 parts under three noises).
- **The real scans are answered in under 3 s and as what they are on 8 of 12** with the hint; nothing offered first stands more than a twentieth further from the true part than the scan.
- **Odd input:** flipped winding, triangle soup, degenerate triangles, 2 and 50 pieces, a hollow ball, offsets of 1e5 and 1e7, sizes from 0.01 mm to 1,000 km, knobs of 0, 1e-9, 1e6, NaN and
  Infinity, 300,000 to 2.8 million triangles (7 to 22 s): no throw, no number that is none, no recipe that cannot be drawn. A part turned or mirrored keeps its level, kind and fit on 46 of 48
  (bottle one way level 1 for 2; milled-flat mean 0.027 as it is, 0.058 turned).
- **Every `check-*.ts` ran through** on the final code, with the tables of kit, outline, global (0 wrong), primitives, prism, revolve, loft, perfect (0 thrown, 0 unsound, 0 over the drift limit)
  and snaps the same line for line as before the hardening but for times; surfaces the same but knurled-cap with grain (no recipe either way); `tsc` is clean.

### What fails, and why

- **The real scanner's meshes gain nothing in truth (12 of 12).** They stand 1 to 5 mm from the part (swollen walls, filled inner corners, no holes, tops cut flat). The hint lets a turned or
  pulled part be the answer; its sizes are the swollen skin's. The converter's corpus scans (`scanLike`: lumps 0.3 mm about the TRUE part) are a far kinder input than the scanner's; the scan
  table above, not the corpus table, is what a person with a phone gets today.
- **The knob and the block of the real scans get no drawn part.** `revolve.ts` `turnedOf` returns nothing for the knob at any `within`. The block's prism passes only when judged at a whole
  triangle side, and then stands a fifth further from the true part than the scan (2.0 for 1.65 mm).
- **What a scan is, is told by the caller** (`isScan`: a mesh body named `scan.stl`, or `params.scan`). A scan renamed on import is judged as any import (the old table: the mesh kept on 8 of
  12); a person's own clean file called `scan.stl` is judged a millimetre loose. The mesh alone does not tell: the rule that finds 12 of 12 real scans also finds 12 of 12 clean formula meshes.
- **The budget on loose faces (`FEW`) rests on 12 scanner skins and about 15 readable parts,** with about 0.1 of room either side. A part of more than 24 equal faces that is neither turned nor
  pulled would be refused by it (level 1 asked by the person reads it through).
- **Time on the corpus is not better where loose faces are read and refused:** filleted-block 7.3 s, mug 5.3 s (cone and ring fits from nothing are half of it), and the mug of 99,000 rough
  triangles 8.4 s.
- **The scan numbers are one throw of the dice.** Builder plus snaps on the same parts with other lumps (result mean to the truth, turned / pulled): seed 5 0.093 / 0.072; seed 11 0.110 /
  0.094; seed 23 at voxel 2.0 0.204 / 0.131. Lumps (0.3 mm high, 15 mm wide) shift a whole small face and the axis found (up to 0.5 mm and 0.9 degrees); the shape then comes back exact but
  beside where the true part lies, and rounding its place to the step is a bet. The rule that keeps the roomy snap pass (`convert.ts` `tried`) is such a bet too: it gains 0.21 mm
  summed over 31 parts on seed 5, loses 0.01 on seed 11 and gains 0.12 on seed 23.
- **Scans, gain under 2 (21 of 48):** knob 1.7, sphere-on-stem 1.3, goblet 1.7, round-pin 1.6 (axis and short steps under the scanner's rounding), gear 1.4, plus 1.7 (walls leaned by lumps),
  every skin (1.0 to 1.8; rock 1.0: no symmetry to average over), and the mixed parts.
- **Scans, the level (3 of 31 wrong):** goblet as lines and arcs (1 for 2), free-outline as lines and arcs (1 for 2), gear with a curve side (2 for 1: 11 lines and a curve for 48 lines; teeth
  of 3 mm at a 1.5 mm voxel have no straight flank left).
- **Fillets the size of the scanner's rounding are made sharp** (filleted-shaft r1 and r1.5; on a rough mesh perfecting also takes out arcs of up to twice the rounding): a meant round of that
  size cannot be told from the scanner's. The snap is listed and can be turned off.
- **Coarser and smaller scans lose the structure:** at voxel 2.5 the turned parts' sides are right on 8 of 20, thin walls fall under the turned-share gate; parts of 27 mm at voxel 1.5 (x0.3)
  are refused or read sideways by the prism builder on 10 of 16.
- **ball-and-rod stays a mesh (level 4 for 1) on purpose,** elbow and filleted-block come as a skin (3 for 1): Repair mesh's builder does not sew a ball or a bent pipe, and `surfaces.ts` cannot
  close a part with fillets. On clean meshes those skins stand further from the truth than the mesh given (elbow 0.021 for 0.015, with grain 0.041 for 0.034; filleted-block 0.007 for 0.006).
- **banana comes as a skin (level 3; the corpus guessed 4)** with gain 0.7 on the clean mesh (0.010 for 0.006) and 1.3 on the others. knurled-cap comes as a skin on the clean mesh and as a prism of
  lines and arcs (1 for 2) with grain and as a scan, gain 0.9 to 1.3.
- **Gain under 1 on clean input** beyond those: square-to-round 0.8 (0.007 for 0.005: the skin's curves against a 32-sided input).
- **Open meshes:** one whose gaps are T-junctions (corners in the middle of a neighbour's side) is now converted, with `open-mesh`. A cylinder or a box with a face taken away, a flat sheet, a
  spring, a folded cylinder: the mesh alone. Two cubes sharing a face: the mesh alone.
- **A mesh of several pieces: only the largest is converted,** and Make CAD puts the whole import away for it. The window says so; nothing prevents it.
- **A plate 1000 x 1000 x 1 comes as a skin:** the prism builder refuses it (its heaps of heights are 0.001 of the size wide, more than the plate is thick).
- **The size of a part turns with it** (`Prepared.size` is the box's diagonal along the world's axes: a cylinder reads 58 as it is and 78 turned), and the default `within` follows.
- **Snaps hang together:** turning off a `parallel` or `square` also takes the `round-number` that stood on it; on a scanned bracket turning off a `straight` renumbers the sides, so the ids
  of 11 of 19 other snaps change.
- **A skin's end caps have triangles without area** where section points lie on a straight side (9 on a brick's skin); the tessellation is closed, the fit is not touched.
- **In the app:** the kernel takes 3 to 10 s for a skin after Make CAD is pressed; free curves export as many faces (a scanned gear 101); a step that names the body after it was placed
  refuses Make CAD (undo first); the translations of the 38 new sentences are unreviewed; nothing of the window was run in a browser in the hardening.
- **Time beyond scan size:** loft 2.0 to 3.9 s at 200,000 to 420,000 triangles, revolve 1.5 to 2.1 s at 200,000 to 300,000; 300,000 to 2.8 million triangles through `convert` 7 to 22 s.

### What was not tried

- **A measure of how far a smooth scan can be trusted, read off the mesh.** The hint is the caller's word; `SCAN` (0.75, 1.5 and 0.25 of a triangle's side) was set on the twelve scans it is
  measured on.
- **Undoing the scanner's known faults** (walls 2 to 3.5 mm out from the carving vote, flat-cut tops, filled corners) before or inside the converter, or feeding the converter the outlines
  the scanner sees rather than its mesh. This, not the converter, is where the truth of a scanned part is lost.
- **A real phone video.** The scanner's meshes here come from rendered videos, one run per part.
- **A pattern of outline sides round an axis** (a gear's teeth as one tooth twelve times): patterns exist for holes only.
- **Telling a meant free curve from waves on a scan** (vase, goblet, free-outline), and a true fillet from the scanner's rounding, by anything but size.
- **Asking for loose exact faces only after the first plans are shown,** and a cheaper first cone and ring fit (halving their points saved 12 % and broke two cases of `check-primitives.ts`).
- **A long-lived thread on other inputs:** the slowdown found was one row of one function; the order of the bench is the only order tried.
- **The rule for the roomy snap pass on more than three throws**, per kind of snap rather than all or nothing, and other seeds through the whole `convert`.
- **Scans of several pieces, and open scans.**
- **Whole-converter runs at other voxel sizes and scales** (only the builders' own checks and the odd cases went there).
- **The window in a browser with a real thread**, and a whole-model move made while other bodies exist.
