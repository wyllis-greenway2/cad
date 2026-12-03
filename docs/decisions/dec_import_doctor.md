---
id: dec_import_doctor
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1804, in_1805, in_1807, in_1809
date: 2026-12-03
depends_on:
  - prin_work_never_hostage: "no silent changes", "never degrade" and "keep the original" are the rules this flow carries out
alternative_to:
---
# An import flow that checks, repairs, reports and never hangs

The human asked for an import flow that sets the unit, can remesh (upscale) an STL and can turn it into a real solid, with mesh repair, a fix for slow imports and a fix for silent loss (`in_1807`); approved with the AI's design (`in_1809`). **Direction only: nothing is built.** It changes the current limits written in `dec_import_mesh` and `dec_exchange_gaps` (STL always in millimetres; holes over 64 edges and non-manifold meshes refused; meshes over 12,000 triangles reduced) and answers `q_mesh_body` in direction.

**Steps:** (1) detect what the file really is (done today); (2) **units:** ask with a smart guess (for an STL show the size both ways and warn on an implausible one; a STEP or 3MF states its own unit); (3) **check and repair** with the problems shown on the model; (4) **choose:** keep as is (a mesh body, exact), make a smoother mesh, or make an editable solid (`dec_mesh_restore`); (5) **a report.**

**Keep the original** file inside the project, so every choice is undoable and re-runnable with other settings or a better engine, and a large mesh is exported as it came.

**Repair, in three levels:** safe and automatic but reported (weld points, drop zero-area triangles, consistent orientation, small holes); needs a look (large holes, non-manifold edges, internal faces, loose pieces: shown highlighted, with a fix or "leave it"); never silent.

**Slow imports** (causes from the records and from OpenCASCADE's known behaviour; not profiled): a mesh becomes a solid with a face per triangle (measured about 1 ms a triangle), and every later step touches every face; STEP healing is costly; the browser's memory is limited. **Make it succeed:** a background job in the worker with stage progress, a time estimate from measured rates and a Cancel; a fast mesh preview at once while the exact solid builds (the render ladder's idea, `dec_render_ladder`); cache the built solid in the project; try a fast healing path first; import each solid of an assembly separately and load parts you are not touching lazily; **a guaranteed fallback: a mesh body** (view, measure, move, print, export at full detail), converted to a solid part by part when wanted; say the size we handle well and what to do beyond it.

**Silent loss: accounting.** A ledger from file to result: what the file declares (solids, faces) against what was built; anything skipped or failed named, and where; an independent check of volume, area and bounding box against the file's own mesh, with a visible warning when they disagree; unknown entity types named; a set of difficult real files in the tests.

## Rationale

The research found the same headaches everywhere: no units in an STL, broken meshes, imports that hang on big files, geometry missing with no message (`docs/business/market_research.md`). Each fix here is a promise the competitors do not make, and most are polish on what exists. The mesh body is the one safe answer to "make it succeed even if slow".
