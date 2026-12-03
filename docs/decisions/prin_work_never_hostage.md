---
id: prin_work_never_hostage
kind: principle
status: accepted
origin: ai-proposed-human-approved
human_input: in_1809, in_1799, in_1801, in_1802
date: 2026-12-03
depends_on:
alternative_to:
---
# A person's work is never held hostage

Proposed by the AI from the research and the human's words, approved by the human (`in_1809`; the open file format is **not** part of this, it is `q_open_file_format`):

1. **Files are theirs and private by default.** A plan change, a lapse or a cancellation never makes a file public and never takes it away.
2. **A lapsed account is read-only, never locked out.** Opening, viewing, version history and **full-quality export** keep working after a trial ends, a subscription lapses or it is cancelled. (The baseline to beat is Fusion's "Basic Access": `docs/business/market_research.md`.)
3. **Output is never degraded.** An export is the model that was made: no coarse mesh, no watermark, no reduced detail to push an upgrade. Export of every format the app supports is part of the base plan.
4. **No silent changes.** Every change the app makes to a person's file (a repair, a reduction, a unit assumed, something left out on import) is reported, and the original is kept so the change can be undone or redone differently (`dec_import_doctor`).
5. **A module gates making new things, never anything that exists** (`dec_modules_model`).
6. **The base only grows.** A feature in the base plan when a person signed up is never moved out into a module later.
7. **You can sell what you make.** No revenue caps, no "personal use only" licence cliffs.
8. **If the company ever stops, there is notice and a way out:** time and tools to export everything. (Whether the file format is also open and published is undecided: `q_open_file_format`.)
9. **Private by default for data use:** no use of people's files to train AI without an explicit opt-in; real deletion when they delete.

## Rationale

These answer the specific harms found in the research (`docs/business/market_research.md`): Shapr3D's coarse free export, format paywalls, Fusion's inactive documents and lost cloud saves, Onshape's public documents, SolidWorks Makers' revenue cliff and files that open only with their licence, features removed after people relied on them. Each rule is a promise that costs the company little (local work and exports cost nothing to give) and is what a customer remembers.
