---
id: dec_work_placement
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1823, in_1829
date: 2026-12-03
depends_on:
  - prin_tradeoff_order: the table is the result of that method, so a change to the method or its bands reopens it
  - dec_server_is_home: this fills in what that entry left open (what exactly runs where)
alternative_to:
---
# What runs in the browser and what runs on the server

The human asked for the placement table to be run through the worksheet (`in_1823`) and **accepted it** (`in_1829`). It is the AI's pass; **the numbers are estimates, not measurements**, and the table is a rough guideline: it is to be looked at again when a measurement or a cost changes (the size where a rebuild escalates, the cost bands). Bands are 0 to 4, lower is better: **Q** quality (how bad for the person), **P** protection (what a copier gets from what this placement alone leaves on their machine), **C** cost (share of the plan price per active user per month). Method: `docs/business/decision_worksheet.md`.

| Work | In the browser | On the server | Result and the step that decided it |
|---|---|---|---|
| Camera, hover, picking, selection | Q0 P0 C0 | Q3 P0 C2 | **Browser.** The server is dropped by the quality floor (every hover waits on the network) |
| Sketch drag, constraint solving, drag previews | Q0 P1 C0 | Q3 P0 C2 | **Browser** (floor) |
| Drawing the scene | Q0 P0 C0 | Q3 P0 C4 (streamed pictures) | **Browser** (floor) |
| Undo, redo, measuring | Q0 P0 C0 | Q2 P0 C1 | **Browser** (two bands of quality) |
| Exact rebuild after an edit, small or medium model | Q0-1 P3 C0 | Q1-2 P3 C2 | **Browser.** The step engine and the stable-reference code ship to the browser anyway (previews, picking), so moving the rebuild protects nothing: P is the same, quality decides |
| Exact rebuild, a very large model | Q3 P3 C0 | Q1 P3 C2 | **Server, on escalation** (the browser's option is dropped by the floor). The size where this starts is to be measured, with the render ladder |
| Small STEP, STL or 3MF import and export | Q0 P0 C0 | Q1 P0 C1 | **Browser** (also a constraint: the exit must work in the browser, `dec_server_is_home` rule 6) |
| Large or legacy import (a large STEP, a huge mesh to repair) | Q3 P0 C0 | Q1 P0 C1 | **Server** (floor: memory, hangs) |
| IGES import and export | Q1 P0 C0 | Q1 P0 C1 | On the bands: **browser** (cost breaks the tie). **Exception, 3 (upkeep) and 6 (not yet): the direction is the server** (`dec_server_is_home`), to drop the rebuilt kernel; the rebuilt kernel stays until the server path exists. Reopens when the server path is built, or when upstream offers IGES |
| Mesh restore (finding planes, cylinders, cones in a mesh) | Q2 P3 C0 | Q1 P0 C1 | **Server** (better quality, and protection) |
| Small mesh smoothing and repair by standard methods | Q0 P0 C0 | Q1 P0 C1 | **Browser** |
| Proxies and detail levels for big assemblies | Q2 P0 C0 | Q1 P0 C1 | **Server**, built once at import and cached in the browser (better quality) |
| Display mesh of the model being edited, rebuildable caches | Q0 P0 C0 | Q1 P0 C1 | **Browser** |
| Routes, heavy (toolpaths, flask and gating, nesting) | Q3 P4 C0 | Q1 P0 C2 | **Server** (floor, and protection) |
| Routes, light analyses (draft map, undercut and wall checks) | Q0 P3 C0 | Q1 P0 C1 | **Server** (one band worse on quality is allowed for three bands of protection) |
| AI | not possible | Q1 P0 C3 | **Server** |
| A maker's creation tool on published formulas (gears, pistons) | Q0 P0-1 C0 | Q1 P0 C1 | **Browser.** If a maker comes to rest on curated data or an unpublished method (P2 or more), the worksheet moves it |
| Reference repair after a failed rebuild (diagnosis and suggestions) | Q1 P2-3 C0 | Q1 P0 C1 | On the bands: **server** (equal quality, protection decides). **Exception, 1 (a trust moment) and 5 (learn first): the browser first**, so a repair works on a poor connection at the moment a person is most frustrated. Reopens when the diagnosis is built and shown to be valuable and copyable |
| Save, history, versions, sharing, collaboration, backups, thumbnails, the parts catalogue | | | **Server**: decided (`dec_server_is_home`) or only possible there; a thumbnail is made once on saving and cached |
| The entitlement check | | | The server issues the token, the browser reads it (`dec_protection_stack`) |

**The human's answers (`in_1825`):** upkeep stays unscored for now (cases like IGES are decided by the human as exceptions); light route analyses on the server are accepted; the scoring is a rough guideline, with seven named exceptions (`prin_tradeoff_order`, approved in `in_1827`), used here for IGES and for reference repair; the table was then accepted (`in_1829`).

## What running it showed

1. **The interface layer and the engine stay in the browser, and their protection stays weak** (P up to 3 for the stable-reference code, shipped to every user). The worksheet cannot change that; the moat has to come from the server's parts (routes, mesh restore, AI, the data), from trust, and from speed of improvement. This agrees with `dec_positioning_and_market`.
2. **Moved to the server by the rule:** very large rebuilds, large and legacy imports, mesh restore, proxies, routes (heavy and light), AI, reference repair, and everything stored.
3. **A gap in the method, found and fixed in the worksheet:** protection must be scored by what the placement alone keeps off the machine. First I scored the rebuild's P as 3 on one side and 0 on the other, which would have sent every rebuild to the server for the protection of code that ships anyway.
4. **IGES is the one place the bands and a decision disagree.** On the bands it stays in the browser (it works today); the human's direction (`in_1816`, `in_1817`) is the server, to avoid a rebuilt kernel and its legal and build upkeep. **Upkeep (engineering and legal, once or yearly, not per user) is not a band.** Choices: leave it unscored and let the human decide such cases (as for a close call), or add upkeep to the cost criterion. Open.
5. **The size where a rebuild escalates is a number to measure** (the render ladder's measurements are the place), not to guess; the quality bands for the server also depend on real network times.
6. **The cost bands rest on a guess** of what a server rebuild or a job costs per active user (a rough sum: about an hour of editing a day is a few CPU-hours a month, perhaps 5 to 20 % of $5): `q_cost_per_user`.
7. **Two things the rule cannot settle:** the browser and the server must give the **same answer** (the same OpenCASCADE version and tests that compare them), and **how good the network is** for people who use a poor one (which moves the server's Q).

## Rationale

The table applies the method the human approved (`prin_tradeoff_order`) to the question the human raised (`dec_server_is_home`: what exactly is the boundary), so each row's reason can be re-read and each number argued with. It was accepted by the human (`in_1829`) as a rough guideline with its estimates marked as estimates.
