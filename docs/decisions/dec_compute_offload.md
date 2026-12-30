---
id: dec_compute_offload
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3981, in_3985
date: 2026-12-30
depends_on:
alternative_to:
---
# One place decides what goes to the graphics card

**Decided (step one of `q_compute_offload`).**
- `app/src/shared/compute.ts` says whether the card may be tried, remembers which jobs it let down (for the visit), and runs a job with the processor to fall back on. Each feature keeps its own card and processor code.
- **A new job** adds its name to `CardJob`, keeps a processor version, and goes through `runJob` (asked and answered) or `setUpOnCard` (set up once, then used: give it a self-test).
- Painting (`paint/ui/gpu.ts`) and the scan depth model (`scan3d/platform/depthframe.ts`) go through it.
- `?gpu=off` or `=on` in the address says it for every job; `?paintgpu=` for the brush alone, as before.

**The AI's choices, not said by the owner.** The names; that a brush that failed once is not tried again until the page is loaded again (it was tried at every entering); no size threshold until a job needs one.

## Rationale
The two users of the card each probed and fell back their own way; a third copy would drift.
