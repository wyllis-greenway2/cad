# files-import-export-save (11: 3 major, 6 minor, 2 polish)

Part of `docs/reviews/migrant_walkthrough_2026-12-12.md` (`in_2689`): read its "Limits" and "How to use" first.


## onshape-reload-empties-tab-no-document-identity

**Reload gives an empty scene (with a Restore prompt, or with nothing at all); no URL per document, tab title always 'CAD', Restore makes a duplicate project**

- **Is:** major, migration-friction, mend; a recorded choice that still trips (`dec_save_on_every_edit, firstrun-08, files-10, files-02`); second tester: confirmed; issue `reload-opens-empty`
- **After the retry:** A reload opens an empty scene (with a Restore offer or with nothing), each Restore adds a duplicate project, and the address and tab title never name the document; the record decides per-project storing but not that a reload opens empty, so it is unbuilt, not designed.
- **Steps:** A) URL /, Ctrl+O dl/named.cad.json (two bodies), Esc, press F5. B) URL /, Ctrl+O dl/box.cad.json, Ctrl+S, Export, wait 2 s, F5. C) After A click Restore, then ... > Projects.
- **Expected:** Onshape: the document has its own URL and tab title; reload, back and a pasted link all land in the same document at the same state.
- **What happened:** URL stays http://localhost:5173/ and the title 'CAD' throughout. A) empty scene plus 'Restore your last session? A copy that was kept, 45 changes ... The page was closed or stopped before the project was saved to a file' (the corner had said 'Saved' all along). Restore brings back the model, names, hidden state and even the undo history. B) empty scene and no prompt at all: nothing on screen says the project is under ... > Projects. C) the list now has both 'Restored session, 45 steps' and 'named, 45 steps': each reload + Restore adds another copy. Back button leaves the app (no history entries).
- **Evidence:** f58.mjs (title, url, prompt text, projects list text), f58-a.png (prompt over empty scene), f60.mjs case A (empty, no prompt).
- **Second tester:** Own replay (v9.mjs, v14.mjs, v15.mjs; reload done with the browser's reload, a synthetic F5 key does nothing in headless). A) after Ctrl+O named.cad.json and reload: title 'CAD', URL unchanged, empty scene + 'Restore your last session? A copy that was kept, 45 changes, last made moments ago. The page was closed or stopped before the project was saved to a file.' although the corner said Saved. C) after Restore, Projects lists 'Restored session - 45 steps' and 'named - 45 steps'; reloading again offers the restore again. B) after Ctrl+S project export and reload: empty scene, no prompt, nothing pointing at Projects. Also: reload after a STEP export still shows the restore prompt. dec_save_on_every_edit decides that every edit is stored per project; it does not decide that a reload opens empty, so this is not by design, just unbuilt (tab title and 'model' name are STILL-OPEN in the audit). Back-button part not replayed.
- **Where (sure, size M):** app/src/platform/projects.ts:29 (createProjects: every page load starts `id = newId(), name = 'Project <stamp>'`); app/src/main.ts:884 (boot: only autosave.previous() is offered, no project is reopened), :839-846 (offerKept: adopt(..., { name: 'Restored session' }) with no id), :368 (autosave.saved() after a project export: no offer at all); app/src/platform/autosave.ts:24-31; app/index.html:6 (<title>CAD</title>, no document.title or location/history use anywhere in app/src)
- **Cause:** Nothing records which project the tab had open: boot always begins a fresh unnamed project and the only way back is the separate one-slot crash copy (cad.autosave), which holds text and step count but no project id. Restore therefore adopts the copy as a new project named 'Restored session' beside the original still in the store, and after a project export the crash copy is deleted so the reload shows nothing. The title and address are never written.
- **Mend:** Remember the open project's id (in the URL as ?p=<id> or a hash, plus the store) and at boot load it with projects.load + adopt({ id, name }) instead of starting empty; keep the crash offer only for a copy newer than the stored project, and have it carry the project id so Restore goes back into the same project rather than a new one. Set document.title from projects.name in projects.onChange/adopt. Reload-opens-last is not decided anywhere, so propose it to the owner first.
- **Touches:** dec_save_on_every_edit (per-project storing, says nothing about reload); dec_files_minors_2026_12_12 (files-02); dec_frozen_page_recovery (restore without the step the page stopped on must survive)
- **Existing test:** app/test/autosave.test.ts (the kept copy); no test of platform/projects.ts found in app/test
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## print-mesh-reduced-50k-to-5400

**A 50,240-triangle STL is reduced to 5,400 triangles on import**

- **Is:** major, bug, owner decides first; known, still open (`files-15 (untouched), q_mesh_body`); second tester: confirmed
- **After the retry:** A 50,240-triangle STL is reduced to 5,400 triangles on import, a number the record holds on purpose under the open question q_mesh_body; the dialog's 'a mesh of over 12,000 triangles is reduced to fit' reads as a reduction to 12,000.
- **Steps:** '...' > Import… > sphere50k.stl (50 mm sphere, 50,240 triangles, 2.5 MB), defaults, Import.
- **Expected:** A downloaded STL of 50k triangles is small by hobby standards (figurines run 200k to 1M). Tinkercad takes 300k; slicers take millions. The dialog promises 'a mesh of over 12,000 triangles is reduced to fit', so about 12,000 at worst.
- **What happened:** 'reduced from 50,240 to 5,400 triangles to fit (its volume changed by 0.08 %…)': less than half the stated limit, visibly faceted. The message is honest and tells the user to keep the original file, and import took about 3 s, but most of a downloaded library cannot be edited at its real detail.
- **Evidence:** imp_sphere50k.stl.png, p15a.png; model(): faces 5416, volume 76890 for both bodies
- **Second tester:** Imported sphere50k.stl with defaults (b14.js): 'reduced from 50,240 to 5,400 triangles to fit (its volume changed by 0.08 %…)', model faces 5406, visibly faceted (b14_projects.png). The record already says this number on purpose ('about 5,400 triangles for a curved part', q_mesh_body, an open question), so it is a known limit, not a new bug; what is still misleading is the dialog's wording 'a mesh of over 12,000 triangles is reduced to fit', which reads as a reduction to 12,000.
- **Where (sure, size S):** app/src/interaction/importfile.ts:26 (MAX_MESH_FACES = 6000), :167-178 (importMesh: goal = floor(MAX_MESH_FACES * 0.9) = 5400, decimate each shell to its share); app/src/compiler/meshfile.ts:8 (MAX_MESH_TRIANGLES = 12000, the threshold only); wording: app/src/interaction/transfer.ts:190
- **Cause:** 12,000 is only the count above which reduction starts; the target is 90 % of the 6,000 faces the app handles (each triangle of a curved mesh becomes a face of an exact solid), so any curved mesh over 12,000 comes in at about 5,400. That is the number q_mesh_body states on purpose. The dialog note names only the 12,000 threshold, so it reads as the target.
- **Question:** Owner question (q_mesh_body, open, ai-unreviewed): is a curved import capped at about 5,400 triangles acceptable for now, or should a mesh be kept as a mesh body at its real detail (the question's other answer), and at what priority? Independent of the answer, a wording mend at transfer.ts:190: 'a mesh of over 12,000 triangles is reduced to about 5,400 (what the app can edit as a solid): a curved shape gets visibly faceted; off: it is refused'. Also: a mesh between 6,000 and 12,000 curved triangles is not reduced and is then refused at importfile.ts:184; worth confirming with the owner.
- **Touches:** q_mesh_body (open); dec_exchange_gaps (accepted); dec_import_mesh
- **Existing test:** app/test/meshrepair.test.ts (reduce tests, line 54 on); app/test/transfer.test.ts line 186 (dialog fields)
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-projects-cannot-be-named

**Projects cannot be named, renamed, deleted or started new; every page load adds a 'Project <date>' row**

- **Is:** major, ux, mend; known, still open (`files-10 (partly-fixed), firstrun-08`); second tester: confirmed
- **After the retry:** Projects cannot be named, renamed, deleted or started new, every load of the bare address adds a 'Project <date>' row, and the tab title is always 'CAD'.
- **Steps:** Work in a few page loads, then '...' > Projects…. Try right-click and double-click on a row. Ctrl+S, type nametag, Enter; Ctrl+O and open nametag.cad.json; open Projects… again.
- **Expected:** Tinkercad / Shapr3D / Onshape: a document has a name you can click and change, the list has rename, delete and New, the browser tab shows the name.
- **What happened:** After about 30 minutes the list held eight rows named only 'Project 2026-12-12 16:57 · 4 steps · 9 min ago' and so on, no thumbnails. Right-click on a row opens it; no rename, delete or New project. The only way a project got a name was exporting it as nametag.cad.json and opening that file back, which made a ninth project called 'nametag'. Tab title is always 'CAD'; every export proposes 'model'.
- **Evidence:** p14b.png, p24c.png text dump ('● nametag · 14 steps' among seven 'Project 2026-12-12 …' rows); p.title() = 'CAD'
- **Second tester:** '...' > Projects… after four page loads listed four rows named only 'Project 2026-12-12 18:46 · 6 steps · just now' etc., no thumbnails, no rename / delete / New rows (b14_projects.png); every load of the bare address began another one. p.title() is 'CAD' (no document.title in app/src) and Ctrl+S proposes 'model'. No rename or New project in appmenu or the projects code. I did not replay the export-and-reopen route to a named project. The list also has an empty band at its top under the '...' button.
- **Where (sure, size M):** app/src/platform/projects.ts:29 (automatic name, new id each load), :118-125 (edit: first step writes the row), :134-141 (begin; no rename); app/src/main.ts:636-640 (projectsList: rows only open), :641-647 (open); app/src/interaction/appmenu.ts:7; app/index.html:6
- **Cause:** createProjects gives each page load a new id and the name 'Project <date time>', and the first step writes it to the store, so every load that is worked in adds a row. The name can only be set through begin(), which main.ts calls with a file's name, 'Restored session' or 'Learning practice'; there is no rename call, the list offers only 'open', remove() exists in projects.ts:149 but nothing in the UI calls it, and there is no New project item. The tab title is the static <title>.
- **Mend:** A feature of small pieces, all in the UI plus one store call: add rename(name) to createProjects (set name, write again with the new meta); in projectsList add rows 'New project' (adopt(createSession(engine), { name })), and per row Rename and Delete (projects.remove, with a confirm); set document.title from projects.name; show the name beside the 'Saved' word. Reopening the last project on load (see the reload finding) stops the row-per-load.
- **Touches:** dec_save_on_every_edit; dec_files_minors_2026_12_12 (files-10, files-11)
- **Same cause as:** `onshape-reload-empties-tab-no-document-identity`
- **Existing test:** none found for platform/projects.ts in app/test
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## f360-export-names

**Export proposes 'model' although the project was saved as enc12, and STEP bodies are named x_s_015 and x_s_058**

- **Is:** minor, ux, mend; known, still open (`files-08, files-10, files-11 (partly-fixed)`); second tester: confirmed; issue `export-names`
- **After the retry:** Export proposes the file name 'model' although the project has a name, and STEP bodies are written as PRODUCT 'x_s_015' rather than 'Body 1'.
- **Steps:** Load s12.cad.json (saved with Ctrl+S as 'enc12'; Body 2 renamed or not). '...' > Export… > STL > Export; again with STEP. Script f52.mjs; files in prototypes/walkthrough-2026-12-12/f360/out/.
- **Expected:** Fusion: the file takes the document name; bodies arrive in the other program as 'Body1', 'Lid'.
- **What happened:** File name box holds 'model' both times (model.stl, model.step). STEP: PRODUCT('x_s_015'...) and PRODUCT('x_s_058'...). Ctrl+S opens the Export dialog every time (type a name, Enter), no versions. The exports themselves are good: binary STL 2,092 triangles, volume 22826.7, bbox 70 x 45 x 27; STEP AP214 with 2 MANIFOLD_SOLID_BREP; the bar reports size and triangle count.
- **Evidence:** f52.mjs output; out/model.stl, out/model.step (parsed)
- **Second tester:** a21.mjs, a22.mjs on s12: Export dialog's file name box holds 'model' for Project and for STEP; downloaded file is model.step; it contains PRODUCT('x_s_015' and PRODUCT('x_s_058' (the bodies are 'Body 1' and 'Body 2' in the app). The bar reported 'Exported model.step: the exact body (not a mesh), 70 × 45 × 27 mm, AP214, 99.7 KB'. The audit already lists the STEP product names and the 'model' default as not changed. Ctrl+S and the STL figures were not replayed.
- **Where (sure, size M):** app/src/interaction/transfer.ts:76 and :100 (exportDialog, `o.name || "model"`), :115 (exportMade base); app/src/main.ts:365 (exportDialogFlow passes name ""), :368; STEP names: app/src/compiler/kernel/occt/evaluate.mjs:491 and :498 (exportShape, name: fin.markers[i].id / only[i]), :471 (one body: name "model"); app/src/compiler/kernel/occt/stepout.mjs:36
- **Cause:** The dialog's file-name field falls back to the literal "model" and exportDialogFlow never hands it the project's name (projects.name is known in main.ts but not passed; the name is stripped from the remembered options on purpose). The STEP writer names each product with the kernel graph's body id (marker id, e.g. x_s_015); the display name (bodyName/bodyLabel in exportfile.ts:12) is only used for 3MF objects and zip file names, and never reaches exportStep.
- **Mend:** Give exportDialog/exportMade a suggested base name (projects.name with file-unsafe characters replaced, skipping the automatic 'Project <date>' / 'Restored session' names; the body's label when 'Only the selected body' is one body) in place of "model". For STEP, add an optional id-to-label map to Kernel.exportStep (adapter.ts:76, kernel-async.ts:249, kernel-worker.ts:36, evaluate.mjs exportStep/exportShape) filled from bodyName in exportfile.ts:43, and use it for `name` (also for the single-body case that now writes 'model').
- **Touches:** dec_files_minors_2026_12_12 (files-08 says STEP product names are not changed; files-11) and dec_small_fixes_2026_12_12 (wrongly says they were already the bodies' names); dec_export_more
- **Existing test:** app/test/stepout.test.ts (lines 52 and 63 assert PRODUCT('<body id>') and must be brought up to date); app/test/transfer.test.ts for the dialog
- **Replay:** `prototypes/walkthrough-2026-12-12/f360/` and `f360-verify/`

## onshape-second-tab-offers-restore-of-live-session

**A second tab on the same address opens empty and offers to restore the session that is still open in the first tab, saying the page was closed**

- **Is:** minor, bug, mend; new; second tester: confirmed; issue `reload-opens-empty`
- **After the retry:** A second tab on the same address opens empty and offers to restore the session still open in the first tab, saying the page was closed.
- **Steps:** Tab 1: URL /, Ctrl+O dl/named.cad.json, reload, Restore (model shown, 'Saved'). Open a second tab in the same browser at http://localhost:5173/.
- **Expected:** Onshape: the same document opens in both tabs and stays in step. At least: the project list, or a note that it is open elsewhere, not a crash-recovery claim.
- **What happened:** Tab 2 shows the empty scene with 'Restore your last session? ... 45 changes, last made moments ago. The page was closed or stopped before the project was saved to a file.' while tab 1 is open with that work. Restoring there would give a second copy; I did not test what happens when both are then edited.
- **Evidence:** f58.mjs 'tab2' line; f58-c.png.
- **Second tester:** Own replay (v9.mjs): with tab 1 open on the restored model ('Saved'), a second tab in the same context at / shows the empty scene with 'Restore your last session? ... 45 changes, last made moments ago. The page was closed or stopped before the project was saved to a file.' Did not test editing in both.
- **Where (sure, size S):** app/src/platform/autosave.ts:24-31 (createAutosave start-up: moves cad.autosave to cad.autosave.prev and removes it); app/src/main.ts:884 and :842 (offer and its fixed sentence)
- **Cause:** The crash copy lives in one localStorage slot shared by every tab of the origin. A page that starts takes whatever is in cad.autosave as 'the session before', moves it to .prev and offers it, with no way to tell that the tab that wrote it is still open; it also removes the first tab's live copy and busy mark until that tab's next edit.
- **Mend:** Mark the slot with a per-tab id and a liveness sign (a BroadcastChannel ping answered by the owning tab, or a Web Lock held while the tab is open); a starting page that gets an answer leaves the slot alone and makes no offer. Goes away mostly if reload reopens the project by id (previous finding), but the shared slot still needs the guard.
- **Touches:** dec_save_on_every_edit; dec_frozen_page_recovery
- **Same cause as:** `onshape-reload-empties-tab-no-document-identity`
- **Existing test:** app/test/autosave.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## onshape-step-product-names-internal-ids

**STEP files carry internal ids as part names, and 'Only the selected body' is saved as model.step**

- **Is:** minor, bug, mend; known, still open (`files-08, files-10`); second tester: confirmed; issue `export-names`
- **After the retry:** STEP files carry internal ids (PRODUCT 'x_s_018') as part names and a single selected body is saved as model.step; the record contradicts itself on whether the product names were changed.
- **Steps:** Ctrl+O dl/named.cad.json, double click the hub (700,250) (real double click, about 130 ms apart), ... > Export, Format STEP. (a) What: Everything, tick 'a file for each of the 2 bodies', Export. (b) What: Only the selected body, Export. Open the files in a text editor.
- **Expected:** The receiving CAD shows 'Flange DN20' and 'Gasket' in its tree; a single-body export proposes the body's name.
- **What happened:** (a) model.zip with model-Flange-DN20.step and model-Gasket.step (good), but inside PRODUCT('x_s_018',...) and PRODUCT('x_s_037',...). (b) model.step with PRODUCT('x_s_018'). The file name field always starts as 'model'. 'What' defaults to Everything although a body is selected, and the hidden gasket is included (dec_hidden_bodies point 6).
- **Evidence:** f56.mjs, f57.mjs and the shell output after them; files in dl/ (zip-model.zip, one-model.step, sel-model.step).
- **Second tester:** Own export (v14.mjs): body selected by double click, Export > STEP: 'What' starts at Everything (2 bodies), file name 'model'; with 'Only the selected body (1)' the download is model.step containing PRODUCT('x_s_018'. Their zip holds model-Flange-DN20.step / model-Gasket.step. The record is inconsistent on this: dec_files_minors says 'The STEP product names ... are not changed' while dec_small_fixes says 'the product names ... were already the bodies' names'; the file shows the internal id, so the second statement is wrong. Still-open is the right label.
- **Where (sure, size M):** app/src/compiler/kernel/occt/evaluate.mjs:489-499 (exportShape: `name: fin.markers[i].id`, `name: only[i]`), :471; app/src/compiler/kernel/occt/stepout.mjs:36 (TDataStd_Name from that name); app/src/interaction/exportfile.ts:43 (passes ids only); file name: app/src/interaction/transfer.ts:100, :115; 'What' default: transfer.ts:39 EXPORT_DEFAULTS what:"all" and main.ts:369 (always stores what:"all")
- **Cause:** Same as f360-export-names: the product name is the graph's body id, the display name never crosses into the kernel, and the file name falls back to 'model' even for one selected body. 'What' starts at Everything because the default and the remembered option are both 'all' regardless of the selection. The record's contradiction: dec_small_fixes_2026_12_12 line 16 is the wrong statement, dec_files_minors_2026_12_12 line 20 matches the code.
- **Mend:** Pass an id-to-label map through Kernel.exportStep and use it in exportShape (see f360-export-names); for what === 'selected' with one body propose bodyName as the file name. Correct the sentence in dec_small_fixes_2026_12_12 and files-08 in dec_files_minors when the names change. Whether 'What' should start at the selection, and whether hidden bodies are left out (dec_hidden_bodies point 6), are separate questions for the owner.
- **Touches:** dec_files_minors_2026_12_12 (files-08), dec_small_fixes_2026_12_12, dec_export_more, dec_hidden_bodies
- **Same cause as:** `f360-export-names`
- **Existing test:** app/test/stepout.test.ts (lines 52, 63 pin the id as the product name)
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## print-ctrl-s-opens-export-dialog

**Ctrl+S opens the Export dialog (format Project, name 'model') every time**

- **Is:** minor, migration-friction, mend; known, still open (`files-11 (partly-fixed)`); second tester: confirmed-with-correction
- **After the retry:** Ctrl+S opens the Export dialog with the name 'model' every time, with no quick save; the 'SVG is not offered' line shows only for some model states.
- **Steps:** Any model. Press Ctrl+S.
- **Expected:** Other programs: Ctrl+S saves silently to the current file or cloud document after the first time.
- **What happened:** The Export dialog opens with a nine-format list, 'model' as the name and a paragraph about what the project file holds. For a model with bodies it also prints 'SVG is not offered: nothing to export yet: draw something…', which reads as if the model were empty. Enter downloads <name>.cad.json and the bar says 'Saved nametag.cad.json'.
- **Evidence:** p24a.png; out/nametag.cad.json (19,960 bytes)
- **Second tester:** Ctrl+S opens the Export dialog with Format 'Project (.cad.json)', name 'model' selected and the explanatory paragraph, on both the demo box and the plate + sphere model (a2_ctrls.png). Correction: the line 'SVG is not offered: nothing to export yet…' did not appear in either of my runs; it comes from a disabled choice (app/src/ui/fields.ts:93) so it depends on the model's state (probably a hidden sketch), not on every model with bodies. I did not press Enter to download.
- **Where (sure, size S):** app/src/main.ts:741 (`i.type === "save"` calls exportDialogFlow), :361-368 (format forced to 'project', name ""); app/src/interaction/transfer.ts:76; the SVG line: app/src/ui/fields.ts:93 with transfer.ts:72-73
- **Cause:** Save is wired straight to the Export dialog by design (in_1083: Save and Open are Export and Import), with the format reset to Project and the name never remembered or taken from the project. dec_files_minors_2026_12_12 records that a quick save with no dialog is not built. The 'SVG is not offered' line appears only when canExportFlat is false (no drawing, or drawings on more than one plane with nothing selected), which is why it shows for some models only.
- **Mend:** Smallest: pre-fill the name from projects.name (see f360-export-names) and the corrected SVG/DXF reason. A silent quick save (second Ctrl+S writes the same file name without the dialog; the File System Access handle where the browser has it in platform/web-files.ts) is new behaviour that changes in_1083 and needs the owner's yes.
- **Touches:** dec_import_export_menu and in_1083 (Save is Export); dec_files_minors_2026_12_12 (files-11: quick save not built)
- **Same cause as:** `f360-export-names`
- **Existing test:** app/test/transfer.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-import-lands-unframed-on-top

**An imported part lands wherever the file says, on top of the existing part, with no size shown and the view not reframed**

- **Is:** minor, ux, mend; known, still open (`camera-07 (partly-fixed)`); second tester: confirmed-with-correction
- **After the retry:** An imported part lands by default where the file says, on top of what is there, with no size shown, the view not reframed and two select boxes clipped; 'Standing on the XY plane, centred' is offered, so the placement is a default, not a missing option.
- **Steps:** Plate project. '...' > Import… > cube20_ascii.stl, then sphere50k.stl, defaults.
- **Expected:** Tinkercad drops the import on the workplane beside what is there and shows its size; slicers auto-arrange. The dialog would show the part's size so a 1 mm 'inch' file is caught before import.
- **What happened:** The cube lands at 0..20, buried in the plate; the 50 mm sphere lands over both with its top off the screen. The dialog offers 'Where: As in the file / Its middle at the origin / Standing on the XY plane, centred' but shows no dimensions; a 1 x 1 x 1 file imports as a speck without a word. The Units and 'What is there' boxes are clipped ('Millimetres (an STL, O', 'Add to the parts that a'). The success message is three lines long and pushes the X Y Z buttons up.
- **Evidence:** imp_cube20_ascii.stl.png (dialog, clipped selects), p12a.png, p15a.png (sphere clipped at the top)
- **Second tester:** Replayed (b1.js, b14.js): cube20_ascii.stl with defaults lands at 0..20 inside the plate (b1_imp.png); the 50 mm sphere lands over the plate with its top cut off by the window and the view not reframed (b14_projects.png); tiny_inch_cube.stl imports with the ordinary message and no word about its size. The dialog shows no dimensions, and the 'What is there' and 'Units' selects are clipped ('Add to the parts that a', 'Millimetres (an STL, O'), though the full text is repeated in small print under each (b1_dlg.png). Corrections: the success message was two lines, not three, at 1400 px (it does push the X Y Z row up 4 px); 'Where' does offer 'Standing on the XY plane, centred', so placement is a default, not a missing option.
- **Where (sure, size M):** app/src/interaction/importfile.ts:31 (IMPORT_DEFAULTS place: "file"); app/src/main.ts:683-685 (importDialogFlow, the 'add' branch: session replaced, no fit), against :337 (adopt sets fitUntil) and :933 (the fit when the model's box is steady); app/src/interaction/transfer.ts:164-193 (importDialog: no size field); app/src/ui/fields.ts:88 (select width 170 px) and :93 (full label repeated under it)
- **Cause:** The default 'Where' is 'As in the file', so an STL made at the origin lands inside what is there. The camera is framed only through adopt() (open, replace), which sets fitUntil; an import added to the open project just swaps the session, so nothing reframes. importDialog shows the file name, units, scale and place but never computes the file's box, so a 1 mm part gets no word. The clipped selects are the fixed 170 px dropdown of panelFieldRow, with the whole label repeated below by design (in_2673).
- **Mend:** In the add branch after a successful import set `fitUntil = performance.now() + 30000; fitKey = ""` as adopt does (a few lines). Add a read-only 'Size' field to importDialog from the parsed bounds times units and scale (ImportContext gets the box; needs a cheap bounds read per format in importfile.ts), with a caution when the largest side is under about 2 mm or over the bed. Changing the default place to 'floor', or placing beside what is there, is a choice for the owner; widening the 170 px select is a look change in fields.ts.
- **Touches:** dec_import_export_menu and in_2664 (the one import question); camera-07 / in_2578 (framing on open; the owner declined a fit-all button, in_2617); dec_straight_view_and_framing
- **Existing test:** app/test/transfer.test.ts (lines 185-193 dialog fields, 214-217 place); app/test/importmesh.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## print-restore-prompt-contradicts-saved

**Reload opens an empty page with 'Restore your last session? … before the project was saved to a file' although the corner said 'Saved' throughout**

- **Is:** minor, ux, mend; new (`firstrun-18, dec_save_on_every_edit`); second tester: confirmed; issue `reload-opens-empty`
- **After the retry:** A reload opens an empty page with 'Restore your last session? ... before the project was saved to a file' although the corner said 'Saved'; the two kinds of save cannot be told apart and the panel names no project.
- **Steps:** Make the plate (corner shows 'Saved'). Reload http://localhost:5173/. Also load ?demo=box after working, and reload after running the tutorial.
- **Expected:** Either the last project simply reopens (Tinkercad, Onshape), or the prompt names the project and does not contradict the 'Saved' word.
- **What happened:** Empty scene plus a panel: 'Restore your last session? A copy that was kept. 9 changes, last made moments ago. The page was closed or stopped before the project was saved to a file.' No project name. The same panel sits on top of the demo box at ?demo=box. After the tutorial it offered '2 changes' (the Learning practice project) rather than the real project. Cancel loses nothing (it stays in Projects…), but the persona cannot know that from the panel. The panel also covers the History button, and menu rows under it cannot be clicked while it is open.
- **Evidence:** p14a.png, p21a.png (prompt over the demo box), p28c.png ('2 changes' after the tutorial)
- **Second tester:** Seen on every reload in one browser: an empty scene plus 'Restore your last session? A copy that was kept. N changes, last made moments ago. The page was closed or stopped before the project was saved to a file.' while the corner had said 'Saved' before the reload and says 'Saved' again behind the panel. No project name. At ?demo=box the same panel sits over the demo box and covers the History button (b16_demo_restore.png). By the record the offer is meant to stop only after a save to a FILE (files-02), so 'Saved' (stored in the browser) and 'before the project was saved to a file' are two different saves the user cannot tell apart. The tutorial '2 changes' case and the unclickable menu rows were not replayed.
- **Where (sure, size S):** app/src/main.ts:839-846 (offerKept: title, 'N changes', the sentence 'The page was closed or stopped before the project was saved to a file.'), :884 (offered at boot whatever the address, so also over ?demo=box), :264-265 (the 'Saved' word from projects.status()); app/src/platform/autosave.ts:7 (KeptCopy has no project name), :56-57 (saved() only on a file export); app/src/platform/projects.ts:40-45 (status 'saved' = written to the browser store)
- **Cause:** Two unrelated stores speak: 'Saved' in the corner means the per-project IndexedDB write succeeded, while the restore offer comes from the older one-slot crash copy that is cleared only by an export to a file. Because a reload never reopens the project, the crash copy is offered each time, its sentence blames a missing file save, and the copy has no name to show (it is simply the last session that had steps, which is why the tutorial's practice project was offered).
- **Mend:** With reload reopening the project by id (see onshape-reload-empties-tab-no-document-identity) the offer is only needed for a copy newer than the stored project or one with stoppedOn. Until then: store the project's id and name in KeptCopy (autosave.remember), name it in the dialog, reword the note to 'This project is also kept under ... > Projects; Cancel loses nothing', skip the offer when a demo/tutorial address is loaded, and do not keep the practice project as the crash copy.
- **Touches:** dec_save_on_every_edit; dec_files_minors_2026_12_12 (files-02); dec_frozen_page_recovery
- **Same cause as:** `onshape-reload-empties-tab-no-document-identity`
- **Existing test:** app/test/autosave.test.ts
- **Replay:** `prototypes/walkthrough-2026-12-12/print/` and `print-verify/`

## onshape-export-dialog-note-clipped-and-minus-not-echoed

**Export dialog note is cut off mid-sentence and wrong; a typed minus sign is not shown in number fields**

- **Is:** polish, ux, mend; new; second tester: confirmed; issue `export-note-clipped`
- **After the retry:** The Export dialog's note is cut mid-sentence and says 'nothing to export yet' with a model present, and a typed minus sign is not shown in number fields although the result is right.
- **Steps:** (a) Finished flange on screen, Ctrl+S. (b) Select a sketch region or an edge and type -3 (or -2 on an edge); read the number field before Enter.
- **Expected:** (a) Whole sentences that fit; no 'nothing to export yet' when a model exists. (b) The field shows what was typed, including the sign.
- **What happened:** (a) Under Format: 'SVG is not offered: nothing to export yet: draw something, or select a sketch or a flat face of a body / DXF is not offered: nothing to export yet: draw' (cut after 'draw'). (b) The field shows '3' (or '2'); the sign's meaning (cut, chamfer, direction) is carried only by a label or arrow change.
- **Evidence:** f36-b.png; f40.mjs and f35.mjs inputs lines (typed -3 shows 3, typed -2 shows 2).
- **Second tester:** Own replay. (a) v11-export.png with a two-body model on screen: under Format the note ends '...DXF is not offered: nothing to export yet: draw' (cut mid-sentence; the full text in the DOM continues), and it says 'nothing to export yet' with a model present. (b) v7.mjs and v12.mjs: typing -10 on a sketch disc shows '10' in the box at (690,860), typing -3 shows '3'; the result is right (depth -10 mode cut, depth -3). dec_typed_numbers_are_read says the box takes '-' but nothing about showing it.
- **Where (sure, size S):** (a) app/src/ui/fields.ts:93-95 and app/src/interaction/transfer.ts:42, :72-73; (b) app/src/interaction/entry.ts:84 (`op.typed.replace(/^-/, "")` for every op kind; also :64, :72, :313, :332 for edge ops)
- **Cause:** (a) Same as sw-export-panel-clipped-and-default-name: a 76 px scrolling note and one constant reason for SVG/DXF. (b) The number box shows the typed text with a leading minus stripped. That was written for an edge, where minus means chamfer and the label changes, but line 84 applies it to every operation (extrude, push/pull, move), so '-10' shows as '10' while the value used is still -10.
- **Mend:** (a) as in sw-export-panel-clipped-and-default-name. (b) At entry.ts:84 strip the minus only when op.kind === 'edge' (the label there says Chamfer); for other ops show op.typed as typed. Check sizeShown ops (op.dim), where the typed number is a size, not a signed distance, before changing those.
- **Touches:** dec_typed_numbers_are_read (the box takes '-', silent on showing it)
- **Same cause as:** `sw-export-panel-clipped-and-default-name`
- **Existing test:** app/test/transfer.test.ts for (a); app/test/typedconflict.test.ts and app/test/fieldmarks.test.ts are the nearest for (b), none found that asserts the echoed text
- **Replay:** `prototypes/walkthrough-2026-12-12/onshape/` and `onshape-verify/`

## sw-export-panel-clipped-and-default-name

**Ctrl+S opens Export with the name 'model' and a hint line cut off mid-sentence**

- **Is:** polish, ux, mend; known, still open (`files-11, files-10, firstrun-08 (partly-fixed: name still 'model')`); second tester: confirmed-with-correction; issue `export-note-clipped`
- **After the retry:** Ctrl+S opens Export with the name 'model' every time, and when SVG and DXF are not on offer the note under Format is cut mid-sentence and says 'nothing to export yet' for a file that holds sketches.
- **Steps:** Any model, press Ctrl+S. Screenshot f32-save.png. Press Enter: a file model.cad.json downloads.
- **Expected:** Ctrl+S saves; a first save proposes a part name; help text is readable.
- **What happened:** The Export panel opens every time with File name 'model'. Under Format the third hint line ends 'DXF is not offered: nothing to export yet: draw' and is cut off by the panel. Enter in the name field does save, and the file reopened perfectly with Ctrl+O.
- **Evidence:** f32-save.png; f32b output 'saved model.cad.json'
- **Second tester:** Own scripts v12.mjs and v14.mjs: Ctrl+S opens the Export panel with File name 'model' every time. On bracket3.cad.json the hint under Format holds three lines ('Project...', 'SVG is not offered: nothing to export yet: draw something, or select a sketch or a flat face of a body', 'DXF is not offered: ...') in a box of height 76 with scrollHeight 93 and overflow auto, so the last line is cut mid-sentence with no visible scrollbar. Correction: on ?demo=box the SVG/DXF lines are absent and nothing is clipped, so the clipping needs a model where those two formats are not on offer; also 'nothing to export yet: draw something' reads wrong for a file that holds five sketches.
- **Where (sure, size S):** app/src/ui/fields.ts:93-95 (panelFieldRow: hint lines, max-height:76px; overflow-y:auto); app/src/interaction/transfer.ts:42, :72-73 (NOTHING_FLAT used for every reason), :76 ("model"); app/src/interaction/exportsketch.ts:101-107 (sketchPieces, the real reasons)
- **Cause:** The note under a dropdown is the field note plus the chosen label plus one '<format> is not offered: <why>' line per disabled choice, in a box capped at 76 px that scrolls with no visible scrollbar, so three long lines are cut mid-sentence. exportDialog disables SVG/DXF with the constant NOTHING_FLAT whenever canExportFlat is false, although sketchPieces returns a more exact reason (e.g. 'the drawing is on 5 planes: select the sketch to export') when sketches exist on several planes. The name 'model' is the same fallback as f360-export-names.
- **Mend:** In exportDialog take the reason from sketchPieces(...).error instead of NOTHING_FLAT, and merge disabled choices with the same reason into one line ('SVG and DXF are not offered: ...'); in fields.ts raise or drop the 76 px cap (or keep the scroll but show it). Name: see f360-export-names.
- **Touches:** dec_files_minors_2026_12_12 (files-11); the hint text area is in_2673
- **Same cause as:** `f360-export-names`
- **Existing test:** app/test/transfer.test.ts (exportDialog fields); app/test/exportflat.test.ts (sketchPieces reasons)
- **Replay:** `prototypes/walkthrough-2026-12-12/sw/` and `sw-verify/`

