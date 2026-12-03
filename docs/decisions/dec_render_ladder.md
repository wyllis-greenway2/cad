---
id: dec_render_ladder
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_1782
date: 2026-12-03
depends_on:
  - dec_clean_engine_design: the host, worker and snapshot the ladder's requests and answers travel through
  - dec_independent_bodies: Phase B (laddered kernel work) is only as safe as the independence of bodies
alternative_to:
---
# One render ladder and one governor: responsive under any load (Phase A, then Phase B)

The human asked for a rendering and loading speed system that is generic, with few special cases, that always gives instant feedback in at least one visual form, that never freezes or interrupts the world view (pan, rotate, zoom, game mode), and that simplifies instead of failing under load (`in_1775` to `in_1782`). It learns from the old prototype's tricks (catalogue in the session of 2026-12-03; sources `docs/progressive-levels.md`, `dec_progressive_open`, `q_progressive_load`, `dec_gear_standin`, `dec_speed_rules`, `dec_drag_preview_without_kernel`) and replaces its special cases.

## The two parts
1. **A ladder store per body.** What is known of how to draw a body, each with its error in mm: **proxy** (offered by the step that makes the body, or remembered from the cached answer, else a box from the inputs), **lines** (the body's real edges: the kernel already returns them; a step may offer analytic outline lines, as the old gear tool's tooth outline), **surface** (the triangles, the finest made so far). Saved with the cached answer, so the next open shows rungs at once. A proxy is never evicted. Picking works on what is drawn: a proxy picks the whole body.
2. **One request and one governor.** The one request to the engine is "make body B at rung R, priority P". The governor alone decides what is asked for and what is drawn (`in_1776`). It reads:
   - **need**: an open operation may require a rung of some bodies (Mesh gear needs tooth lines of both gears; an operation that needs the exact body waits for it, says "building", and promotes it; nothing is applied to a guess);
   - **interaction**: on pointer down, wheel or camera move, drawing drops at once to a lower budget (half) using rungs already held, and climbs about 150 ms after input stops;
   - **selection and view**: selected or hovered or being edited, then size on screen weighted to the view's centre, then recently used; redone on every selection and camera change; work no longer wanted is dropped;
   - **cost**: the measured frame time and an upload budget per frame.

## Start low, spend a budget upward
Every body starts at its proxy; the governor upgrades the most important first until a budget is spent: triangles and draw calls on screen, meshes in page memory, bodies in the kernel. So an assembly of a million parts mostly stays at proxies, and nothing is admitted past the limit (no slowdown to react to). A click is not a mode: it raises importance and the upgrade happens within the budget; if the budget is full the least important body steps down. Costs are known before admitting (triangle count and bytes from the cached or estimated mesh). The triangle ceiling is adaptive (cut by half on a slow frame, raised slowly when frames are comfortably under; saved per device); kernel memory is read from the host; page memory is capped with least-recently-used eviction. A tree of boxes groups bodies; a far or tiny group is drawn as one merged proxy, and the governor scores the tree top-down in about 1 ms a frame, spread over frames. The governor is a pure function of its inputs (scores, costs, a clock): it outputs a table (body: rung to draw, rung to ask for) that can be tested with a simulated overload and no browser.

## Workers, limits and feedback
- The page never freezes: all kernel work and meshing stay in workers; the page only uploads within a per-frame budget. Camera, pan, zoom and game mode need only rungs already held, and never wait on the engine (an invariant, tested).
- A long-lived exact worker and a disposable preview worker: a drag asks the preview worker for a coarse rung (newest wins, the older picture stays until the new one arrives) and an exact solve on release; a rigid move or turn is a matrix with no kernel. The preview worker can be killed at no cost. (Memory cost of a second kernel to be measured first.)
- **No per-step time limit that discards work.** A slow step keeps running; after a soft threshold (about 5 s, or several times the step's remembered usual time) the page says so and offers Keep waiting, Skip this step (the existing held-back step) or Cancel; Cancel is shown after about 2 s. A hard stop is only for what cannot succeed (out of memory): the message says why and the last good picture stays.
- **Feedback:** on the part, its proxy drawn dimmed with a small screen-sized progress mark (clickable: cancel or move to front); one calm summary line ("Building 12 of 40 · 8 s · Cancel"; "simplified: 40 000 of 1.2 M parts in detail"); no modal dialogs. Only a limited number of marks are drawn (the one running, the selected, the hovered; the count is a setting). Accurate: which step and how many are done, "n of N" for part-by-part builds, "usually about X s" from remembered durations of similar steps. Not known: how far through one opaque kernel call; so no percentage bar for one step, and "frozen" cannot be told from "slow" (only "much longer than usual").
- **Order of work:** need, then selected, then in view and near, then in view and far, then the rest; within a class the shortest expected first; dependencies first; one exact job at a time per worker; the old app built only by distance from the eye, fixed at the job's start, so all of the re-ordering is new.

## What it replaces
The gear donut, worm disc and sweep tube are a step's proxy; the gear tool's tooth outline and Mesh gear's preview are a step's proxy lines plus Mesh gear's need; draft and lite drag previews are a request for a coarser rung; boxes for unbuilt parts are the proxy rung; "greyed, building this part" is an operation waiting for its need; the time limit and hold-back become the soft threshold and Cancel; the Wireframe look is the choice to draw lines only (the see-through look draws every surface blended and is dearer than solid). The old six levels (P, G, C, F, N, X) become three rungs; a coarse surface rung is added only if measurements show a gap between lines and the full mesh. A step's proxy is optional (the default is a box from its inputs), cheap (no kernel), and checked by one test per step kind (the proxy is close to the real body's bounds).

## Phases
- **Phase A, the display ladder (safe):** the kernel builds everything exactly as today; the rungs are only about what is drawn, uploaded and kept in page memory. Steps: (1) measure (fat lines against plain lines, triangle and draw-call limits, frame cost, memory of a second kernel worker, the first read of a large STEP file); (2) the store and the governor driven by interaction only; (3) proxies, lines, and the progress mark and summary; (4) the worker pair, the request queue and the priorities; (5) operation previews (pull, round, move) on the ladder.
- **Phase B, laddered kernel work (only after A, and only where independence is proven):** deferring or skipping kernel builds of bodies nobody needs. The old attribution rule missed 13 of 65 steps (a body moved through another's place), and a body a later boolean uses must be built exactly at any rung. Open questions in `q_render_ladder_gaps`.

## Measured (Phase A step 1, `docs/rebuild/render_measurements.md`)
The first numbers change three things said above: the lines rung is chosen for detail, not speed (plain lines cost about a triangle each, fat lines 8 to 11 times that; for a flat-faced body edge segments are about as many as triangles); a lower surface rung must be a simplified mesh, not a looser tolerance (flat faces do not get lighter by tolerance, and meshing time follows face count), so the coarse surface rung is needed; and Phase B is necessary for large assemblies (a kernel solid costs 30 to 60 MB per 1000 small bodies, about 3 ms each to read). A second kernel is about 100 MB idle.

## Built so far (Phase A step 2, `in_1784`; `docs/rebuild/render_requirements.md`, rows R1 to R8)
`next/src/render/`: the governor (budget fill, pure), the importance of a body (size on the screen, centrality), the tracker of the view being worked (a press to the settle after the release, and the wheel), a simplified lower surface by vertex clustering with its error; `app/ladderwire.ts` (costs of a body, the answer kept until something changes) and `draw/bodydraw.ts` (a body at its lower level: the simplified surface, no outline); `settings.ladder`. The budget is a fixed number for now. Written and typechecked, **not run** (`in_1773`): unit tests `test/render.test.ts`, browser tests `test/browser/render.browser.ts`.

## Not built yet
The adaptive ceiling, proxies and lines rungs, progress marks, the worker pair and queue, previews on the ladder (steps 3 to 5), selection and need in the importance, the simplification in a worker (it runs on the page's thread now, once per body, the first time it is wanted: to move before a body of a million triangles can be opened). Nothing of Phase B. Occlusion culling is out for now (`in_1776`). No coarse surface rung yet.

## Rationale
The old prototype had the right tricks but each was tailored: stand-ins for gears, boxes for a class of parts, draft and lite for drags, a priority by distance fixed at the start of a job, and a time limit that held a slow step back. Measured wins to keep: the worker, caches keyed by the step's inputs, newest request wins, stale work cancelled, boxes from the commands alone (6 ms for 300 parts, 22 ms for 1000), partial answers at least 200 ms apart. Its admitted gaps (no coarse level, no selection or view order, no cancel, the page frozen during replay, triangle counts never measured) are the new work. Budget-fill (start low, upgrade by importance) makes the limit known in advance, which is the only way to have no slowdown to notice before lowering. The risk of lazy kernel building is the reason for the two phases.
