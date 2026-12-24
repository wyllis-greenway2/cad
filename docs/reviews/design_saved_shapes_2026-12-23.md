# Design (not built): keeping the model's built work between sessions

## What was measured
Node, shared 4-core machine, throwaway scripts; no project test run, nothing seen in a browser, no repo file edited. 48 fixtures of `app/test/fixtures` (the run over all of them was cut off; these 48 finished). 42 of the 48 name the body, so they open through the kernel-thread replay.

| | median | worst |
|---|---|---|
| Open (replay), all | 0.54 s | 22 s |
| Of it in the kernel (86% of the total) | 0.47 s | 22 s |
| Building the final model from nothing (what the first change after opening waits on) | 0.11 s | 10 s |
| Reading every step's saved shape (BREP) | 1.5 ms | 73 ms |
| Saved shapes, all steps in one block | 32 KB | 2.9 MB (1 MB zipped) |
| Other data per step (names, body markers) as JSON | 37 KB | 1.5 MB |

On the slow files the kernel dominates; a few long histories spend much in the page too (`arm-clearance`: 4.5 of 7.4 s).

The replay's result (the scene after each command), 7 heavy files:

| file | replay | open from the saved result | saved size, raw / zipped |
|---|---|---|---|
| deleted-gears-preview | 21.9 s | 0.12 s | 2.0 MB / 0.27 MB |
| hollow-pockets | 11.4 s | 1.2 s (final model's kernel work) | 0.3 MB / 6 KB |
| hole-pin-coaxial | 9.6 s | 0.17 s | 10.8 MB / 1.4 MB |
| arm-clearance | 5.6 s | 0.11 s | 8.1 MB / 1.0 MB |
| gear-teeth | 6.7 s | 0.04 s | 2.7 MB / 0.19 MB |

## What would be saved: two separate things
**A. The replay's result** (scenes without body parts, as the thread already sends them). Opening skips the replay. No kernel objects.

**B. The kernel's step memory** (what `memo` holds), so the first change does not rebuild every step:
- one BREP block with all steps' bodies together. Saved one by one, steps lose the faces they share; together they keep them (checked on a small case).
- per step: its key, face count, body markers, face names, edge names (a lazy getter, so saving must work it out), notes and flags (`checked`, `noCross`, `pulled`, `through`, `walls`).
- not saved: sketch answers, rough (drag) entries, meshes, the revolve/loft solid cache, the valid/uncrossed marks.

**The catch in B:** the kernel's identity numbers for faces and solids change on loading. Body markers and the face-name record are tied to them. They must be saved as positions and rebuilt after reading. Face order was the same after reading in all 48 final bodies; edges and solids were not checked.

## The key, and ruling out stale models
- Key: SHA-256 of the commands text and cursor (A) or the whole graph (B), plus an **engine stamp**. The memo's own short key is not enough alone.
- The stamp must be new and wider than today's `__KERNEL__`, which covers only `compiler/kernel` and two files. A's result is made by `operation/`, `compiler/`, `interaction/` and more. Simplest safe stamp: all of `app/src`, the WASM file, the package versions. Any update then drops what was kept.
- Off in the dev server, as the description cache is.
- Anything else that steers a result must be in the key or proved not to matter: remembered hollow methods, wheel sections, settings.
- Anything unreadable, wrong in count or wrong in volume is ignored, and the replay runs as today.
- The normal whole answer is still computed and replaces what was shown.

## What it buys
- A: reopening a heavy project goes from 5-22 s to about 0.1-1 s in these cases. Needs no kernel work.
- B: the first change after opening no longer waits to rebuild untouched steps (up to 10 s here).

## What it does not buy
- Nothing on first open, after an app update, or on another computer (unless kept in the file).
- Nothing for edits during a session.
- A alone leaves the first change as slow as now. B alone still replays: with the kernel memory already full, replay still took 4-6 s on three files (0.1-0.4 s on others).
- A change to an early step still rebuilds everything after it.
- Meshes are made again after loading; that cost was not measured here.

## Failure modes
- Stale model shown as current: the worst case. Guarded by the wide stamp and the normal answer.
- A loaded shape behaves differently in a later step. One fillet on a loaded box gave the same volume; that is not proof for tilted rounds, hollows or gears.
- Names or bodies swap because identity numbers were rebuilt wrongly: silent, later steps hit the wrong face. The highest risk in B.
- Saved bytes cannot be compared to check them (writing a read shape again gives different bytes). Compare volumes, counts, names, boxes.
- Storage full, refused or evicted: falls back to replay.
- Saving costs time: writing took up to about 0.2 s; do it when the kernel is idle.
- Kept in a file: a damaged or hand-made block would be trusted unless checked. A hash shows damage, not who wrote it.

## Stages
1. A, in browser storage, newest few projects, size limit, zipped, cleared from the menu. Small.
2. A test that opens each fixture both ways and compares; write it, run it only when you ask for a testing session.
3. Measure again on your files and machine. Go on only if the first change is still too slow.
4. B as a prototype under `prototypes/`: save, load, make one more step, compare with a fresh build across all fixtures.
5. B for real only if stage 4 shows no difference. Medium to large.

This extends `dec_description_cache` and `dec_saved_picture`; each stage needs your approval and a decision entry.

## Questions for you
1. Build A first and leave B until measured? (My recommendation: yes.)
2. Keep it in the browser only, or also in the file so it helps on another computer? The file could grow from about 12 KB (median fixture) to megabytes. I suggest browser only.
3. Is it acceptable that every app update makes the next open slow again?
4. How much browser storage may this use? I suggest about 200 MB, oldest dropped first.
5. Should a quiet full replay check the kept result in the background at first? It costs battery, but catches staleness.
