# FINDINGS: files, saving, export, import and data safety

Tester area `files`. App at http://localhost:5173/ (build 8f64cfc3 01-01_03:46), headless Chromium 1280x800, software GL.
Scripts and test files are in /tmp/claude-0/s/782312896254/scratchpad/t/files/ (helpers `h.mjs`, import driver `imp.mjs`, test-file generator `gen.py`, mesh checker `meshcheck.py`).

### files-01  Same project open in two tabs: the later tab silently overwrites the other tab's work (earlier `files-1`, still there)
- Severity: data-loss
- Steps: 1280x800, ONE browser context, two pages. Tab A: http://localhost:5173/ ; move to (500,450), press R, click (500,450), move (700,350), type 30 Tab 20 Enter, Esc, E, 15, Enter (a 30x20x15 box, 2 steps). Tab B: open http://localhost:5173/, "..." (1251,29) > Open… > Recents > click the project row. Tab A: C, click (800,300), type 12, Enter, Esc (3 steps, a circle). Tab B (not reloaded): R, click (300,600), move (400,650), 7 Tab 7 Enter, Esc. Reload tab A, Open… > Recents > the project.
- Expected: both edits kept, or a warning that the project is open elsewhere / was changed elsewhere, or tab B's work forked into a copy (dec_save_on_every_edit item 5 promises "keeps both versions", built for server sync only).
- Actual: the project has 3 steps, 8 lines and NO circle. Tab A's circle is gone. Neither tab ever showed a word (tab A's text when focused again: only "Sketch 2"). IndexedDB row went rev 6 (A's circle) -> rev 7 (B's rectangle without the circle).
- Reproduced: 2 of 2. Script: d3.mjs.
- Cause: platform/projects.ts `writeLocal` puts the whole text under the project id with no check of the stored `rev`/`changedAt` against what this page last read (platform/store.ts `put` increments rev blindly). There is tab detection for the autosave copy (main.ts:4315 `tabOpen`) but not for the project store.
- User impact: anyone who leaves the app open in two tabs or windows (very common) loses work without any sign. I would fix this before launch: at least a "this project is open in another tab" notice (BroadcastChannel) or refuse-and-fork on a stale rev.

### files-02  A project file with a negative cursor leaves the page on "Working the model out…" for ever; nothing can be done until a reload
- Severity: broken
- Steps: take any saved .cad.json, set `"cursor": -5` (test file t/cursor_neg.cad.json). Fresh page, "..." > Open… > Browse files… > pick it.
- Expected: "this project file is damaged" (as for `"cursor": "two"`), page stays usable.
- Actual: the spinner text "Working the model out…" stays (watched 40 s, main thread answers). After it, R / clicks / E / Ctrl+Z do nothing (history stays 0, a box drawn by keys is not made), nothing is written to the store. Only a reload gets out. No error in the console. A cursor that is too large (9999) is refused properly: "This project file does not replay: the replay and the file do not agree".
- Reproduced: 3 of 3 (imp.mjs timed out on it, hang.mjs, hang2.mjs). Screenshot: hang2-a.png
- Cause: app/src/operation/file.ts:70 `readProject` checks only `typeof f.cursor === "number"`; the range check (`cursor < 0 || cursor > commands.length`) exists only in `fromSettled` (file.ts:~108), so the ordinary replay path takes the negative cursor and the open never resolves.
- User impact: only a hand-edited or corrupted file does this, but the result is a dead page with no message; an open that neither succeeds nor fails should not be possible. Not a launch blocker alone.

### files-03  After a crash or a reload the page opens empty with no word that the work is kept (earlier `files-3`, still there)
- Severity: confusing
- Steps: fresh page, draw the 30x20x15 box, add a circle; (a) press reload, or (b) crash the renderer (CDP Page.crash on a persistent profile, 0.4 s and 3 s after the last edit) and open the app again.
- Expected: the last project reopens, or one line says "Your project … is in Open > Recents" with a button.
- Actual: empty scene, bottom bar empty, 5 s watched. The project IS in IndexedDB with all 3 steps (nothing lost, even 0.4 s after the edit), found only through "..." > Open… > Recents. main.ts `projectsHint` only speaks when a project is older than 3 days and not backed up.
- Reproduced: 4 of 4 (a1.mjs reload, d1.mjs, d2.mjs 3000, d2.mjs 400).
- User impact: after a crash a person sees a blank page and believes everything is gone. The data safety underneath is good; the missing sentence undoes it. I would add the line before launch (cheap).

### files-04  Storage full: the warning has an empty reason and gives no way out ("This project could not be kept in the browser: ")
- Severity: confusing (leads to data loss if ignored)
- Steps: fresh page; make the origin's quota equal to what is used (CDP Storage.overrideQuotaForOrigin; on a real machine: a full disk or a private window). Draw the box.
- Expected: "This browser's storage is full: your work is NOT being kept. Save it to a file now" with a Save button that stays.
- Actual: bottom bar reads exactly "This project could not be kept in the browser: " (nothing after the colon: the IndexedDB error has an empty message), with only a dismiss X and no Save button. The "..." menu's status line says "Autosave offline" (reads like a network matter). Good: leaving the page then raises the browser's "leave site?" prompt, and when localStorage still has room the next start offers "Work from last time was not kept in a project: … 3 changes … Restore it?". With localStorage full as well, a reload that is confirmed loses everything (as it must), so the one sentence on screen is the whole protection.
- Reproduced: 2 of 2 (d6.mjs idb, d6.mjs both). Screenshots d6-idb-1.png, d6-both-1.png
- Cause: platform/store.ts `put` catch returns `e.message` (empty for a transaction abort: `tx.error` is null/QuotaExceededError without text); main.ts prints it raw; projects.ts:58.
- User impact: the one moment the app cannot keep work, the message is half a sentence. Should be fixed before launch (small).

### files-05  Going offline shows "Backup lost connection to server. There is 1 unsaved file." although there is no server and the menu says "Saved"
- Severity: confusing
- Steps: draw the box; cut the network (context.setOffline(true)).
- Actual: within 1.5 s the bottom bar says "Backup lost connection to server. There is 1 unsaved file. [Save]". The "..." menu at the same moment says "Saved". Nothing was ever sent to a server (I watched every request: none leaves the page). "Save" downloads the project file. Everything else keeps working offline (extrude, STL and STEP export, autosave to the browser: checked, 4 steps kept).
- Note: the wording is the owner's own (human-input.md:12501), so this is not a bug; but "unsaved" next to "Saved", and a "server" that does not exist, will worry people. Also: a reload while offline gives the browser's "no internet" page, since the app is not installed for offline use (no service worker): the work is safe in the browser and is there when the connection is back.
- Reproduced: 2 of 2 (d7.mjs); main.ts:823.
- User impact: false alarm about unsaved work on every connection drop; not a blocker.

### files-06  STEP files in inches are labelled "As the file says: millimetres" in the import dialog
- Severity: confusing
- Steps: ?demo=box, Save… > STEP > Units: Inches > Save (inch.step; it has `CONVERSION_BASED_UNIT('INCH',…)`). Fresh page, Open… > Browse files… > inch.step.
- Expected: "As the file says: inches".
- Actual: the Units list reads "As the file says: millimetres". The import itself is right (40 x 20 x 20 mm, volume 15762.12 as exported), so only the label is wrong; but a person who trusts the label and "corrects" it to Inches gets a part 25.4 times too big.
- Reproduced: 2 of 2 (imp.mjs on dl3/inch.step).
- Cause: app/src/interaction/importunits.ts:10 tests for `LENGTH_UNIT() … SI_UNIT(.MILLI.,.METRE.)` before the inch test on line 12; every inch STEP file carries that SI line as the base of its conversion unit, so inches are never reported.
- User impact: wrong information at exactly the point where scale mistakes are made; easy fix.

### files-07  A damaged project file can show a raw program error
- Severity: cosmetic
- Steps: a project file whose `commands` holds `[null, 1, "x", {}]` (t/commands_null_items.cad.json), opened with Browse files….
- Actual: "This project file is damaged: Cannot read properties of null (reading 'mateNames')". Other damage is reported cleanly ("This project file is damaged", "not valid JSON", "is from a newer version (99)").
- Reproduced: 2 of 2. Cause: operation/file.ts:75 prints the exception text.
- User impact: none beyond looking unfinished.

### files-08  A project file with nonsense numbers opens as if fine and shows "Nothing in view"
- Severity: confusing
- Steps: a project file whose corner positions are `[null,"x",1e999]` (t/bad_numbers.cad.json), Browse files….
- Actual: "Opened a project saved by CAD build …", 6 steps listed, no body, a "Nothing in view: Reset camera !" note; the kernel reports `s_002: "This object has been deleted"`, `upstream x_s_002 failed`. No word that the file is damaged.
- Reproduced: 2 of 2 (imp.mjs). User impact: low (hand-damaged files only); values in a file are not checked for being numbers.

### files-09  "All projects (zip)" backup cannot be opened by the app
- Severity: confusing
- Steps: make two projects (draw a box; Open… > New project; draw a box). Save… > Format "All projects (zip)" > Save: cad-backup-2027-01-01-0529.zip (holds one .cad.json per project and backup.json). In a fresh browser profile: Open… > Browse files… > that zip.
- Expected: the projects come back into Recents (that is what a backup is for).
- Actual: "cad-backup-2027-01-01-0529.zip is not a file the app reads. It imports STEP, IGES, BREP, FreeCAD, STL, 3MF, OBJ, SVG, DXF and projects (.json)". The file chooser's accept list has no .zip. The person has to unzip by hand and open the projects one at a time. Also: with only one project the "zip" choice downloads a plain .cad.json (fine, but the label says zip).
- Reproduced: 2 of 2 (b1.mjs). User impact: the backup the app nags for ("There are N unsaved files [Save]") has no way back in. Not a blocker; a restore from zip is needed soon after.

### files-10  A long project name pushes the Recents list off the screen
- Severity: cosmetic
- Steps: open a project file whose name is long (240 characters: t/nnn….cad.json), then open two more; Open… > Recents.
- Actual: the panel grows as wide as the name, its left part leaves the window, "‹ Back" and the other projects' names are outside the screen; only their trash cans can be seen (screenshot nm-recents.png). The History panel's title is cut with "…" properly. The Save dialog also accepts a 400-character file name without a word.
- Reproduced: 2 of 2 (nm.mjs). User impact: small; clip the name with "…" as the History title does.

### files-11  Recents fills with look-alike rows (earlier `files-4`, still there in part)
- Severity: confusing
- Steps: (a) open the same .cad.json twice: two rows "model · 6 steps". (b) load http://localhost:5173/?demo=box: the untouched demo is stored as "Project 2027-01-01 05:28 · 2 steps" on every visit. (c) rows show name, steps and age only: no thumbnail, and the only rename is the title in the History panel of the open project (not from the list).
- Actual/Expected: as before. "New project" exists now and says "A new project: the one before is kept, ⋯ then Open opens it again" (good). Rename exists (History title, click) and handles blank names (ignored), odd characters (`a/b\c:d*e?"<>|` is kept as the name; the exported file becomes a-b-c-d-e-.cad.json). Delete asks "Delete project? … It is removed from this browser for good" (good), the open project has no trash can (good).
- Reproduced: 2 of 2 (r1.mjs, b1.mjs, rn.mjs, d4.mjs).
- User impact: after a week of use the list is hard to read; thumbnails or "opened from file X" would help. Not a blocker.

### files-12  An undone step is gone for good after a reload (redo is not kept)
- Severity: idea
- Steps: ?demo=box with a fillet and a hole (6 steps); Ctrl+Z once (5 steps); go to http://localhost:5173/ and reopen from Recents; Ctrl+Y.
- Actual: "nothing to redo"; the stored project has 5 steps. A person who pressed Ctrl+Z once too often and then has a crash or reload cannot get the step back.
- Reproduced: 1 of 1 (b1.mjs), by design of what is stored. User impact: small.

### files-13  A mesh with a common defect is refused outright and the person is sent to Blender
- Severity: confusing
- Steps: Open… > Browse files… > (a) t/dup_tris.stl (a cube with every triangle written twice), (b) t/internal_face.stl (a cube with one inner wall), (c) t/degenerate.stl (a cube plus two zero-area triangles), (d) t/trunc_ascii.stl (an ASCII STL cut in half) > Import.
- Actual: nothing is imported. (a) "This mesh is not a closed solid: 18 edges are shared by more than two triangles. Repair it in a mesh program first (the Make Manifold and Fill Holes tools in Blender, MeshLab or Netfabb); holes of 64 edges or fewer are filled for you, the ones in this mesh are bigger or not simple". (c) "3 edges are open" for two stray zero-area triangles that every slicer drops. (d) a cut-short ASCII STL is not recognised as cut short (binary ones are: "This STL file is cut short").
- Expected: exact duplicates and zero-area triangles dropped on the way in (as NaN triangles, flipped normals and small holes already are, with a clear line saying so); or at least the file shown as a mesh to look at. Choosing "Bring in as: Mesh (every triangle kept)" in the dialog changes nothing: the same refusal (tried on (a), (b), (c)), so such a file cannot even be looked at.
- Reproduced: (a), (b), (c) 2 of 2 each (imp.mjs, with and without --sel=2:mesh); (d) 1 of 1.
- User impact: "my STL from Thingiverse will not open" is the first thing a 3D-printing user meets; the message is honest and long, but a tool with a "file doctor" should take the two easy cases. Not a blocker.

### files-14  Small wording slips in file messages
- Severity: cosmetic
- (a) The first letter of a file name is capitalised: thing.f3d gives "Thing.f3d is not a file the app reads…", photo.png "Photo.png…". (b) A PNG or a text file named .stl is reported as "This STL file is cut short (fewer triangles than its header says)" instead of "not an STL file". (c) An STL with coordinates of 1e30 gives "The kernel could not make this step (it gave no reason)". (d) STEP export of a mesh body that was never restored (2,208 flat faces) says "the exact body (not a mesh)" and writes 5.4 MB. (e) An empty file still gets the whole Import dialog (units, scale, where) before "This is not an STL file". (f) Settings has a "Cache" card with nothing in it when there is no cache.
- Reproduced: each seen in the batch runs (o2.txt, o4.txt), (a) 3 of 3.
- User impact: none; polish.

### files-15  A big mesh is reduced on import with the promise "the original is kept for export", but the export has the reduced mesh and blames a change that was never made
- Severity: wrong-result
- Steps: fresh page, Open… > Browse files… > t/sphere_517k.stl (binary STL, 516,960 triangles, 25 MB, a 50 mm sphere) > Import (defaults). Message after 13 s: "Imported sphere_517k.stl as a mesh body of 99,516 triangles: no faces to push or fillet; read as millimetres; reduced from 516,960 to 99,516 triangles; the original is kept for export". Touch nothing. "..." > Save… > STL > Save.
- Expected: an STL with the 516,960 original triangles ("with the original triangles of sphere_517k.stl, not the simplified ones": that sentence exists in the code).
- Actual: model.stl has 99,516 triangles (5.0 MB) and the message ends "sphere_517k.stl was changed after import: what the file has of it comes from the simplified mesh, not the original". Nothing was changed. Same after a reload and reopen from Recents, and same with an unrelated sketch drawn beside it.
- Reproduced: 3 of 3 (orig.mjs twice in one run: before and after reload; big.mjs). Files dl7/model.stl, dl8/model.stl.
- Cause: app/src/interaction/exportfile.ts:50-52 (`meshNoteOf`, `lost`: "no body of the model is its copy any more"): the body made from the import is not recognised as the copy of its original, at least for a mesh brought in "as a mesh body".
- User impact: a person who brings in a detailed scan or miniature only to scale, cut or position it and export again gets one fifth of the detail. The app says so in the export line, but the import line promised the opposite and the reason given is untrue. Fix or change the promise before launch.

### files-16  File doctor: it works very well, but its end is silent and its two doors are named differently
- Severity: confusing
- Steps: import dl2/model.stl (the demo box with a 4 mm fillet and a 4 mm hole, exported by the app as STL, 644 triangles). Bar: "This mesh can be made a solid part [Make solid]". Press it: a second bar "This mesh is already fine: it can be made a solid part you can edit [Make solid] [✕]". Press again.
- Actual: the body becomes the exact solid (9 faces, 17 edges, volume 15762.1239 = the original's 15762.1239; from the 144-triangle coarse STL too; a 2,208-triangle sphere becomes one spherical face of volume 65449.847 = 4/3·π·25³; a 64-sided cylinder becomes 3 faces, 9424.778 = π·10²·30). STEP export of the restored sphere has a true SPHERICAL_SURFACE (2.1 KB). It survives undo, redo, save to file, reopen in a fresh profile and reopen from Recents. This is the best thing I saw in this area.
- But: (1) "Make solid" has to be pressed twice, with no preview in between (the sphere gets "Curved surfaces in this mesh can be restored [Restore]" and then a real Before / After / Apply preview with "edges move up to 0.11 mm"; the filleted box gets no preview although its fillet and hole are restored too). (2) After Apply / the second Make solid nothing is said: the bar just goes away (message empty). A line such as "Now an exact solid: 9 faces" is missing. (3) In History the row still reads "Body 1 · Import sphere_small.stl (mesh)" after it has become an exact solid. (4) Esc in the preview puts the offer away for good; the way back is ring > Shape > "Repair mesh", a third name for the same thing (Restore / Make solid / Repair mesh / file doctor).
- Reproduced: 2 of 2 each (fd1.mjs on model.stl, coarse.stl, cyl.stl, sphere_small.stl; fd3.mjs).
- User impact: none on results; people may not realise it worked.

### files-17  Privacy: what leaves the page, what is on by default
- Severity: idea (nothing wrong found; listed because it was asked)
- Network: with page.on("request") on the whole context through loading, modelling, every export, imports (incl. an SVG with an external image and a script: "left out: 1 image, 1 text", no request, no script run), Support and Settings: 0 requests leave http://localhost:5173 (809 requests, all to the dev server; one websocket, Vite's own). No cookies, no service worker. Going offline changes nothing but the backup notice (files-05).
- Usage statistics: ON by default (opt-out). A first-start line says "Usage statistics are on: tools, keys and computer type only, no names or models. Switch off in Settings". Kept in localStorage `cad.usageOutbox` and sent nowhere (no address is set; Settings says so: "nothing is sent yet: no address is set"). Content: per event the tool or key name and time; once per session: OS, browser and version, cores, memory GB, screen size, pixel ratio, touch points, language, dark mode, and the full GPU string. "Show what would be sent" shortens that to "session environment and build" and does not list those fields. Switching Off empties the outbox at once and nothing more is recorded (checked, also after reload).
- Support form ("Get real human support"): three boxes, all ticked by default: "Send the project with its steps", "Send a picture of the model as it is now", "Send the last things done here (tools, keys, errors)". Email is required and checked. With no address set, Send downloads help-request-<session>.json (86 KB: message, email, environment, the whole project, a JPEG, the event log) and says "send that file to us" without saying where (earlier `files-2`, still there: a launch needs the address).
- Saved project files carry more than the model: `state` holds the browser's user-agent string, viewport, all settings, timings and the last actions ("intents"), plus a picture. The dialog says ".cad.json is added: history and page state, so a problem can be traced from this file" and Settings > Saved files > "Include the log of what was done" is on "Include" by default. A person who shares a project file shares that too; worth saying more plainly, or defaulting to "Leave out".
- No XSS through names: a file called `<img src=x onerror=alert(1)>.cad.json` shows as text in Recents and History.

### files-18  A reload in the middle of an operation drops what was typed, with no question
- Severity: confusing
- Steps: (a) box, then a circle, press E, type 25 (the preview shows, Enter not yet pressed), wait 2.5 s, reload. (b) one finished rectangle, a second one with its first corner clicked, reload.
- Actual: no "leave site?" prompt in either case (a prompt does come when a write is still under way, e.g. a reload 50 ms after Enter, and then the work is kept). After the reload the committed steps are all in Recents (3 steps / 1 step); the typed 25 mm extrude and the half rectangle are gone. Reasonable, but the extrude preview looked finished on screen.
- Reproduced: 1 of 1 each (d5.mjs a, b). User impact: small; only the step in hand is lost.

### files-19  Smaller things a person would trip on
- Severity: idea
- (a) The menu's status word "Saved" means "kept in this browser". Nothing says that clearing site data, a private window or another computer does not have it, until the 3-day backup line or a connection drop (files-05). One sentence at the first save would do.
- (b) A project begun by importing a mesh or STEP is called "Project 2027-01-01 05:41", and its exports "model.stl"; a project file opened gives its own name. The imported file's name would be the natural one.
- (c) The Import dialog's label for the unit of an STL says "Millimetres (an STL, OBJ or BREP has no units of its own)": good. A 40 km part from a STEP file in metres comes in without a remark; "this part is 40 km long, is that right?" would catch the classic unit slip in the other direction too.
- (d) A project file with one unknown command (from a later build that kept version 1) is refused whole as "This project file is damaged"; it is not damaged, it is newer. (Earlier `files-9`: the uncaught TypeError is gone, a message is shown now.)
- (e) The app cannot start without a connection (no offline install). Work is safe, but a person on a train cannot open the app at all.

## Worked well
- Exports are right. Checked with my own parser: STL (binary, header "CAD binary STL: model, mm, Z up"), OBJ and 3MF of the filleted box with a hole are watertight (0 bad edges, 0 degenerate), 40 x 20 x 20, volume 15761.96 against the kernel's 15762.12; inches option scales to 1.5748 x 0.7874 and sets unit="inch" in 3MF; two bodies give 2 objects in 3MF and 2 MANIFOLD_SOLID_BREP named "Body 1"/"Body 2" in STEP; "Only the selected body" exports just that one. STEP AP214/AP203/AP242 headers and SI/INCH units are right; IGES (surfaces and solids), BREP, SVG, DXF all fine.
- Round trips are exact: project file (same 6 steps, same volume, in a fresh profile, also with a BOM, as .txt/.cad/.stl by mistake: content is sniffed), STEP in all three schemas, inch STEP (comes back 40 mm), IGES, BREP give volume 15762.1239 with 9 faces and 17 edges.
- Hostile files: empty, cut short, random bytes, wrong extension, NaN and 1e30 coordinates, zero triangles, a lying triangle count, a 50 MB junk JSON, a 50 MB junk STEP, a 300 MB-when-unzipped 3MF, 200,000-deep JSON, `__proto__` keys, version 99, unknown commands, wrong cursor types: none crashed or froze the page (only files-02), and nearly every message is specific and plain ("This STEP file is cut short (it has no END-ISO-10303-21 at its end): it may not have been copied or saved whole").
- Big meshes: 517k triangles (25 MB) in 13 s, 1M triangles (50 MB) in 26-35 s on a loaded 4-core machine with software GL; the page stays responsive, later edits take about 2 s, reopening from Recents 2-3 s.
- Mesh import mends what it can and says what it did: "1 hole in the surface filled", "a body that was inside out turned the right way", "6 triangles turned to face the same way as their neighbours"; two shells become 2 bodies; too small and too far are explained ("Nothing in view: Reset camera").
- The File doctor (files-16): meshes back to exact solids with the right volume to 10 digits.
- Data safety underneath: every edit is in IndexedDB within 0.3 s; a renderer crash 0.4 s after an edit lost nothing; a reload 50 ms after an edit prompts and keeps it; opening a file or "New project" never replaces work (the old one stays in Recents and the dialog says so); Delete asks first and says "for good"; storage-full is noticed (badly worded, files-04) and a restore is offered from the second store; offline work is kept.
- Import dialogs (units, scale, where to put it, solid or mesh) and export dialogs (what, units, quality, schema) are complete and explain each choice in a few words. A bad "Scale by" now keeps the dialog open with the reason (earlier `files-10` fixed).
- Privacy: not one request leaves the page; usage statistics really stop and empty when switched off.

## Earlier findings re-tried
- files-1 (two tabs overwrite): still there (files-01).
- files-2 (Support says "send that file to us" with no address): still there; no address is configured.
- files-3 (empty page after reload, no hint): still there (files-03), also after a crash.
- files-4 (Recents look-alikes, no rename): partly: rename exists (History title), "New project" exists, duplicates and no thumbnails remain (files-11).
- files-5, files-6 (laser cut values), files-7, files-8 (drawings): not tried.
- files-9 (unknown command: silent TypeError): fixed (a message now: "This project file is damaged"; see files-19 d).
- files-10 (bad Scale by closes the dialog): fixed.
- files-11 (half-written Support message lost on Escape): fixed (the text is there on reopening).
- files-12 (microscopic mesh refused with a message about holes): fixed ("This model is too small to make a body (0.00001 mm across): choose a larger unit or set Scale by higher").
- first-10 (menu "Save…" opens "Export"): fixed (window and button say "Save").
- first-11 ("1 steps"): fixed ("1 step").

## Harness notes (not findings)
- Files with non-ASCII names could not be chosen by path in this headless setup (POSIX locale: Chromium gets no file); passed as buffers they open and show correctly (模型 🚀 ñ). Downloads with such names arrive as "download" for the same reason; the app's own message has the right name.
- With the machine at load 18, a mesh body sometimes showed a few seconds after its "Imported…" line. Not counted.
- The first "..." > Settings press right after an extrude did not open Settings in 2 of 2 runs (c1.mjs, a retry worked); I did not chase it (not my area; may be the harness).

## Launch view
1. Would I ship this area as is? Nearly: export, import and the store are the strongest parts of the app I tested; I would not ship with files-01 (two tabs silently overwrite each other) open.
2. Must fix first: files-01 (data loss with no sign), files-15 (the "original is kept for export" promise is not kept), files-04 (the storage-full sentence is empty), files-03 (one line after a crash or reload saying where the work is).
3. Must configure first: a Support address (the form ends in "send that file to us"), and decide whether usage statistics on by default and page state inside saved files are what the owner wants to launch with.
4. Should fix soon: files-02 (dead page on a bad cursor), files-06 (inch STEP labelled millimetres), files-09 (backup zip cannot be opened), files-13 (duplicate / zero-area triangles refuse a whole mesh).
5. Is there a way to lose work without a warning? Yes, one found: two tabs on one project (files-01). Others need the person to ignore a prompt (storage full, leaving while a write is under way) or are the step in hand / the redo tail (files-18, files-12).
