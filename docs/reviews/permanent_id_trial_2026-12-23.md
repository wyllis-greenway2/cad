# Trial of permanent face ids on the saved parts, 2026-12-23

`dec_trial_permanent_ids` (`in_3199`). A second, silent namer (`app/src/compiler/kernel/occt/permid.mjs`, off unless `PERMID` is set) gives every face an id and carries it by the kernel's own record. Nothing the app does reads the ids. Nothing here is a decision.

## Short answer

Permanent ids carried by the kernel's record hold up well where the record exists, but **the app could not switch to them yet**: more than a fifth of the faces in the finished bodies only have a stand-in (their place in a list), which is no more lasting than today's rank names. Most of those are in three gear parts.

- **Good:** ids were the same over two fresh loads of every part. No two different surfaces shared an id. With the switch off, face names are identical to the unchanged code on all 129 parts with a body.
- **Gaps:** lofts, the sewn gear body, and many fillet, pushed-face and resized-wall faces get no id at birth. Some ids that are not stand-ins still depend on order (see below).
- **After changing numbers upstream:** today's name ended up on a face with a different id in under 1% of comparable cases (9 parts). The references the steps hold by name kept their id in every comparable case but one, and in that one the name was right and the id was not.
- **Merged faces** are common (33 parts), but 36 of the 45 merged sets are just the two halves of one drawn circle.
- **Cost:** opening all parts took 2% longer.
- **Found on the way:** on two hollow parts, today's face names depend on the kernel's memory layout, without any trial code.

## How it was measured

`node prototypes/face-ids/trial/measure.mjs` opens each saved part in its own process by the app's own open path: switch off, switch on twice, the unchanged code (a copy of the tree from the last commit), and twice more after edits. A "face" below is counted once per step it appears in, unless it says "finished body".

## The parts

147 saved parts: 129 have a body, 17 have none, 1 does not open with or without the trial (`circle-held-by-concentric-in_366`, "d/p_027.c0 already exists"). As saved, 3 parts have 5 failing steps. The shadow namer reported no faults of its own.

## Ids by kind of step

No face is without an id: where there is no rule, it gets a stand-in (`<step>:?<place>`). "Stand-in only" includes stand-ins carried on from an earlier step.

| Step | Steps | Faces | Born with no rule | Stand-in only | Faces with 2+ ids |
|---|---:|---:|---:|---:|---:|
| extrude | 261 | 18214 | 12 | 3194 | 52 |
| transform | 298 | 3084 | 0 | 179 | 256 |
| edgeMod (fillet, chamfer) | 103 | 1470 | 120 | 304 | 23 |
| cylRadius | 29 | 241 | 49 | 89 | 5 |
| faceExtrude | 21 | 224 | 42 | 89 | 5 |
| faceExtend | 21 | 146 | 21 | 42 | 4 |
| revolve | 9 | 846 | 19 | 355 | 2 |
| combine | 8 | 3131 | 0 | 2648 | 7 |
| loft | 7 | 1168 | 726 | 730 | 0 |
| pattern | 5 | 1020 | 0 | 0 | 4 |
| shell (hollow) | 5 | 87 | 0 | 1 | 4 |
| join | 2 | 1625 | 0 | 1407 | 0 |
| sweep | 1 | 10 | 9 | 9 | 0 |
| sewBodies | 1 | 1176 | 1174 | 1174 | 0 |
| **All** | 771 | 32442 | 2172 | 10221 | 362 |

**Finished bodies:** 7696 faces, 1724 (22%) stand-in only, in 56 parts. `wheel-notch-in_922` (1160), `bevel-seat-in_919` (247) and `bevel-move-in_872` (83) make up 1490 of them; the other 53 parts share 234.

**Order inside an id that is not a stand-in:** of the 5972 other finished faces, about 310 have an id that holds a number by order (`#1`, a fillet corner named by its neighbours, or a name built from a rank name). The counts above treat them as real; they are no surer than that order.

**Ids against today's names, as saved:** 23197 faces agree with their name, 9 differ (2 parts), 1254 keep a name that no record carries an id to (1174 of them the one sewing step).

## Merged faces and shared ids

| Measure | Result |
|---|---|
| Faces holding 2+ ids, over all steps | 362 |
| Different merged sets | 45, in 33 parts |
| In a finished body | 47 faces, 31 parts |
| Sets that are the two halves of one drawn curve | 36 (all curved) |
| Sets from really different sources | 9 (7 flat, 2 curved) |
| Id held by 2+ faces of one body (per step), pieces of one surface | 47 (23 in finished bodies) |
| Id held by faces on different surfaces (a real clash) | 0 |

**Hollow:** 5 hollow steps in 5 parts, all inward. 2 act on a body with a merged curved face (`hollow-pockets`, `hollow-thin-in_2297`); in both it is the two halves of one circle. No outward hollow is in the saved parts.

## Stability

| Comparison | Parts compared | Differ |
|---|---:|---|
| Ids, two fresh loads | 129 | 0 |
| Names, two fresh loads | 129 | 0 |
| Names, switch off against unchanged code | 129 | 0 |
| Names, switch on against off | 129 | 2 (`hollow-pockets`, `hollow-thin-in_2297`) |

On those two parts the unchanged code gives different face names if a few unused kernel points are made before opening (3 or 17 points on `hollow-thin`, 17 on `hollow-pockets`), and the same names when none are. That is a fault in today's naming, and the likely reason the switch changes them. It also means their rows in the edit counts below may be partly noise.

## Changing numbers upstream

Two edits, added to the saved history as the app itself would add them, then reloaded with the switch on:

- **A:** the first extrusion 25% deeper (125 parts).
- **B:** every extrusion 10% deeper, every fillet or chamfer 10% smaller, every hollow 20% thinner, the first drawn circle 10% smaller (126 parts).

A part with nothing to change is left out. A face "faces another way" when its kind changes or its direction turns more than 15 degrees. That shows something moved, not which of the name and the id is right. Stand-in ids are counted apart: a stand-in is not expected to last.

| Measure | A | B |
|---|---:|---:|
| Steps compared / steps that no longer succeed | 729 / 26 | 730 / 27 |
| New step errors | 22 | 21 |
| Real ids compared | 20367 | 20362 |
| ... on a face that faces another way | 93 (3 parts) | 96 (7 parts) |
| ... on more or fewer faces, facing the same way | 76 | 90 |
| ... gone / newly appeared | 399 / 490 | 429 / 459 |
| Faces compared by name, both ids real | 20040 | 20014 |
| ... **the name now points to a different id** | 174 | 179 |
| ... ids partly the same | 67 | 92 |
| Faces compared by name where a stand-in is involved | 8826 | 8869 |
| Names that are gone | 368 | 371 |

The edited parts that lose a step were also opened with the switch off: each loses the same number of steps as with it on (26 in A, 27 in B) and has the same number of step errors, so the trial code does not cause them. Whether they are to be expected from the edit was not checked.

**Where names moved:** `cylinder-rotated-off-in_342` (67), `hollow-pushed` (51), `hollow-rotated` (21), `rotate-slow` (21), `hollow-thin-in_2297` (8 in A, 12 in B), and 1 to 3 each in `cylinder-pockets`, `hole-end-d-in_2292`, `ring-through`, `hollow-pockets`.

Examples:

| Part, step | Before | After |
|---|---|---|
| `cylinder-pockets`, `x_s_009` | name `x_s_009:start` on the face with id `x_s_002:end`, facing up | same name on `x_s_009:start`, facing down |
| `cylinder-rotated-off-in_342`, `x_s_018` | name `x_s_018:0` on id `x_s_013:start` | same name on id `x_s_016:start` |
| `hole-end-d-in_2292`, `x_s_014` | name `x_s_014:0` on a corner round | same name on a face traced to another source |
| `inner-fillet`, `x_s_016` (an id that turned) | id `x_s_016:side:d/e_004.s1` facing +X, the wall of a boss | the same id facing -X, the same line's wall where the extrusion now cuts in: the id is right |

## References the steps hold

Each name a step holds (sketch face, pulled or pushed face, resized wall, edge's two faces) was looked up by name in the body it works on, before and after the edit.

| Result | A | B |
|---|---:|---:|
| Same id, one face | 176 | 177 |
| Same id, but two faces hold it | 3 | 3 |
| **Different id** | 0 | 1 |
| Rests on a stand-in id (cannot be judged) | 30 | 30 |
| Name not found before the edit | 1 | 1 |
| The body's step failed after the edit | 2 | 0 |
| No name stored, position only (of these, edges) | 263 (225) | 271 (233) |

The one different id is in B: `sketch-two-faces`, step `x_s_012`, an edge's face name `x_s_010:side:d/e_010.s2` was on the face with id `...s1` and is now on `...s2`. It is the same wall, made by two drawn lines in a row: today's name answers to both lines, while the id is taken from one of them and which one changed. So here the id is what broke. More than half of the stored references have no name at all, so neither today's names nor ids help them.

## Run time

One process at a time, each part opened with the switch off and on, 146 parts: 346.2 s off, 354.1 s on (+2.3%). Median part +2%, 90th percentile +17%. With the switch on, kept boolean results are not reused; only opening was timed, not editing or dragging in the page, where that would matter more.

## What fails if ids replaced names today

- Lofts, sweeps and sewn bodies have no lasting id.
- A pushed, pulled or resized face does not take over the old face's id.
- Where one face answers to two sketch lines, the id keeps only one of them.
- The stand-ins spread: a step that combines or joins such bodies carries them on.

## Limits

- Not covered: sketch attachments and relations to body edges and corners (named by coordinates); edges and vertices as ids; suppressed, failed and undone steps.
- References are looked up by name only. The app's further checks by position were not imitated.
- Faces are compared by kind and direction, not by place, so two parallel faces that swap are missed.
- The edits are two fixed recipes, not the edits a person would make. No steps were added, removed or reordered, and no sketch line was deleted.
- The reshape hook never ran: no such step appeared in the saved parts.
- A review of the hooks found one input the shadow namer missed (a round made together with earlier rounds, `together.base`; 5 faces in `blend-ends-fillet-in_1947`). It was fixed and the parts with fillet or chamfer gaps were measured again; the numbers here include that. The run times were not measured again.
- No test suite, page check, browser or dev server was run.
