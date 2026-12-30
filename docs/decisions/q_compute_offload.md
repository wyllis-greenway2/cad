---
id: q_compute_offload
kind: question
status: open
origin: ai-unreviewed
human_input: in_3981
date: 2026-12-30
depends_on:
alternative_to:
---
# Which work goes to the graphics card, and through what

**Asked (`in_3981`).** When to use the card, how to know what the person has, how to fall back, central or distributed, what to change now and how to write new things.

**Steps one and two are decided and built: `dec_compute_offload`. The rest is still open.**

**Before step one.** On the card: the view (WebGL2), the paint brush (`paint/ui/gpu.ts`: self-test, then processor on any fault), the scan depth model (`scan3d/platform/depthframe.ts`: WebGPU in a sealed frame, same picture again on the processor on any fault). On the page's own thread: scan image processing (`scan3d/compiler`) and sculpting (`math/sculptmesh.ts`). Each of the two card users probes and falls back its own way.

**The AI's proposal (not approved).**
- **One place decides, each feature does its own work.** A small module (under `platform/`) holds: what this device has (probed once), which jobs have failed this visit, a switch to force the processor, and one runner for a job.
- **A job** names: a processor version (required), a card version (optional) with a self-test, the size from which the card is worth trying, and a check that the answer is sound. The runner tries, checks, and on any fault runs the processor version and leaves the card alone for that job.
- **Which way to the card:** WebGL2 for work on what is drawn (it shares the view's buffers); WebGPU for new heavy work apart from the picture, never required.
- **Worth it** means many independent small calculations (roughly 100,000 or more), no change to which triangles exist, and the result staying on the card or small to read back; then confirmed by timing both.
- **Never on the card:** anything that history replay must repeat exactly (the exact kernel, the constraint solver, mesh booleans).
- **Order:** (1) the module, with painting and depth moved onto it, no visible change; (2) scan image processing off the page's thread; (3) time the candidates on real files; (4) card versions only where the timing pays. Sculpting splits and joins triangles under the brush, so it is a poor first candidate.

## Rationale
Two features already repeat the probe and fallback; a third copy would drift. The card's memory and speed cannot be asked reliably from a web page, so trying and checking is the only dependable test.
