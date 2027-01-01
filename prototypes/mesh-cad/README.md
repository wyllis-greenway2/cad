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
- `check-kit.ts`: the self-check of `kit.ts` and `prepare.ts` (another author's).

## How to run (from the repository's root, Node 22)

    node prototypes/mesh-cad/bench.ts --check                  # the test bed's own checks: closed meshes, volumes against formulas, the scan of a block (about 20 s)
    node prototypes/mesh-cad/bench.ts --self                   # no converter: the truth's own recipe is scored in its place (about a minute)
    node prototypes/mesh-cad/bench.ts                          # every part, every noise, through convert()
    node prototypes/mesh-cad/bench.ts prism --noise=scan       # a name (or a family) and the kinds of noise
    node prototypes/mesh-cad/bench.ts --json=prototypes/mesh-cad/out/run.json

Noise kinds: `exact` the mesh as tessellated; `fine` grain 0.05 mm; `scan` `scanLike` at voxel 1.5 mm with lumps 0.3 mm and grain 0.1 mm.

Columns: the part, its family, the noise, the triangles given, the level wanted / got, the recipe's kind, the given mesh's own mean distance to the true surface, the result's mean / p95 / worst
distance to it (both ways, mm), the gain (given mean / result mean) and the seconds `convert` took.

When `app/src/meshcad/compiler/convert.ts` cannot be loaded the bench says so and goes on as `--self`: those numbers are then NOT conversions.

## Known limits of the test bed

- A formula part's sharp edges come out cut off by up to a cell (0.5 mm in `fine()`), so its "true surface" is off by that much along edges.
- `scanLike` only looks like the scanner's output (rounded edges, lumps, grain); it is not the scanner.
- Level expectations for the `mixed` parts are guesses.

## Learned

(to be filled in as the converter is run against it)

- The test bed itself, 2027-01-01: all 48 meshes closed and outward; `tessellate` holds the true volume to 0.006 % at the default sag; `scanLike` of a 50 mm block with lumps 0.3 and grain 0.1 lies
  0.26 mm (mean) from the truth, 0.8 mm off its edges and 1.2 to 1.4 mm off its corners.
