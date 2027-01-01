---
id: dec_compute_offload
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3981, in_3985, in_3996
date: 2026-12-30
depends_on:
alternative_to:
---
# One place decides what goes to the graphics card

**Decided (step one of `q_compute_offload`).**
- `app/src/shared/compute.ts` says whether the card may be tried, remembers which jobs it let down (for the visit), and runs a job with the processor to fall back on. Each feature keeps its own card and processor code.
- **A new job** adds its name to `CardJob`, keeps a processor version, and goes through `runJob` (asked and answered) or `setUpOnCard` (set up once, then used: give it a self-test).
- A pinned picture’s colours go through it too (job `pins`, `paint/pincard.ts`).
- The scan depth model (`scan3d/platform/depthframe.ts`) goes through it. Painting did too until paint became a lattice of dots on each triangle (`dec_spray_paint`): its brush is worked out on the processor, and the card only draws it.
- `?gpu=off` or `=on` in the address says it for every job.

**Step two (`in_3996`).** Scan to Impression's surface, mesh, shape finding and line finding run in a thread of their own (`scan3d/compiler/build.ts` the work, `scan3d/thread.ts` and `worker.ts` the two ends), on the processor. Where no thread can be had, or it fails, the page does the work as before. Left on the page: cutting the photo out and laying it flat at **Make 3D**, and the small moving shape shown while the depth is read. The 2D scan already had its own thread.

**The AI's choices, not said by the owner.** The names; that a brush that failed once is not tried again until the page is loaded again (it was tried at every entering); no size threshold until a job needs one.

## Rationale
The two users of the card each probed and fell back their own way; a third copy would drift.
