# Walkthrough scripts of 2026-12-12 (`in_2689`)

**Meant to learn:** what a user coming from another CAD program hits in `app/`, by driving the real page with clicks, drags and keys only.

**What it learned:** `docs/reviews/migrant_walkthrough_2026-12-12.md` (173 findings, each tried twice).

**What is here:** the scripts and saved models of the eight testers (`sw`, `f360`, `onshape`, `precise`, `print`, `change`, `multi`, `laptop`) and of the second tester of each (`*-verify`), kept so a finding can be replayed when a fix is checked. `lib.mjs` is the shared driver. Pictures are not kept (`.gitignore`).

**To replay one** (a page check: only when the human has authorized it, `CLAUDE.md`): start the app (`cd app && npx vite --port 5173 --strictPort`), then `node prototypes/walkthrough-2026-12-12/<tester>/<script>.mjs` from a machine with Playwright's Chromium. The scripts were written against commit `535e2318` at 1400x900 and click by screen coordinates, so a change of layout moves their targets; paths inside them are absolute (`/home/user/cad/prototypes/walkthrough-2026-12-12`). They only read `window.__cad`; nothing is changed through it. Throw-away code: nothing here is imported by the app.
