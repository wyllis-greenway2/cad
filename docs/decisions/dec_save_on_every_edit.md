---
id: dec_save_on_every_edit
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2574, in_2575
date: 2026-12-11
depends_on:
  - dec_server_is_home: this is the browser's half of it (the safety copy until the server confirms, the grace period offline) and the shape the server plugs into
  - dec_open_and_survive: replaces its one-slot browser copy (item 3) with a copy per project that is written at each edit
  - prin_history_additive: the project is an append-only list of commands with a cursor, which is what makes a merge of offline edits possible at all
---
# Every edit is saved; opening or closing never loses work

**Asked (`in_2574`), approved (`in_2575`):** the two blockers of `docs/reviews/customer_walkthrough_2026-12-11.md` that lose work (a file opened over unsaved work, a file saved rolled back) are met by the program saving on every edit, so a tab can be closed or another file opened at any moment; built as far as a backend can be plugged in, with offline (local-only) edits in mind. **Plan:**

1. **A project has an id and lives in a store** (`ProjectStore`, `platform/store.ts`): `list()`, `get(id)`, `put(id, text, baseRev)`, `remove(id)`; each project has a name, a `rev` (a counter the store gives) and the time of its last change. Two implementations behind one interface: the browser's (IndexedDB; the first, built now) and the server's (later; a plain HTTP or WebSocket client of the same four calls). Nothing outside the store knows which it is (`inv_kernel_boundary` is the same idea for the kernel).
2. **Saved at each edit, not 1.5 s after the last of a run** (a short batch of a few hundred ms so a drag is one write, never longer): to the browser's store first (the safety copy, always), then to the server's when there is one. The page shows one small state: *saved* / *saving* / *waiting for the connection (n edits kept here)* / *needs a decision* (rule 5).
3. **Opening a file never replaces the work: it makes another project in the store** and switches to it; the one left stays, saved, in the project list (⋯ → Projects, with the last-changed time) and one undo-free way back. Closing the tab asks nothing, because nothing is unsaved (a `beforeunload` question appears only while the state is *saving* or *waiting*, when something is not yet safe). New, Import of a project and drop all go through this one door (`openProject`).
4. **Offline:** edits go on being written to the local store with the last `rev` the server confirmed (`baseRev`) and a queue of the ones it has not seen. On reconnect the queue is sent; the server accepts it if `baseRev` is still its head (the usual case: one person, one device at a time).
5. **A conflict (the server's head moved while this device was offline, as when two devices were used):** the project is a list of commands, so the two tails after the common prefix are the two sides. v1 does not merge: it keeps both, the server's as the project and this device's as a copy "name (this device, date)", says so, and the person picks. A command-level rebase (replaying this device's tail on the other's, which `dec_insert_step` already does for an insertion) is a later step, once the list shows how often it is wanted.
6. **A project's file keeps its cursor and, from now on, whether the history is rolled back** (the second blocker: a file saved with the cursor before the end opens as the saved session did, inserting on; built, `operation/file.ts`), so a saved or synced project reopens as it was left.
7. **The browser copy is the same format as the file** (`operation/file.ts`), so Export stays the person's own exit (`dec_server_is_home` rule 6) and the store holds nothing the file does not.
8. **Not decided here:** accounts and sharing; the server's wire format and its auth; how long the browser keeps a project the server has (proposed: until the server confirms, then as a cache, least recently used above a size).

## Built (2026-12-11; typecheck only, nothing run, not seen in a page)
- `app/src/platform/store.ts`: `ProjectStore` (the four calls), `createMemoryStore` (stands in for a server: refuses a stale `baseRev`, can be set `down`), `openBrowserStore` (IndexedDB, database `cad-projects`).
- `app/src/platform/projects.ts`: `createProjects({local, remote?})`: `edit` (written 300 ms after the last change), `begin` (leave this project, writing it first, and start another), `flush`, `resume` (send what the server has not seen: at page open and on the browser's `online`), `list`/`load`/`remove`, `status` (`saved`/`saving`/`waiting`/`unsaved`) and `unsafe`. The conflict rule of item 5 is in `keepBoth`.
- `main.ts`: every adopt of another project (import, drop, restore, a chosen project) goes through `begin`; ⋯ then **Projects…** lists the stored projects; a small word at the top says the state; `beforeunload` asks only while `unsafe()`. `remote` is not plugged in (no server yet); `__cad.projects` is the hook for checks.
- `operation/file.ts`: a project opened with its cursor before the end opens inserting (item 6).
- **Still the old way, on purpose for now:** `platform/autosave.ts` (one localStorage slot written at `pagehide`, with the "page stopped on this step" mark of `dec_frozen_page_recovery`) runs beside the store; unifying them is open. **Not built:** a server `ProjectStore`, deleting a project from the list, a size limit on the browser's copies, a command-level merge (item 5's later step). **No test written** (not asked); `autosave.test.ts` and the ⋯ list's test (`appRows` gained a row) are for a testing session.

## Rationale

`dec_server_is_home` already says a save is finished when the server confirms and the browser keeps a safety copy until then. What the program has now is one slot (`autosave.ts`) that a second project overwrites, which is exactly the walkthrough's loss. A store with one id per project removes the loss for any order of opening and closing, and the same four calls are the whole of what a backend has to offer, so building the browser's side first is not work to throw away. Offline needs only the `baseRev` and a queue, because the project is append-only; keeping both sides on a conflict is the one choice that cannot lose work, which is why it comes before any smarter merge.
