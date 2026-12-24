---
id: dec_refactor_old_app
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1884, in_1886, in_1887, in_1888, in_1895, in_1896, in_1897, in_1926
date: 2026-12-05
depends_on:
alternative_to:
---
# The old app is kept and made production ready in place; the rebuild is a reference

**Proposed by the AI after the human's review request (`in_1884`, `in_1886`, `in_1887`); approved by the human (`in_1888`).** It ends the building under `dec_rebuild_by_requirements` (`in_1396`); what was built there stays as a reference. The work goes on the branch `claude/exciting-ptolemy-rdfums` (`in_1888`).

1. **`app/` is the app.** Its behaviour is the reference: nothing the human can touch changes unless the human asks. It stays whole, with every feature (`in_1887`: "we want to bring over all features in the first release").
2. **`next/` is not built further.** It stays in the repository as a reference for approaches, not as code to copy (`in_1886`).
3. **What comes over from `next/`, by rewriting in `app/`:** the sketch's look that the human named (`in_1886`): when bubbles show and hide, hover highlighting, bubbles moved by a drag, the dashed alignment lines, the orange, grey and blue colours, the dashed length arrow; and what makes it (item 4). Not the camera.
4. **The solver stays the old one; what is better in the new sketching is brought over and written against it** (`in_1897`, after the head-to-head run the human asked for in `in_1896`: `prototypes/solver-compare/`). The run found the two cores equally right on ordinary sketches, the new one 2 to 40 times slower as a sketch grows and failing outright on a large one, and the old one's predicted weakness absent; so the core is not swapped (the second form of this item, `in_1896`, said it would be, behind that very check). The human found the new sketching good and its trouble to be the offers (`in_1895`: "offering dumb constraints that didn't make sense, and or inventing new constraint options that were different from the old one"). Brought over: **(a)** the guides and hints: several relations held at one point, a guide for each; **(b)** the look (item 3); **(c)** the naming of the smallest set of constraints that clash, for a sketch too big for the old search (which then names nothing); **(d)** the new-only relations (symmetric, at the middle, points level, points upright, the horizontal and vertical distances; `in_1896`: "we can bring them over"), added to the old solver as tools. The list of constraints stays the old app's. What is offered was changed by the human in `in_1926` (proposal in Handoff 1630, after `in_1924` and `in_1925`): after a draw or a drag, exactly what the snaps did; for a selection, only what is nearly true as drawn and not yet held, three at most, with one "⋯" bubble that opens everything that fits; and snaps and constraints are kept paired by `app/src/interaction/snapmap.ts` and `tools/check_snaps.py`.
5. **History, files and the camera stay the old ones.**
6. **The engine is made production ready last, and prepared from the start** (`in_1887`: "it is important to get the engine production ready because that is our whole goal. If you think it is best to save the engine edits for last then we can do that"). The three known traps are the work: face and edge names built from rounded coordinates, rounded numbers sent to the kernel, retry loops with other tolerances. Before that, as each area of `interaction/` is tidied, what it asks of the engine (Scene, Part, Command, names) goes through one narrow place, so the engine work later touches that place and not 86 files.
7. **Leanness is not promised from merging visual parts** (measured by reading: about 300 to 500 lines). It comes from the narrow place in 6 and from special cases in `interaction/` being taken out one at a time, each checked by the human by hand.
8. **Order:** the guides and hints and the sketch look (3, 4a, 4b); the clash naming and the new-only relations (4c, 4d); the narrow place, area by area (6); the engine's traps (6); then what `production_readiness.md` lists that `app/` lacks.

**Every feature and the routes** (`in_1887`, `in_1888`): every feature the old app has stays in the code and keeps working, Fabricate and the laser outline included; what is shown in the first release is still `dec_mvp_no_routes`'s to say.

## Rationale

The goal is the old app's behaviour on sounder code (`in_1884`). A rebuild keeps behaviour only where someone builds it again, and it was lost each time it was tried (`in_1395`, `in_1882`, `in_1884`; `docs/rebuild/behaviour_differences.md`: 16 of 113 observed rows the same). A change in place keeps it unless a step breaks it. The comparison by reading (Handoff 1595) found the new engine sounder in design but too far from the old interaction layer to put under it, the new solver better in its maths and worse in what moves, and the old history and camera more able. Engine last because its change is the one most likely to disturb behaviour, and the narrow place makes it smaller.
