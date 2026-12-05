---
id: dec_refactor_old_app
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1884, in_1886, in_1887, in_1888, in_1895, in_1896
date: 2026-12-05
depends_on:
alternative_to:
---
# The old app is kept and made production ready in place; the rebuild is a reference

**Proposed by the AI after the human's review request (`in_1884`, `in_1886`, `in_1887`); approved by the human (`in_1888`).** It ends the building under `dec_rebuild_by_requirements` (`in_1396`); what was built there stays as a reference. The work goes on the branch `claude/exciting-ptolemy-rdfums` (`in_1888`).

1. **`app/` is the app.** Its behaviour is the reference: nothing the human can touch changes unless the human asks. It stays whole, with every feature (`in_1887`: "we want to bring over all features in the first release").
2. **`next/` is not built further.** It stays in the repository as a reference for approaches, not as code to copy (`in_1886`).
3. **What comes over from `next/`, by rewriting in `app/`:** the sketch's look that the human named (`in_1886`): when bubbles show and hide, hover highlighting, bubbles moved by a drag, the dashed alignment lines, the orange, grey and blue colours, the dashed length arrow; and what makes it (item 4). Not the camera.
4. **The sketch's solver, guides, hints and look come from `next/`; the list of constraints and the rules for what is offered are the old app's** (`in_1895`, `in_1896`; this replaces the first form of this item, which kept the old solver). The human found the new sketching good and its trouble to be the offers ("offering dumb constraints that didn't make sense, and or inventing new constraint options that were different from the old one"). So: the old app keeps its own sketch data (the scene's parts and relations, which the body operations read); the new solver goes under it through an adapter, given what the old one had and it lacks (equal length and radius, concentric, angle, line gap, soft holds so the right part moves, stored sides); the new helpers (several relations held at one point, a guide for each) and marks run on the same data; what is offered for a selection is decided by the old app's rules. The new-only relations (symmetric, at the middle, points level, points upright, the horizontal and vertical distances) come over as well (`in_1896`: "we can bring them over"), as tools, not as offers until the human says. **Two safeguards:** a head-to-head run of both solvers on the same sketches before anything is swapped (asked for in `in_1896`); and a setting that chooses the old or the new solver and hints in the same app, so the old behaviour is not lost until the human says the new has matched it.
5. **History, files and the camera stay the old ones.**
6. **The engine is made production ready last, and prepared from the start** (`in_1887`: "it is important to get the engine production ready because that is our whole goal. If you think it is best to save the engine edits for last then we can do that"). The three known traps are the work: face and edge names built from rounded coordinates, rounded numbers sent to the kernel, retry loops with other tolerances. Before that, as each area of `interaction/` is tidied, what it asks of the engine (Scene, Part, Command, names) goes through one narrow place, so the engine work later touches that place and not 86 files.
7. **Leanness is not promised from merging visual parts** (measured by reading: about 300 to 500 lines). It comes from the narrow place in 6 and from special cases in `interaction/` being taken out one at a time, each checked by the human by hand.
8. **Order:** the solvers compared, then the new solver and helpers behind a setting (4), with the sketch look (3); the narrow place, area by area (6); the engine's traps (6); then what `production_readiness.md` lists that `app/` lacks.

**Every feature and the routes** (`in_1887`, `in_1888`): every feature the old app has stays in the code and keeps working, Fabricate and the laser outline included; what is shown in the first release is still `dec_mvp_no_routes`'s to say.

## Rationale

The goal is the old app's behaviour on sounder code (`in_1884`). A rebuild keeps behaviour only where someone builds it again, and it was lost each time it was tried (`in_1395`, `in_1882`, `in_1884`; `docs/rebuild/behaviour_differences.md`: 16 of 113 observed rows the same). A change in place keeps it unless a step breaks it. The comparison by reading (Handoff 1595) found the new engine sounder in design but too far from the old interaction layer to put under it, the new solver better in its maths and worse in what moves, and the old history and camera more able. Engine last because its change is the one most likely to disturb behaviour, and the narrow place makes it smaller.
