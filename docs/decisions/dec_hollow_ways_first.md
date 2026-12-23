---
id: dec_hollow_ways_first
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2297, in_2298, in_2299
date: 2026-12-09
depends_on:
  - dec_hollow: the wall is made by the first of four ways of offsetting that gives a solid of the right size; this changes only the order they are tried in
  - dec_speed_rules: extends rule 5's "the way that last worked goes first" from a rough answer to every answer
---
# Hollow: the way that worked for this body is tried first, in every answer

**Measured (`in_2297`, the human's `model_65`, node, one run):** the hollow took 4015 ms in its first way (sharp corners, `Intersection`), which the kernel then rejected (a sliver on a body with rounds and pockets); the second way (`Arc`, intersection flag) took 329 ms and was kept. The first way's failure was most of the 9.4 s the page waited.
**Built:** `thickSolidChecked` keys the way that worked by the body it offered (its volume, the open-face count, the sign of the thickness) and tries it first in every answer, rough or whole; the rest follow in their old order, and every way is still checked by `fits`, so a way that stops working falls through. Before, only a rough answer did this and a whole answer always began with sharp corners. The first hollow of a body in a session still pays for the failed way once; Across reloads (`dec_speed_audit_fixes`, `in_3172`, `platform/way-store.ts`) a way is kept only for one hollow (the body's volume, edge places and face areas, the thickness, the open faces) and only when the usual order found it, so a reload makes the same wall as a fresh browser, sooner; it is dropped with another build of the kernel and with the cache. On the fixture `hollow-pockets` a second open took 2.1 s against 12.2 s (node).
**Cost, said plainly:** which wall a body gets can now depend on what was made before (a body that once needed rounded corners keeps getting them at other thicknesses where sharp ones would have worked). The sharp way is tried again only for a body the kernel has not seen.
**Not built (asked about, `in_2299`):** a ghost preview of the wall from the offset faces; see the discussion in the handoff.

## Rationale

The measured time is a failed attempt, not the work that makes the wall. Trying the way that worked last removes it for every drag after the first and for the whole answer after release, without changing what is checked.
