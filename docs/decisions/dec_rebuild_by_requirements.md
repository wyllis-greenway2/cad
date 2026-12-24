---
id: dec_rebuild_by_requirements
kind: decision
status: accepted
origin: human
human_input: in_1396, in_1444, in_3382
date: 2026-11-21
depends_on:
  - prin_function_over_form: a section is finished only when it is correct, before the next begins
---
# The app is rebuilt from scratch, one section at a time, each starting with written requirements

**Stopped on 2026-12-05 (`in_1888`, `dec_refactor_old_app`):** no further section is built this way; the old app is kept and made production ready in place. What was built under this entry (`next/`, its requirement lists and the entries that depend on this one) stays as a reference for approaches. **`next/` removed on 2026-12-24 (`in_3382`)** because sessions kept building in it; a copy is on the branch `archive/next-rebuild`, for reference only. The text below is what was decided on 2026-11-21 and how the work was done until then.

The human decided (`in_1396`): start again from nothing, section by section, and for each section first **write down what really matters** (from what the human said while the prototype was built, which is kept in `docs/human-input.md`, and from how the current app behaves), then **build a prototype of it and iterate by hand** until it is in a state the human wants to keep, and only **then write the tests against the requirements** (`in_1444`: no tests before that; they would pin down what is still changing), refining the requirements as the prototype settles, until the written requirements and the app agree and the human is satisfied. Only then the next section. The requirements are kept in the new build. The first section is the world view and camera (`docs/rebuild/world_view_requirements.md`).

An earlier from-scratch start (`next/`, `in_1394`) was dropped (`in_1395`) because the world view lacked much of what the refined one had; its camera maths, input mapping and tests are in git at commit 42139c56 and can be reused once the requirements are agreed. The old app (`app/`) stays in place as the reference until sections replace it, and is parked at the branch `prototype-v1`.

## Rationale

The first attempt failed for want of a list of what mattered. The human's own words, recorded as the prototype grew, are that list. Writing it down first and testing against it makes "perfect in that area" checkable, and keeps behaviour the human refined from being lost or silently changed.
