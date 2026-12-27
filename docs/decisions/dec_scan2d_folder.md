---
id: dec_scan2d_folder
kind: decision
status: accepted
origin: human
human_input: in_3766
date: 2026-12-27
---
# The 2D scan system lives in one folder, so it can be taken out

Scan part (part trace, line art, filled shapes, repeated shape) is the **2D system**, a trial, in `app/src/scan2d/`. It works as it did.
Its README lists how to remove it. A separate approach is to be tried for 3D.

The AI's choices: layer folders inside it, held to the same rules by `tools/check_layers.py`, which also lets only `main.ts` import from it;
`platform/photo.ts` stays outside (Carve face uses it); translated texts stay in `app/src/locales/`. "Tag" was taken to mean naming it: no
git tag was made.

## Rationale

The approach may not work out; removing it should not disturb the rest.
