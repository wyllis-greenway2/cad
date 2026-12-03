---
id: dec_server_is_home
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_1816, in_1817
date: 2026-12-03
depends_on:
  - inv_kernel_boundary: the kernel is reached only through a plain-data interface, so work can be done by a worker in the browser or by a server behind the same interface
  - prin_work_never_hostage: a lapsed account keeps its files and its export, which the server must still serve
alternative_to:
---
# The server is the home of a person's work; the browser does what must be fast

The human said that "local first" was right for the prototype and that production should put on the server everything that does not need to be local for speed (`in_1816`), and agreed to the AI's restatement (`in_1817`): 

1. **The server is the home.** A person's models, history and sharing live on the server, so they follow the person across devices and can be backed up.
2. **A save is not finished until the server confirms it, and the browser keeps a safety copy until then**, so a dropped connection or a closed tab loses nothing. (The lost-work complaints about other programs were failed syncs, not cloud storage: `docs/business/market_research.md`.)
3. **Offline is a short, defined grace period**, not a promise of long full offline work (`dec_protection_stack`, the entitlement token).
4. **The "local-only mode for sensitive work" is dropped** for now (`in_1817`: "we can always add it as a future feature").
5. **A server job on stored files exposes nothing new**, so legacy and heavy conversions may run there. **Direction: IGES import and export on the server** (`in_1816`, `in_1817`), which would let the app use the stock kernel package and drop the rebuilt one (and the recipe delta in `tools/kernel-build/`). **Until that server path exists the rebuilt kernel stays**, since IGES is a base feature (`in_1814`).
6. **The basic exits stay able to run in the browser** (STEP, STL, 3MF), so a person can still leave if the service ends (`prin_work_never_hostage` rule 8).

What exactly runs where is the next question (`dec_work_placement` when it is decided).

## Rationale

Production is a service, not a prototype: models are stored on the server whatever else is decided, so the server doing conversions on them costs no privacy. It also lifts the browser's limits on memory and cores for heavy work, puts valuable work out of reach of copying, and keeps the interaction (dragging, previews, picking) in the browser where the frame budget demands it.
