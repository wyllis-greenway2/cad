# scan-testset (prototype, `q_photo_to_cad`, step A of `docs/scan_pipeline_plan.md`)

A scored test set for scanning: made-up parts of known shape, drawn as poor photos, traced, and compared with the truth. So a method is
judged on many things, not on the example photos.

```bash
node prototypes/scan-testset/run.mjs
```

About 2 minutes on 4 cores. Run it when the owner asks. Options: `--only plate`, `--condition tilt`, `--levels 1`, `--save dir` (the
pictures as PNG), `--json file` (every row), `--held` (below). To score another tracer, change `trace` in `run.mjs`.

- **Parts** (`shapes.mjs`): plate, **trap** (a plate whose sizes are near each other but not equal), flange, quad (sides a few degrees off
  square), bracket, link (two round ends), wheel (repeated teeth), blob (organic), rosette (repeated petals).
- **Conditions** (`render.mjs`): clean, noisy, tilt 15 degrees, shadow, glare, wood grain, faint contrast.
- **Held back:** `--held` uses other sizes and two kinds (cam, tee) that nothing is built against. **Do not look at it while building**;
  run it to see whether a gain is general. A rule that helps one family and not the set is dropped.

## The columns (`score.mjs`)
`failed`: no drawing, or one more than 3 mm off on average. `mean mm`, `worst mm`: middle picture's distance from the true shape, after
laying one on the other (turned and shifted, never scaled; the true width is typed in). `false`: a relation the sketch would be given
that the part does not have (equal radius, same row or column, concentric, square, equal inset; on the blob, any equal radius).
`missed`: relations the part has that the drawing does not state, of how many. `lost`, `extra`, `open`: outlines.

**Meant to learn:** where today's tracer fails, as numbers, and a bar for whatever replaces it.

## Learned: today's tracer (`phototrace.mjs`), 2026-12-26, working set, 189 pictures

| Cleanup | mean mm | false | missed |
|---|---|---|---|
| As measured | 0.27 | 0 | 2551 / 2557 |
| Tidy (the app's start) | 0.29 | 69 | 595 / 2560 |
| Designed | 0.32 | 203 | 570 / 2578 |

- **It invents equalities.** Most false ones are on the trap: 50 at Tidy, 148 at Designed. Plate, flange, bracket, link: none.
- **Designed against Tidy:** 134 more false, 25 fewer missed.
- **Tilt and shadow** are the largest size errors (0.8 and 0.6 mm middle, against 0.1 clean) and most of the missed relations.
- **Glare** loses holes (6 lost, 4 extra).
- **Link:** half its relations are missed; an end arc and its hole come out 0.002 mm apart, so are not concentric.

## Not covered yet
Real photos with caliper sizes (none sent), thick parts, hands, clutter or several objects, carved panels and other patterns inside an
outline, line art, video, and more than one bad condition at once. The pictures are flat-coloured and much kinder than real photos.
The scorer was checked by giving it the true shapes (no error, nothing false or missed); it has not been checked against a person's
judgement of a drawing.
