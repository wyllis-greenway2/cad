# CAD: working agreement

A parametric solid modeler: real CAD (exact geometry, exchange with other CAD programs, history); 3D printing is one thing it makes (`dec_scope_real_cad`, `in_1472`). Vision, target user and scope were first written in
`docs/origin/CAD_Blueprint.original.md` (written by the human owner, kept untouched).
Current decisions live in `docs/decisions/`. This file is the short version of how we work.

## Where the code is (read this before touching anything)
- **`app/` is THE app.** All product work (features, fixes, UI) goes in `app/`. `bash tools/preview.sh` runs it. `dec_refactor_old_app` (`in_1888`, 2026-12-05): the old app is kept and made production ready in place.
- **`next/` is a frozen reference, NOT the app.** It is the from-scratch rebuild that was stopped (`dec_rebuild_by_requirements`, "Stopped on 2026-12-05"); it stays only for approaches worth copying. Do not add features to it, do not build new work there. `prototypes/` are throwaways.
- If a request says "the app", it means `app/`. If unsure which tree a file belongs to, ask before writing.

## Testing: never run tests on your own; the human asks for a testing session (`in_1773`, read this first; the detail is rule 12)
- **Do not run tests, dev checks or page checks** after a change, before a handoff, or at any other time, unless the human has asked for a testing session. Do not start the browser, `npm test`, `npm run checks`, `checks:all`, `test:browser` or `tools/affected_tests.py` yourself. A fix is checked by reading it, by `npm run typecheck` (a compile, 5 s), by `python3 tools/check_docs.py` (the record), by `python3 tools/check_i18n.py` (a read: every text people read is registered for translation in `app/src/locales/`, `dec_languages`), and, when a string the person reads was written or changed (a tooltip, a message, a tutorial sentence, a ring item name), by `python3 tools/check_words.py` (a read of the files: the text stays within its limits, `dec_words_brief`), nothing more.
- **When a check is authorized, run it targeted, never the full set** (`in_2294`): "run a targeted page check on that", "run that test" or any other go-ahead for a check means only what it names and what bears on the change (the test files of the area, the one page check or script for the case, `typecheck`, `check_docs`, `check_spec`). The whole `npm test`, `npm run test:browser`, `npm run checks` and `checks:all` are run only when the human asks for full tests ("run the full tests", "run a testing session" with no narrowing word). An authorization for one case does not carry to the next; ask again.
- **Write tests when asked, and write them to be run later**: a test names the requirement rows it protects (`test("[K70] ...")`), the row's test column says `unit` or `browser`, and `python3 tools/check_spec.py` (a read of the files, not a run) is the one check of that. Never run what you wrote to see it pass, unless the human has asked for the testing session that includes it.
- **A testing session** is when the human says so (for example "run a testing session", "check for regressions"): then run, one at a time and in this order, `python3 tools/check_docs.py`, `python3 tools/check_spec.py`, `python3 tools/check_words.py`, `npm run typecheck`, `npm test` (unit, about 3 s), `npm run test:browser` (the requirement rows in a real page, about 6 minutes, `--test-timeout=600000`), `npm run checks` (the dev checks, about a minute) and, if asked for the whole set, `npm run checks:all` (about 15 minutes). Report what failed, and for each failure say whether the code or the test is out of date; a test that checks what a session changed on purpose is brought up to date (`in_1384`), a failure in code is pinned in `docs/roadmap.md` and the human is asked. Never start a second browser run while one is going (they share a port).
- **What `app/` has (run from `app/`, `npm run <name>`):** `typecheck`, `test` (unit), `layers`, `manufacturing`, `unused`, and `check` (all of those one after another; run only in a testing session). `app/` has no `test:browser`, `checks` or `checks:all`: those names are `next/`'s. Page checks of `app/` are scripts run against `npm run dev`, one case at a time, only when the human authorises them.
- A check that fails on something you did not touch is pinned in `docs/roadmap.md`, not fixed on the spot (`in_1614`).

## Session start (every session, in order)
1. Read this file.
2. Read the **last entry** of `docs/handoff.md`, then `docs/roadmap.md`.
3. Run `python3 tools/check_docs.py`. Fix anything it reports before other work.
4. If the human has not said what to do, ask; do not guess from the roadmap alone.

## The record
- `docs/decisions/*.md`: one file per principle, invariant, decision or open question. Format below.
- `docs/human-input.md`: **verbatim** human input that steers the project (provenance record).
- `docs/sources/README.md`: index of every outside source read or looked up (status, rights, use, where recorded). Add a row when you read or look one up; the files of copyrighted sources are not kept in the repository.
- `docs/handoff.md`: append-only; one entry per session.
- `docs/origin/`: original human-authored documents. Never edit. Hashes in `SHA256SUMS`.
- `tools/check_docs.py` enforces the rules below mechanically. Never weaken it to make it pass.

## Rules
1. **Human input is recorded verbatim.** When the human gives a directive, preference, approval or
   rejection that steers the project, append it to `docs/human-input.md` in the same session, in their
   exact words (typos included). Never paraphrase inside a quote. Never invent or "tidy" human input.
   Never record an AI suggestion as a human decision.
2. **Provenance on every entry.** `origin` is `human` (the human decided or authored it),
   `ai-proposed-human-approved` (AI proposed, the human explicitly approved; cite the approving input in
   `human_input`) or `ai-unreviewed` (AI's own; the human has not reviewed it). An entry can be
   `accepted` only if its origin is one of the first two.
3. **AI recommendations stay `open` or `provisional` until the human approves.** A recommendation the
   human did not answer is not a decision. If unsure whether they approved, ask.
4. **Don't re-litigate accepted entries.** If you disagree, add or update a `question` entry and tell
   the human. Do not quietly build something that contradicts an accepted entry.
5. **Rationale is required** once another entry depends on this one (`## Rationale` section).
6. **`depends_on` only passes the causal test:** "would a change to the target force reconsideration of
   this entry?" Every link carries a one-line note saying why. Mere topic overlap is not a link. An
   accepted entry may not depend on an open question.
7. **Edit in place; git is the history.** Superseded or retired entries are changed or deleted, not
   kept as dead files. `alternative_to` marks a deliberately preserved Plan B.
8. **Look before you write.** Search `docs/decisions/` (grep) for related entries before adding one or
   before proposing code that touches the same area.
9. **Prototypes are free; production code is gated.** Anything under `prototypes/` may be built fast
   and thrown away with no prior decision. Prototype code is never imported by production code, and each
   prototype's README says what it was meant to learn and what it did learn. Code outside `prototypes/`
   needs an accepted entry behind it; otherwise propose it (as a `provisional` entry or a question) and
   ask. Promoting prototype work means rewriting or reviewing it first.
10. **Dependencies:** adding one means recording its license in `docs/licenses.md` first. No GPL or
    AGPL. LGPL needs the packaging care described there.
11. **Architecture invariants** (`inv_*` entries) are checked in code review and, where possible, by
    tooling. Violating one is a failed review.
12. **Session end:** append a handoff entry, run `python3 tools/check_docs.py`, commit, push to the designated branch. **No tests are run** (see the top: only in a testing session the human asks for). A test that checks what another session changed on purpose is brought up to date, not left failing (`in_1384`), in the testing session that finds it.
    For `next/` (frozen reference, see "Where the code is"; the rules below came from when it was the rebuild, `in_1711`, `in_1773`; they hold for `app/` too where they name a check that `app/` has):
    - *While you edit:* `npm run typecheck` (5 s) is the one thing you may run. A change that touches what everything shares (`main.ts`, the camera's wiring, the engine) is said in the handoff, so the human can ask for a testing session.
    - *A testing session* is the list at the top. `check_spec` (a test names the requirement rows it protects, `test("[C8] ...")`; no orphan tests, no unknown rows, no two sections claiming the same input; a new section reuses the human's inputs only by listing them in its claims, so a clash shows up) is a read of the files; the dev checks are not tests (`in_1444`: no browser, about a minute; a name filters, `npm run checks -- helpers`).
    - *What covers what* (page checks, `npm run checks:all -- <name>`): the camera out of and back into a straight view `exitzoom-browser`; the camera looking at bodies (pivot, Reset, scale-free axes) `camerabody-browser`; the View menu and the body's look `wireframe-browser`; a pick showing its handle, the whole body and its orb `autohandles-browser`; round and chamfer `round-browser`; a sketch on a face `face-browser`; the face tools from the ring `tools-face-browser`; extrude `extrude-browser`; the Move tool and its orb `move-browser`; undo and the step list `undo-browser`; a pull flush with a face `flush-browser`; the "..." menu and files `more-browser`; the sketch's tools `sketch-browser`, typed numbers `typed-browser`, arcs `arc-browser`, dragging parts `drag-browser`, the helpers while dragging `drag-hints-browser` (about two minutes), the tangent `tangent-browser`; marks on a sketch: bubbles `bubbles-browser`, dimension lines `dims-browser`, an offer's arrows `moves-browser`; nothing left over when something is taken away `leftovers-browser`.
    - The checks in a real page (`*-browser.ts`) are **scaffolding, not a gate** (`in_1614`): do not rewrite them each time the look or the layout changes, delete one that only pins a layout, and write a test against a behaviour only once the human has said it must survive (`in_1444`; `docs/rebuild/artifacts_to_preserve.md` lists the candidates). A check that fails on something you did not touch is not yours to fix on the spot: pin it in `docs/roadmap.md` and say so.

## Entry format (`docs/decisions/<id>.md`; copy `_TEMPLATE.md`)
Front matter, then a `# Title`, a body, and `## Rationale`. Id prefixes: `prin_`, `inv_`, `dec_`, `q_`.
Kinds: `principle` (could in theory admit an exception), `invariant` (zero exceptions, checkable),
`decision`, `question` (status `open`). Statuses: `accepted`, `provisional`, `open`.

## Git
Develop on the branch the session is assigned. Commits made by Claude carry Claude's attribution;
human-authored changes should be committed under the human's own identity.
