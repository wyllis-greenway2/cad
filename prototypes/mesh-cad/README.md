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
- `bench-scans.ts`: the same question on the scanner's real output (the meshes `prototypes/video-cad/rig.py` leaves, each with the true part beside it).
- `check-*.ts`: each engine module's own check, by its author (`check-snaps.ts` reads the NUMBERS of a converted recipe against the truth's, with the snaps on and off).
- `check-kit.ts`: the self-check of `kit.ts` and `prepare.ts` (another author's).

## How to run (from the repository's root, Node 22)

    node prototypes/mesh-cad/bench.ts --check                  # the test bed's own checks: closed meshes, volumes against formulas, the scan of a block (about 20 s)
    node prototypes/mesh-cad/bench.ts --self                   # no converter: the truth's own recipe is scored in its place (about a minute)
    node prototypes/mesh-cad/bench.ts                          # every part, every noise, through convert()
    node prototypes/mesh-cad/bench.ts prism --noise=scan       # a name (or a family) and the kinds of noise
    node prototypes/mesh-cad/bench.ts --json=prototypes/mesh-cad/out/run.json
    node prototypes/mesh-cad/bench.ts mug --plans              # under each row every plan of the answer: level, kind, its fit to the GIVEN mesh, snaps on and off, notes
    node prototypes/mesh-cad/bench-scans.ts [folder] [--plans] [--within=1]   # the scanner's meshes: plans offered, the first plan's fit to the scan, plan and scan against the truth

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

### The converter on the corpus, 2027-01-01 (`node prototypes/mesh-cad/bench.ts --json=prototypes/mesh-cad/out/final.json`, default knobs, the first plan of each answer)

Distances are from the result to the TRUE surface, mm. Input and result: averages; worst: the worst case; gain: the middle one of the cases. Seconds: the middle case / the slowest, nothing else
running on the machine. The scans are one throw (voxel 1.5, lumps 0.3, grain 0.1, seed 5).

| family | noise | cases | errors | level ok | input mean | result mean | worst | gain | seconds |
|---|---|---|---|---|---|---|---|---|---|
| revolve | exact | 15 | 0 | 15 | 0.021 | 0.007 | 0.137 | 3.6 | 1.2 / 1.7 |
| revolve | fine | 15 | 0 | 15 | 0.037 | 0.007 | 0.136 | 5.6 | 1.6 / 2.8 |
| revolve | scan | 15 | 0 | 14 | 0.255 | 0.093 | 0.969 | 2.5 | 2.0 / 3.0 |
| prism | exact | 16 | 0 | 16 | 0.002 | 0.001 | 0.053 | 2.4 | 0.6 / 1.0 |
| prism | fine | 16 | 0 | 16 | 0.028 | 0.003 | 0.199 | 19.6 | 1.4 / 4.2 |
| prism | scan | 16 | 0 | 14 | 0.265 | 0.072 | 1.862 | 3.8 | 1.8 / 2.8 |
| loft | exact | 5 | 0 | 5 | 0.024 | 0.011 | 0.149 | 1.8 | 1.3 / 3.0 |
| loft | fine | 5 | 0 | 5 | 0.038 | 0.029 | 0.394 | 1.6 | 1.7 / 2.2 |
| loft | scan | 5 | 0 | 5 | 0.252 | 0.161 | 1.082 | 1.6 | 2.6 / 2.6 |
| mixed | exact | 8 | 0 | 4 | 0.018 | 0.014 | 0.524 | 1.0 | 2.1 / 4.5 |
| mixed | fine | 8 | 0 | 4 | 0.040 | 0.023 | 0.664 | 1.5 | 3.0 / 7.2 |
| mixed | scan | 8 | 0 | 4 | 0.255 | 0.173 | 1.159 | 1.4 | 3.3 / 5.8 |
| free | exact | 4 | 0 | 3 | 0.010 | 0.010 | 0.210 | 1.0 | 2.7 / 5.2 |
| free | fine | 4 | 0 | 3 | 0.030 | 0.026 | 0.283 | 1.3 | 5.5 / 5.6 |
| free | scan | 4 | 0 | 3 | 0.250 | 0.234 | 1.140 | 1.0 | 3.6 / 3.9 |
| all | exact | 48 | 0 | 43 | 0.014 | 0.007 | 0.524 | 2.4 | 1.0 / 5.2 |
| all | fine | 48 | 0 | 43 | 0.034 | 0.012 | 0.664 | 5.6 | 1.7 / 7.2 |
| all | scan | 48 | 0 | 40 | 0.257 | 0.118 | 1.862 | 2.4 | 2.1 / 5.8 |

Kinds chosen: every turned part a revolve, every pulled part a prism, every loft a loft, under all three noises. Mixed: prism 2 to 3, exact faces 1, skin 2 to 3, mesh 2. Free: skin 2, mesh 2. No
builder threw. The twelve scans of 41,000 to 71,000 triangles took 1.3 to 2.8 s.

Against the morning's table (before the four builders were worked over): scans, result mean 0.146 to 0.118 and the level right on 40 for 35; clean meshes, the level right on 43 for 41. Scan
rows that got worse by more than 0.01: knob 0.115 to 0.144, vase 0.102 to 0.123 (its level is now right), goblet 0.113 to 0.159, boss-plate 0.040 to 0.057; clean: elbow with grain 0.028 to 0.041.

### The converter on the scanner's real meshes, 2027-01-01 (`node prototypes/mesh-cad/bench-scans.ts --plans`, default knobs)

The twelve meshes the scan pipeline made of rendered videos (`prototypes/video-cad/rig.py`), each laid on its true part by the two box middles (no fitting). Mean / p95, mm. `within` is what
the converter read off the mesh; the fit is the first plan's to the scan (share: of the scan within `within`).

| part | triangles | within | plans offered, in order | first plan | fit to the scan: mean / p95 / share | plan to truth | truth to plan | scan to truth | truth to scan | gain | s |
|---|---|---|---|---|---|---|---|---|---|---|---|
| block | 20536 | 0.11 | 3 loft, 4 mesh | 3 loft | 0.06 / 0.20 / 0.82 | 1.68 / 3.62 | 1.66 / 3.56 | 1.65 / 3.56 | 1.66 / 3.54 | 0.99 | 8.1 |
| bottle | 24756 | 0.13 | 3 loft, 4 mesh, 1 revolve | 3 loft | 0.05 / 0.14 / 0.93 | 1.12 / 2.09 | 1.50 / 4.81 | 1.13 / 2.12 | 1.50 / 4.81 | 1.01 | 2.1 |
| bowl | 34424 | 0.14 | 4 mesh | 4 mesh | - | 4.27 / 18.20 | 2.81 / 6.40 | 4.27 / 18.20 | 2.81 / 6.40 | 1.00 | 10.8 |
| bracket | 21740 | 0.12 | 4 mesh, 3 loft | 4 mesh | - | 4.65 / 15.43 | 3.99 / 11.43 | 4.65 / 15.43 | 3.99 / 11.43 | 1.00 | 13.2 |
| figure | 14640 | 0.12 | 4 mesh | 4 mesh | - | 1.02 / 2.28 | 1.08 / 2.77 | 1.02 / 2.28 | 1.08 / 2.77 | 1.00 | 6.9 |
| knob | 10996 | 0.08 | 4 mesh | 4 mesh | - | 1.79 / 5.75 | 2.21 / 5.98 | 1.79 / 5.75 | 2.21 / 5.98 | 1.00 | 5.1 |
| mug | 40080 | 0.16 | 4 mesh | 4 mesh | - | 2.50 / 11.12 | 3.43 / 8.73 | 2.50 / 11.12 | 3.43 / 8.73 | 1.00 | 10.4 |
| nut | 12488 | 0.08 | 4 mesh | 4 mesh | - | 1.84 / 8.46 | 1.91 / 7.93 | 1.84 / 8.46 | 1.91 / 7.93 | 1.00 | 5.0 |
| pebble | 16048 | 0.11 | 3 loft, 4 mesh | 3 loft | 0.03 / 0.09 / 0.98 | 1.39 / 4.62 | 1.44 / 5.20 | 1.38 / 4.65 | 1.44 / 5.20 | 1.00 | 6.9 |
| plate | 14280 | 0.10 | 4 mesh | 4 mesh | - | 2.51 / 5.39 | 2.96 / 9.98 | 2.51 / 5.39 | 2.96 / 9.98 | 1.00 | 5.4 |
| shaft | 12652 | 0.11 | 3 loft, 4 mesh, 1 revolve | 3 loft | 0.04 / 0.12 / 0.93 | 1.09 / 2.71 | 1.27 / 3.80 | 1.09 / 2.75 | 1.26 / 3.72 | 1.00 | 6.2 |
| tee | 20588 | 0.11 | 4 mesh, 3 loft | 4 mesh | - | 4.93 / 15.29 | 5.12 / 15.33 | 4.93 / 15.29 | 5.12 / 15.33 | 1.00 | 11.0 |

No error; a CAD recipe first on 4 of 12 (all skins), the mesh kept on 8; no plan nearer to the truth than the scan itself, none further. The revolves offered for the shaft and the bottle stand
0.18 and 0.20 (mean) from the scan and are listed last, after the mesh: at `within` 0.11 to 0.13 they are not acceptable (share 0.40 and 0.45).

With the person allowing 1 mm (`--within=1`): a recipe first on 8 of 12 (shaft and bottle a revolve, plate and nut a prism, block, bracket, tee and pebble a skin; bowl, figure, knob and mug stay a
mesh), in 0.7 to 6.1 s. Gains against the truth: plate 1.03, bottle 1.02, nut 0.88, shaft 0.78 (its revolve stands 1.45 / 1.56 from the truth for the scan's 1.09 / 1.26), the rest 1.00 to 1.01.

### What works

- **Clean and grainy meshes of turned and pulled parts** come back as what they were: result mean 0.001 to 0.007 mm by family, the level right on 62 of 62; the builders alone give the truth's
  own sides on every clean mesh and on 34 of 36 with grain (`check-prism.ts`, `check-revolve.ts`).
- **Scans of them (as `scanLike` makes them)** come back as the right kind on 31 of 31, with the right count of lines and arcs on 14 of 16 pulled and 16 of 20 turned parts (builders alone), the
  level right on 28 of 31, at about a third of the scan's distance from the truth on the average (0.27 and 0.36). Where every size is a round number and the snaps agree, the true part comes back:
  cylinder 0.243 to 0.004, washer 0.276 to 0.001, t-profile, c-channel and l-bracket to 0.000, milled-flat 0.249 to 0.006, cone-frustum 0.237 to 0.010.
- **Snaps read against the mesh** (`check-snaps.ts`, through `convert`): on the pulled scans 205 of 310 numbers end nearer the truth and 17 further (mean angle error 1.37 to 0.30 degrees, size
  0.262 to 0.063 mm); on the turned scans 102 of 125 nearer, 8 further.
- **Skins of scans** are now nearer the truth than the scan where the part has a symmetry to average over (pebble 1.5, twisted-handle 1.8, soap 1.6, square-to-round 1.7; the morning: 1.0).
- **Refusals:** the mug stays a mesh (its handle), three-arms and the figure stay a mesh, ball-and-rod stays a mesh on purpose (`SEWN`); every builder's own refusal set holds
  (`check-revolve.ts` 76 of 76, `check-prism.ts` 10 parts under three noises).
- **The real scans are answered honestly:** nothing is invented at the default knobs; what is offered first hugs the scan (0.03 to 0.06 mean) and is as far from the truth as the scan is.
- **Every `check-*.ts` ran through** on the final code (kit, outline, global 0 wrong, primitives, surfaces, history all ok, prism, revolve, loft, perfect 0 thrown 0 unsound 0 over the drift limit,
  snaps), and `tsc` is clean.

### What fails, and why

- **The real scanner's meshes gain nothing (12 of 12).** They stand 1 to 5 mm from the part (swollen walls, filled inner corners, no holes, tops cut flat) and are smooth: the roughness read is
  0.008 to 0.034 mm, so `within` comes out 0.08 to 0.16 and everything is judged ten to forty times finer than the mesh is true. No turned or pulled part passes; skins copy the scan. With 1 mm allowed
  the drawn plans come first but are no nearer to the truth, the shaft's is further: the error is the scanner's shape, and no snap knows that a wall bulges 2 mm. The converter's corpus scans
  (`scanLike`: lumps 0.3 mm about the TRUE part) are a far kinder input than the scanner's; the scan table above, not the corpus table, is what a person with a phone gets today.
- **Time on the real scans: 5 to 13 s, of which `surfacesOf` is 4.6 to 12.9 s and answers nothing every time** (`primitives.ts` `segment`, its seed trials: cone and ring fits from nothing
  on a smooth skin with no exact face in it). `convert` asks it because nothing else was acceptable. The corpus scans do not show this (their middle is 2.1 s).
- **The scan numbers are one throw of the dice.** Builder plus snaps on the same parts with other lumps (result mean to the truth, turned / pulled): seed 5 0.093 / 0.072; seed 11 0.110 /
  0.094; seed 23 at voxel 2.0 0.204 / 0.131. Lumps (0.3 mm high, 15 mm wide) shift a whole small face and the axis found (up to 0.5 mm and 0.9 degrees); the shape then comes back exact but
  beside where the true part lies, and rounding its place to the step is a bet. The rule that keeps the roomy snap pass (`convert.ts` `tried`) is such a bet too: as changed today it gains 0.21 mm
  summed over 31 parts on seed 5, loses 0.01 on seed 11 and gains 0.12 on seed 23; the turned parts alone are a draw (+0.14, -0.01, -0.10), the gain is in the pulled ones.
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
- **Open meshes are not converted:** every builder refuses a cylinder with its top taken away, and the answer is the mesh alone, with `open-mesh`.
- **Time beyond scan size:** loft 2.0 to 3.9 s at 200,000 to 420,000 triangles (`mainFrame`, slicing, `nest` quadratic in loops), revolve 1.5 to 2.1 s at 200,000 to 300,000; the slowest corpus
  rows are those where loose exact faces are read and refused (filleted-block 7.2 s, mug and figure 5.6 s, three-arms 5.5 s).

### What was not tried

- **A measure of how far a smooth scan can be trusted.** `within` follows the roughness, which a scanner that smooths its skin does not show. A rule treating smooth rounded meshes as scans was
  tried in `prism.ts` and taken out (it caught clean exports). Nothing reads the swelling; the person's `within` is the only handle.
- **Undoing the scanner's known faults** (walls 2 to 3.5 mm out from the carving vote, flat-cut tops, filled corners) before or inside the converter, or feeding the converter the outlines
  the scanner sees rather than its mesh.
- **A real phone video.** The scanner's meshes here come from rendered videos, one run per part.
- **A pattern of outline sides round an axis** (a gear's teeth as one tooth twelve times): patterns exist for holes only.
- **Telling a meant free curve from waves on a scan** (vase, goblet, free-outline), and a true fillet from the scanner's rounding, by anything but size.
- **A budget or an early stop in `segment`**, or asking for loose exact faces only after the first plans are shown.
- **The rule for the roomy snap pass on more than three throws**, per kind of snap rather than all or nothing, and other seeds through the whole `convert` (the seed figures above are the
  builder plus the two snap passes, not the plan order).
- **Scans of several pieces, and open scans**, beyond the one open cylinder.
- **Whole-converter runs at other voxel sizes and scales** (only the builders' own checks went there), and 1 to 3 million triangles after the loft's cap fix.
