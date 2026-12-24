---
id: dec_backup
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_2729, in_2730, in_2749, in_2750
date: 2026-12-13
depends_on:
  - dec_save_on_every_edit: the browser store it writes at each edit is now only the temporary copy; this is what keeps work safe when the server cannot be reached
---
# While the connection is lost, changed projects are backed up to a file in Downloads

**Asked and decided (`in_2729`):** people clear the browser's storage, so it is a temporary copy; the server is home. When the server cannot be reached and projects have changes that neither it nor an earlier backup holds, they are put in a file on the person's own disk, in every browser (not only Chromium).

## What is done
1. **When:** from the moment the connection is lost (`navigator.onLine` false, or projects waiting for the server) and a project has a change no backup holds and no server has. It ends when the connection is back (the server then has them).
2. **What:** only those projects. One project is its own `.cad.json`; several are one `.zip` (`operation/zip.ts`, written by hand, files stored) with a `backup.json` listing them. Names carry the date and time, so no backup overwrites another in Downloads.
3. **Memory:** for each project the time of the change last put in a backup (`platform/backup.ts`, in the browser's small store). A cleared store forgets it, and the next backup is of everything. ⋯ then Open then "Back up all projects (zip)…" makes a backup of all of them on request.
4. **Leave first:** the first time, the bottom bar asks "Let the app put a backup in your Downloads folder by itself while this lasts?" (Allow / I will do it). Allowed: a backup is made 15 s after the last change, at most once a minute, and said in the bar; the first time it says to choose Allow if the browser asks about several downloads. Declined: the bar keeps a **Save backup** button for as long as the need stands.
5. **A page cannot know** whether a browser let an automatic download through: the words in the bar are the only check, and the button is always the fall-back.

## Also built (`in_2730`)
- **The restore question** ("Restore your last session?") is gone except where the copy holds something the project store does not: the page stopped on a step (the bar asks "Open the project without that step?", `dec_frozen_page_recovery`), or work with no project of its own. Otherwise the copy is let go and one line says where projects are (⋯ then Open).
- **Persistent storage** is asked of the browser once the first project is written.
- **A refused write** (`status` is `unsaved`): the bar says the browser could not keep the work and offers **Save file** (the project as a file), whatever the connection. Leaving the page asks, as for any unsaved work.
- **Storage nearly full** (over 80% of the quota): one line says to delete projects or save files.
- **At the start**, projects older than three days that are in no backup and have no server copy are named in one line, with the way to back them up (⋯ Open, Back up all projects).

**At the merge (`in_2737`).** Back up all projects (zip)… was a row of `interaction/appmenu.ts` (`openRows`, with Browse files…) and is a keyboard action of the Settings page (no key at first), as every command of the ⋯ list is (`in_2705`, `dec_settings_page`).

**Moved to Save (`in_2749`, `in_2750`).** It is a file going out, so it is no longer a row of Open: it is a format of the Save… window, **All projects (zip)** (also in the Save window of a sheet), with a note and no other field, dimmed with "no project kept yet" when none is. Its key (Back up all projects) opens the Save window at that format. The behaviour of the backup is unchanged.

## Not decided
- With no server yet, the trigger for a backup is the browser being offline; what the server does with the local copies (kept as a cache, least recently used dropped, `dec_save_on_every_edit` item 8) is not built.

## Rationale
A browser's storage can be cleared by the person or the browser at any time, so it cannot be the only safe copy. A file on the disk is the one thing the page can make that survives that, in every browser, with no dependency: a download. A zip of only what changed keeps it to one file and one question, and remembering what was backed up keeps it from being a copy of everything each time. Asking before doing it by itself keeps a page from filling Downloads unasked.
