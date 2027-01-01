# Stereo track (throwaway prototype)

Meant to learn: can plain multi-view stereo with the page's cameras (no neural network) recover what outlines
cannot see (hollows, pockets, inner corners), how much texture and camera accuracy it needs, and how it fails.

What it did learn, every number and every failure: `NOTES.md`. Bench and scoring: `../../BENCH.md`.

| file | what |
|---|---|
| `common.py` | `Scan`: a case as a method may see it (frames, one set of cameras, the outline hull), thread cap |
| `sweep.py` | depth map per frame by plane sweep (two plane families, three sizes, careful choice of peak) |
| `fuse.py` | confirm depths across views, weighted-median vote on the hull's grid, fill of unjudged parts |
| `run.py`, `batch.py` | one case / many cases end to end, scored; depth maps are kept under `DATA/stereo/` |
| `table.py`, `pictures.py`, `look_depth.py` | results table, cross-section pictures, one depth map as a picture |
| `cams.py`, `run_fixed.py` | camera correction from outlines and from texture (did not pay off, NOTES 5 and 7) |
| `refine.py` | second matching pass along the first model's surface (did not pay off, NOTES 2) |
| `try_*.py` | the small experiments behind the notes |
| `more_cases.py` | builds extra bench cases with the bench's own code, one thread |

    cd prototypes/scan-depth/methods/stereo
    STEREO_THREADS=1 python3 run.py cup__textured__clean noisy      # about 6 to 12 minutes on one busy core
    python3 table.py textured__clean plain__phone
