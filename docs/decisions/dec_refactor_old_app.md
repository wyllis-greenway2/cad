---
id: dec_refactor_old_app
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_1884, in_1886, in_1887
date: 2026-12-05
depends_on:
alternative_to: dec_rebuild_by_requirements
---
# The old app is kept and made production ready in place; the rebuild is a reference

**Proposed by the AI after the human's review request (`in_1884`); the human has leaned this way (`in_1886`, `in_1887`) but has not approved this entry.** It would replace `dec_rebuild_by_requirements` (accepted, `in_1396`), which stays as it is until the human says so.

1. **`app/` is the app.** Its behaviour is the reference: nothing the human can touch changes unless the human asks. It stays whole, with every feature (`in_1887`: "we want to bring over all features in the first release").
2. **`next/` is not built further.** It stays in the repository as a reference for approaches, not as code to copy (`in_1886`).
3. **What comes over from `next/`, by rewriting in `app/`:** the sketch's look that the human named (`in_1886`): when bubbles show and hide, hover highlighting, bubbles moved by a drag, the dashed alignment lines, the orange, grey and blue colours, the dashed length arrow. Not the new constraints, not the camera.
4. **The solver stays the old one**, given the numerical fixes the new one has (wrapped angles in place of sines for parallel and perpendicular, a cap on the step, nudged restarts, a smallest conflicting set, the radius collapse check, a stored tangent side). Its soft holds, stored sides and kinds (equal, concentric, line gap) stay.
5. **History, files and the camera stay the old ones.**
6. **The engine is made production ready last, and prepared from the start** (`in_1887`: "it is important to get the engine production ready because that is our whole goal. If you think it is best to save the engine edits for last then we can do that"). The three known traps are the work: face and edge names built from rounded coordinates, rounded numbers sent to the kernel, retry loops with other tolerances. Before that, as each area of `interaction/` is tidied, what it asks of the engine (Scene, Part, Command, names) goes through one narrow place, so the engine work later touches that place and not 86 files.
7. **Leanness is not promised from merging visual parts** (measured by reading: about 300 to 500 lines). It comes from the narrow place in 6 and from special cases in `interaction/` being taken out one at a time, each checked by the human by hand.
8. **Order:** the sketch look (3); the solver fixes (4); the narrow place, area by area (6); the engine's traps (6); then what `production_readiness.md` lists that `app/` lacks.

**To settle with the human before this is accepted:** "all features in the first release" (`in_1887`) against `dec_mvp_no_routes` (accepted, `in_1850`: no manufacturing routes in the first release). Read here as: every feature the old app has stays in the code and keeps working; whether Fabricate and the laser outline are shown in the first release is `dec_mvp_no_routes`'s to say.

## Rationale

The goal is the old app's behaviour on sounder code (`in_1884`). A rebuild keeps behaviour only where someone builds it again, and it was lost each time it was tried (`in_1395`, `in_1882`, `in_1884`; `docs/rebuild/behaviour_differences.md`: 16 of 113 observed rows the same). A change in place keeps it unless a step breaks it. The comparison by reading (Handoff 1595) found the new engine sounder in design but too far from the old interaction layer to put under it, the new solver better in its maths and worse in what moves, and the old history and camera more able. Engine last because its change is the one most likely to disturb behaviour, and the narrow place makes it smaller.
