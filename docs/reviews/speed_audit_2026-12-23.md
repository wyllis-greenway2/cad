# Speed audit, 2026-12-23 (`in_3171`)

**No code changed.** Measured in Node on a shared 4-core machine (timings vary by up to 2x), by replaying the owner's file `model.cad_85` with the app's own session and kernel, with trial fixes in throwaway copies. No project test was run, nothing was seen in a browser. The owner's machine is about 6 to 14 times slower than the one measured on (from the file's own timing snapshot; why is not known).

## Where the time goes on this file

- Opening it remakes the whole history: about 14.5 s here.
- Moving a section plane (no change of shape): 1.4 to 1.7 s. A fillet that cannot be made (the hidden inner twin of the corner fillet, `x_s_010_in`) is tried again every time, and the section cut is made again.
- Every edit asks the kernel twice, because that same hidden twin counts as trouble and the other order of the rounds is tried (`compiler/compile.ts`).
- The page itself is not the problem: frames about 7 ms, compile about 3 ms.

With the fixes of group A and B1 together, in a trial copy: open 14.4 s to 6.1 s, section plane changes to about 0.25 s; volumes, counts, names, boxes and section cuts were the same as before. (The edge-line change, A2, was measured separately.)

## A. Fixes that change no result (the AI's proposal, not approved)

| # | What | Where | Measured | Size |
|---|---|---|---|---|
| 1 | The exact bounding box is computed on every edge search and hardly ever read. Compute it when read; also once, not per candidate, in `innerTwin`. | `interpreter.mjs` `resolveEdges` (about 741), about 1121 | open 14.4 to 9.7 s; section change 1.5 to 0.5 s; a drag frame of one fillet 1.0 to 0.2 s | small |
| 2 | Edge lines re-mesh the whole body much finer and throw the mesh away. Make the lines from the edge curves. | `evaluate.mjs` `describeSolid` | 1.3 to 1.5 s of this file's open; 17.8 to 5.7 s on the fixture `hollow-pushed`. The look on screen is unchecked | small |
| 3 | A failed kernel step is never remembered: OCCT throws `WebAssembly.Exception`, and `rememberFailure` accepts only `Error`. Accept it, but not out-of-memory (filter by `oc.getExceptionMessage`). | `interpreter.mjs` about 4172 | about 0.5 to 0.7 s per later edit here (much of it goes with A1) | small |
| 4 | The hollow cavity check runs twice: a single solid in a compound misses the cache. | `interpreter.mjs` `isValidSolid` about 163 | about 0.75 s of the open | small |
| 5 | A hidden twin with nothing to do still copies and re-checks the body. | `interpreter.mjs` about 1932 | about 0.45 s of the open | small |
| 6 | Opening makes the exact section cut for every replayed step and drops it. | `kernel-replay.ts` | 2 to 3 s of the open (not for a later command that reads a cut face: to be checked) | small |
| 7 | The size search after a failure runs for hidden twins and in drag answers, where nobody reads it. | `interpreter.mjs` `diagnose` | small after A1 | small |

## B. Faster, but they change behaviour: the owner decides

1. **Do not try the other order of rounds only because a hidden twin failed.** About halves every edit on a model in this state (section change 0.45 to 0.25 s after A). Risk: where only the other order can make an inner round, it would be lost. Touches `dec_rounds_belong_to_edges`.
2. **Show the answer before the section cut is made**, then send the cut. 0.2 to 0.3 s here (about 2.7 s on the owner's machine) off the wait while a plane cuts. For that moment the cut face is the mesh one (`in_2240`).
3. **Keep the result of a replay**, so reopening or reloading does not replay the history: about 65% of reopen time here. Needs a stamp that covers all the engine's code, or a stale model could open. Extends `dec_description_cache`.
4. **Quick box for bodies with very many freeform faces** in the self-crossing check and body marks: about 8 s of a 30 s open of a bevel gear fixture. Loosens that check a little.
5. **Keep which hollow wall method won** across reloads: 10 to 30 s per reopen of some hollow models. Extends `dec_hollow_ways_first`.

## C. Specific very slow operations

- **A corner fillet that cannot be made** searches up to 22 full fillets (`withNeighbours`), in each order and in drag answers. A trial edit of this file (revolve 90 to 450 degrees) took 60 s here. Not searching in drag answers, and remembering the failure, are the fixes to try.
- **Intersecting lofted bevel gears:** 15 to 19 s inside OCCT's boolean. No cheap fix found.
- **Adding a shaping step after rounds** remakes every round (about 0.9 s of this file's revolve even after A). This is the accepted design (`dec_rounds_belong_to_edges`).
- **A model with a spiral revolve** gets an extra rough job before each full one, spiral changed or not (`kernel-async.ts` about 287), and then the full one is queued twice (about 232; one-line guard).

## D. Smaller

The section cut is made twice when both orders run, and measures the volume of the cut solid each time (about 30 to 50 ms); a sheet that misses a body still runs the boolean (20 to 130 ms); models of 24 or more parts compute section cuts per piece and drop them (`compiler/kernel/merge.ts`); rough drag answers run the cavity check (30 to 100 ms a frame); opening a long history spends more in the page than in the kernel on some fixtures (`arm-clearance`: about 5 of 8.7 s), unexplored.

## Kernel build and machine

85% of a replay is inside the WebAssembly kernel. It is already `-O3` with SIMD and native exceptions, and single-threaded; threads would need all of OCCT rebuilt and cross-origin isolation headers. No gain was measured for that.

## A fault found on the way (not speed)

The per-body picture cache (`evaluate.mjs`, about 383) can take two different bodies for one. Reproduced: a disc with two holes at x = ±5, then at x = ±9; the second answer still draws the holes at ±5. Picking and drawing are then stale. Pinned in `docs/roadmap.md`. Do not key section cuts on the same fingerprint before it is mended.

## Not explained

The longest wait in the file's snapshot, 52 s, was not reproduced: the input log cannot rebuild the session. Likely a chain of several kernel jobs on the slower machine; unproven. Keeping the last 30 kernel jobs (trigger, time, slowest steps) in the snapshot would pin the next one down.
