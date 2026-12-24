# Walkthrough audit: every finding against the record (2026-12-12)

Made by reading `docs/reviews/customer_walkthrough_2026-12-11.md` against `docs/handoff.md`, `docs/decisions/`, `docs/human-input.md` and the code (read only: no test, build or page was run for it). Seven agents audited a slice each; a second pass tried to refute every "untouched". Nine verdicts were then corrected by hand where the agents had not seen the latest session's work. "Fixed" means the code handles it and the record says so; most are **compiled only, not seen in a page** (the testing session is for that).

## Counts

- untouched: 8
- needs-human-decision: 1
- needs-page-look: 3
- partly-fixed: 40
- gap-product-decision: 4
- not-reproduced: 5
- declined-by-human: 10
- by-design: 15
- fixed: 102
- total: 188

## untouched (8)

- **gaps-07** (Small circle disc cannot be picked): No trace in handoff, decisions or roadmap; points and lines still outrank the disc by rank. _[app/src/interaction/picking.ts:40 (RANK: corner 0, line/circle 1, face 2)]_
- **gaps-12** (Large typed rectangle off screen): Nothing frames a typed oversized rectangle. A 'fit all' button is only listed as a question for the human (camera-07 second half). _[dec_measure_is_of_the_body.md:20; dec_straight_view_and_framing.md:17]_
- **camera-10**: Only the nearest surface is a candidate. bodies-14 cycles only among things at the same spot. No select-other or behind-pick exists. _[handoff 715; handoff 2634 item 6 (camera-03 not done on purpose); dec_sketch_bodies_2026_12_12b (bodies-14)]_
- **constraints-03**: The solver reports dof per plane, but nothing in interaction/ or ui/ reads it, so no free/defined indicator is shown. _[handoff 2590 group (line ~7848); solver.mjs:17,455 and solve.ts:23,355 compute dof]_
- **solids-revolve-world-axis-not-pickable**: No record entry or code makes a world axis a revolve axis. _[picking.ts:40 (an 'axis' kind exists); revolve.ts:74 (axis is the mover's orb)]_
- **files-15**: None of the listed gaps is addressed: no drawing/PDF export, recent files, visible-only export or STEP colours. The reduce limit is still 12,000 (300,000 triangles are read) and userAgent is still embedded in saves. _[dec_exchange_gaps.md:23; q_mesh_body.md:15; snapshot.ts:51]_
- **gaps-09**: Repeat still takes the whole body. Hole patterning and mirroring are not built, and the selected hole wall is still ignored without a word. _[handoff 946 ('Not done: a repeat of a face or of a hole's cut'); handoff 961]_
- **gaps-08**: No trace in handoff, decisions or code that the typed push size is measured from the nearest wall, or that a number or line is shown. _[]_

## needs-human-decision (1)

- **touch-second-tap-ignored**: The decision is not human-reviewed; no later change or question found. _[dec_touch_sketching status provisional, origin ai-unreviewed (in_283)]_

## needs-page-look (3)

- **bodies-17** (Flush mate leaves body floating): Human believes it fixed (dec_body_alignment), not checked; no code change in this pass. _[dec_sketch_bodies_2026_12_12b (Not built: bodies-17)]_
- **touch-number-bubble-covers-drag-icon** (Number bubble over finger icon): Left as layout needing a phone-sized page; dec_touch_hints_labels says bubbles clear bottom bar only. _[dec_touch_minors_2026_12_12 (Not changed)]_
- **inspect-model-tool-no-instruction** (Model tool says nothing): No decision or handoff names it; code has note 'click where the middle of it goes', whether shown in bar unknown. _[app/src/interaction/modeltool.ts:154]_

## partly-fixed (40)

- **files-01** (Open over unsaved work loses it): Seen in a page: opening makes a separate project and the earlier one comes back. Not exercised: the leave-page prompt, a drop, the offline queue and conflict rule (no server). _[handoff in_2576; dec_save_on_every_edit; main.ts:257 projects store, :632 Projects list, :656 open as a new project]_
- **gaps-01** (Hole 10 mm from end does not follow longer plate): Fixed by reading, then page-seen only on a box (hole moved 10 to 20, volume right). The report's own two-hole plate and History-pencil edit were not tried, and the handoff says it is not known to be the whole fix. _[handoff in_2574 and in_2576; solve.ts:283 (rebindAnchors moved, compile second pass)]_
- **firstrun-01** (Empty start: no hint, help or labels): Not built under this id; it was handed to the learn guide, which is provisional and has a tutorial row in the ... menu. Whether it covers the empty start and the unlabeled ring is not confirmed. _[dec_touch_targets.md:15 (left to the learn guide); handoff in_2632; appmenu.ts:9 (Open tutorial row); dec_learn_guide (provisional, ai-unreviewed)]_
- **camera-07** (Open and X/Y/Z views do not frame the model): Framing on open is built (compiled only). The X/Y/Z buttons keep target and distance on purpose, and the human declined a fit-all button, wanting a find-your-way button borrowed from next/ instead (in_2617, not checked here). _[lastseen.ts:34 (framing on open, in_2578); handoff in_2612; dec_measure_is_of_the_body 'Not done'; human-input in_2617 answer 3 (no fit-all button)]_
- **sketch-drag-closed-not-joined** (Dragged endpoint snapped on another looks joined but is not): Join corners is offered, never auto-applied (human's rule); declining leaves the figure able to open on a later drag; compiled only. _[dec_join_offered_on_drop (in_2617, in_2586); control/handles.ts:599]_
- **sketch-dimension-type-refused** (Dimension then typed number is refused): Typed number now sets the value, seen in a page; the stray number box over the bottom bar was never looked at (handoff 2129 'not fixed'). _[dec_sketch_typed_sizes_hold rule 4 (in_2586); handoff 2129 and in_2587 page check (50 Enter sets the relation)]_
- **constraints-02** (Delete constraints to proceed removes non-conflicting ones, no choice): Now deletes the fewest (one victim in the page check, Verticals kept); still no user choice of which, and the two-different-lengths all-constraints case not seen. _[dec_constraints_say_what_they_do rule 1; session.ts:286 fewest; in_2591 page check in handoff 2139]_
- **bodies-03** (Deleting original of pasted body deletes copy): Delete is now refused while copies exist (not made independent as in_435 wanted); compiled only, not seen in a page. _[dec_nothing_taken_away_unasked point 3, in_2578; actions.ts:281]_
- **history-dimension-field-numbers-only** (Sketch dimension box takes no formulas, fails silently): Sums and units read, box stays red with reason; parameter names like h*2 deliberately not built; compiled only. _[dec_typed_numbers_are_read points 3 and 4, in_2578]_
- **history-broken-step-message-and-cascade** (Broken step jargon and cascade failure): Plain words and rounds no longer cascade; reselect-the-edge repair not done; cascade kept for other step kinds; real broken step not seen in a page. _[stepwords.ts, in_2598/in_2607; dec_failed_round_leaves_the_rest in_2617]_
- **touch-hit-targets-too-small** (Touch targets under 44 px): Coarse pointer gets 44 px buttons, ring, bar; lock toggle, sign key, origin dot, constraint badge not done; compiled only. _[dec_touch_targets, in_2632; ui/look.ts COARSE]_
- **touch-no-onboarding-empty-start** (No hint that long press opens menu): Not built as a hint; left to the learn guide (ported into app/, provisional, ai-unreviewed), which teaches the long press; empty start itself unchanged. _[dec_touch_targets line 15, handoff in_2632 (4), dec_learn_guide]_
- **gaps-06**: Typed -6 on a face now refused ('would leave nothing') seen in a page; single-circle cut shows 'Sketch hidden after extrude / Show'; the two-sketch multi-figure case not reproduced and no file, marked 'not done'. _[handoff in_2587 and 7973 (in_2634); in_2586]_
- **firstrun-17**: Capital first letter, red refusals and restore-offer time done; the reserved empty strip is not mentioned. _[dec_camera_firstrun_2026_12_12.md:11; handoff 2218]_
- **sketch-double-click-junk**: A double click makes no figure and a tiny rect or circle is refused; a 0.006 mm line from other routes is not stopped. _[pointer.ts:597; dec_small_fixes_2026_12_12.md:15]_
- **sketch-offset-loses-selection**: The doubled prompt is fixed; the Sketch ring selecting the plane, which drops the figure, is left for the human. _[modal.ts:573-580; dec_sketch_minors_2026_12_12.md:20,24]_
- **solids-fillet-silently-degrades-on-edit**: Now said by the failed-round note of dec_failed_round_leaves_the_rest; the shape still changes. _[dec_solids_minors_2026_12_12.md:19; in_2634]_
- **solids-invalid-numbers-ignored-silently**: A typed 0 says 'nothing is made'; revolve past 360 and huge or tiny extrudes left as they are. _[modal.ts:320; dec_solids_minors_2026_12_12.md:15]_
- **bodies-07** (Copy message promises onto a face): Message now says copy beside original; paste still always beside, nothing selected after paste not addressed. _[dec_bodies_minors_2026_12_12]_
- **bodies-10** (Invalid numbers swallowed (scale, repeat)): Scale 0 now said; repeat counts non-whole/<1 refused, 0-apart said, (mm) tooltips gone; round-repeat degree sign unchecked. _[dec_sketch_bodies_2026_12_12b; dec_solids_minors_2026_12_12]_
- **bodies-12** (Boolean tools inconsistent feedback): Add/Intersect say what they did; Subtract keeps targets lit; still no pick/preview for Add/Intersect; compiled only. _[dec_sketch_bodies_2026_12_12b]_
- **history-delete-warnings-inconsistent** (Delete warnings miscounted/missing): Only wording changed (press delete again); miscount and missing sketch warning not addressed. _[dec_review_rest_2026_12_12]_
- **history-row-order-and-names** (Row names and order): Rows numbered, steps renamable by double click; sketch row order after delete not changed (needs page look). _[dec_history_inspect_2026_12_12 item 8]_
- **files-08** (Internal ids in exported names): 3MF/zip use body names, STEP header plain; STEP product names and IGES filename line not changed. _[dec_files_minors_2026_12_12; dec_small_fixes_2026_12_12]_
- **files-11** (Ctrl+S is Export dialog each time): Name always <name>.cad.json; quick save and remembered format not built. _[dec_files_minors_2026_12_12]_
- **inspect-section-plane-undiscoverable** (Section plane undiscoverable): Wording fixed, Stop cutting/Cut the view in bar; plane still chosen only from its edge. _[dec_history_inspect_2026_12_12 item 1]_
- **inspect-gear-made-of-counts** (Gear Made of counts): Renamed 'Drawn with', says round face is several pieces; counts themselves not changed. _[dec_keys_and_pushthrough_2026_12_12]_
- **firstrun-03**: R C L E F M and X Y Z O now bound by default (compiled only); T K N H still unbound and README line 14 still says 'X Y Z N and H'; ring tooltips showing keys not checked. _[in_2661; dec_keys_and_pushthrough_2026_12_12; app/src/shared/settings.ts:40-47]_
- **firstrun-08**: Every edit is stored per project, a Saved word shows and beforeunload asks only when unsaved; but tab title is still 'CAD' (no document.title in src) and export still proposes 'model' (exportfile.ts:33). _[dec_save_on_every_edit; Handoff 2114; app/src/main.ts:261 saveWords]_
- **firstrun-14**: O opens the ring, arrows and Enter drive it, arrows tilt view (compiled only); main page still has almost no role/aria-label and Tab is not a focus walk. _[in_2672; Handoff 2210 (line 8093); dec_camera_firstrun_2026_12_12]_
- **firstrun-18**: Projects list and restore-offer wording and saved-view-on-open built; no help/shortcut reference, view cube, persp/ortho, grid/snap size, dark theme, extra units or refit on resize found; no decision on them. _[dec_camera_firstrun_2026_12_12; dec_save_on_every_edit; dec_files_windows_2026_12_12]_
- **camera-08**: X Y Z keys and fit-on-open exist; fit-all button declined by the human; no view cube, no persp/ortho switch, H and N still unbound. _[in_2617 (no fit-all button; find-your-way button borrowed from next/); in_2672 (X Y Z keys); Handoff 2116 (fit on open)]_
- **solids-holes-are-anonymous-revolves**: Fastener holes are now named in History ('Clearance hole M3', compiled only); still sketch + revolve steps, no separate editable Hole feature. _[dec_history_inspect_2026_12_12 item 3 (in_2670); dec_solids_minors_2026_12_12 ('a Hole step ... is a feature, not a fix')]_
- **bodies-08**: M and E F now work, rotate/scale deliberately have no key (T K dropped); W A S D game mode stays on purpose (firstrun-02 in dec_review_rest); Ctrl+A select-all not found in src. _[in_2661; dec_keys_and_pushthrough_2026_12_12]_
- **bodies-11**: Snapping on one or two arrows to faces, corners, edges built, typecheck only and not seen in a page; no overlap or interference notice found. _[dec_body_alignment 'Built' (in_2662, Handoff 2203); handles.ts:397 cites bodies-11]_
- **history-missing-reorder-suppress**: Rows carry numbers and a step that made no body can be renamed by double click; reorder, suppress, context menu, units in parameters not built. _[dec_history_inspect_2026_12_12 item 8 (in_2670)]_
- **files-10**: Projects… list and save word exist, project saved as <name>.cad.json; no New project item, tab title still 'CAD', save-as name still defaults to 'model'. _[dec_save_on_every_edit; appmenu.ts:7 Projects…; dec_files_minors (files-11 name)]_
- **inspect-measure-no-mixed-distances**: A hole and a flat face parallel to its axis now give axis to face, and rims give centre to centre. Corner-to-face, corner-to-edge and edge-to-face distances are still missing. _[dec_measure_report.md:59; handoff 2139 (in_2627, gaps-10)]_
- **inspect-missing-pro-features**: Hidden-body indicator/Show all and a snapping setting added (compiled only); units, appearance, density, threads, text, drawings, section presets not built. _[dec_bodies_minors_2026_12_12 (bodies-15 Show hidden bodies in View ring); dec_history_inspect item 1 (section bar); dec_keys_and_pushthrough (snapping row)]_
- **inspect-origin-dot-invisible-button**: Tool-on case and way back for the axes mended (compiled only); the touch first-tap-at-centre remnant not traced. _[dec_solids_minors_2026_12_12 (dot lets click through while a tool is on); dec_touch_minors_2026_12_12 (View ring 'Hide axes and planes')]_

## gap-product-decision (4)

- **sketch-missing-tools**: Slot, text, point, ellipse, construction toggle, extend and relation-keeping copies: no trace in record or code; a trim tool and spline exist already. _[dec_sketch_minors_2026_12_12 (none of the tools)]_
- **solids-missing-pro-features**: Join/cut option, keep-tools booleans, scale base point, whole-body fillet: no decision or code trace; features for the human to choose. _[]_
- **bodies-18**: Appearance, material library, mass, interference, align/distribute, assemblies, labels on ring icons: no decision; only Show hidden bodies and the align bubbles (dec_body_alignment) came since. _[dec_bodies_minors_2026_12_12 (bodies-15 only: Show hidden bodies)]_
- **touch-missing-pro-touch**: Minors were mended (ring placement, pinch on buttons, phone wording), but no fit control, twist, phone-specific settings or hiding of Game mode; human's call. _[dec_touch_minors_2026_12_12; dec_touch_hints_labels_2026_12_12]_

## not-reproduced (5)

- **gaps-03**: Reconstructed plate did not reproduce; reviewer's saved-and-reopened file not at hand; hole-wall resize not seen; left open on roadmap. _[handoff 7785 (in_2581 page check); 7773]_
- **gaps-04**: Reconstruction (holes dimensioned from two edges, side push) worked; the report's own st5.json not at hand; reviewer-visible refusal still possible. _[handoff 7785 (in_2581); 7773 'cause not found']_
- **camera-16**: corrected after the audit, from this session's own record _[page check in_2677]_
- **firstrun-10**: Refusal reason is shown but far from the row; row stays armed; residual polish not addressed. _[review text; no later change found]_
- **bodies-16**: A real double click works; not touched since. _[review text (test artefact of a 0 ms double click)]_

## declined-by-human (10)

- **sketch-letters-start-game-mode** (W A S D / Space start game mode while typing): Human said game mode must stay allowed while sketching; way back is Esc then N or X/Y/Z. _[in_2578; dec_straight_view_and_framing rule 4; handoff 2183/2639 (D exception tried then taken back)]_
- **sketch-line-no-chain** (Line tool does not chain (no polyline)): Human declined; in_150 behaviour (click on a vertex goes on) stays. _[in_2617 ('4 no I dont want a polyline'); dec_sketch_typed_sizes_hold 'Not done']_
- **firstrun-07**: Human\: a click on a pane orthos to the plane and hides the pane; no change. _[in_2671 item 5; dec_camera_firstrun_2026_12_12]_
- **firstrun-11**: No units in the bubbles; the unit is a system-wide setting. _[in_2671 item 6]_
- **camera-13**: No change: the origin can be hidden with its eye icon. _[in_2673 item 2]_
- **camera-14**: No special zoom rules. _[in_2671 item 3]_
- **camera-17**: Tutorial system already shows the gestures; ring stays icon-only (in_2106). _[in_2671 item 4]_
- **constraints-01**: The human wanted W A S D always to begin game mode; the D change was taken back; Reset camera view is unchanged. _[in_2639; dec_sketch_keys_and_fields.md:15]_
- **solids-handles-and-origin-marks-overlap**: corrected after the audit, from this session's own record _[in_2673 (origin has an eye icon); in_2682 tilt after Exit sketch]_
- **history-edit-shows-no-current-value** (Pencil edit shows no current value): corrected after the audit, from this session's own record _[in_2673: History stays a plain list, a click shows the value in the world view]_

## by-design (15)

- **firstrun-02**: A tap of W A S D starting game mode is on purpose; D exception taken back (in_2639). _[dec_review_rest_2026_12_12.md:24]_
- **firstrun-15**: Recorded as 'already covered', no change; I did not check the code for Esc closing History. _[dec_camera_firstrun_2026_12_12.md:15]_
- **camera-03**: Not done on purpose: the round arrow appears at the clicked point (in_1950); recorded as already covered. _[handoff 7973 item (6); dec_camera_firstrun_2026_12_12.md:15]_
- **constraints-14**: Ring stays icon-only with nothing dimmed; default keys per constraint left as a question to the human. _[dec_sketch_keys_and_fields.md:19; in_2106]_
- **gaps-13** (Select similar one edge, direction off): Direction rule starts off on purpose. The one-edge chip and the silent leftover slot edges after the round are not addressed. _[similar.ts:2,186; dec_selection_tools.md:53; dec_interaction_spec.md:56]_
- **firstrun-06**: Normal to with nothing selected starts a sketch on purpose; the UX surprise was not raised again. _[review text; no later change found]_
- **camera-09**: Tooltip 'selected plane' wording and loss of the face selection not changed since. _[review text; selecting the world plane is a recorded decision]_
- **camera-15**: No label or leave-hint for game mode added. _[dec_flying_camera_and_touch_aids (in_300, in_302); dec_review_rest_2026_12_12 (firstrun-02: tap of W A S D starts game mode on purpose)]_
- **solids-fillet-too-big-makes-other-shape**: Behaviour intended; the vanishing message UX point was not changed. _[dec_edits_saturate (in_405); dec_solids_minors_2026_12_12 (fillet note, in_2634)]_
- **solids-loft-needs-split-for-square-to-circle**: Message already names the fix; no later change. _[dec_loft_sketches (refused unless Split to match)]_
- **solids-sweep-default-leaves-sketch-plane**: 'Along the line' is the decided default; no later change. _[dec_sweep_modes (in_657, in_658)]_
- **bodies-13**: No join/new-bodies choice or merge notice added since. _[dec_mirror_copy (the kernel joins touching copies)]_
- **history-undo-of-inserted-step-comes-back**: Decision stands; undo now shows a red fading ghost and says 'Undid: ...' (compiled only). _[dec_history_navigation (in_2023); dec_insert_step point 2; dec_history_inspect item 5]_
- **files-04**: Decision explicit; no visible-only choice or notice added; review suggests asking the owner. _[dec_hidden_bodies point 6 (export not changed by hiding)]_
- **inspect-material-no-effect-on-weight**: Weight stays at PLA density by decision; no density setting or library built; feature gap. _[dec_measure_report item 6 (density is settings.measure.densityGramsPerCm3)]_

## fixed (102)

- history-rolled-back-file-loses-later-steps: handoff in_2574/2575 (dec_save_on_every_edit: file saved rolled back opens inserting); page-seen in in_2576 (cursor 1 of 3, new command makes 4)
- gaps-02: handoff in_2574/2576; operation/anchors.ts:243 (turnedWith side)
- firstrun-04: handoff in_2632; controller.ts:383 (turn to 3D home angle); frame.ts:525 (bar says pull arrow or type a number); dec_normal_cad_sketches.md:62
- camera-01: camera.ts:22 (eye keeps a fixed distance back whatever the zoom); handoff in_2578 and in_2612; dec_straight_view_and_framing
- camera-02: boxselect.ts:60 (three samples along the edge); dec_measure_is_of_the_body item 3; handoff in_2612 and in_2613
- camera-05: handoff in_2612 and in_2613 (pointer.ts hit0 change); dec_measure_is_of_the_body item 4
- sketch-typed-size-mangled: dec_typed_numbers_are_read (in_2578); app/src/shared/numbers.ts:28 appendTyped, operations.ts:873
- sketch-typed-lock-is-not-a-constraint: dec_sketch_typed_sizes_hold rule 1 (in_2584); control/modal.ts typedLocks; handoff 2127; in_2617 keeps typed sizes as locks
- sketch-offset-inside-out: dec_sketch_typed_sizes_hold rule 3; handoff 2127 (offset.ts side-direction check, message in commitOp)
- sketch-line-tab-concatenates: dec_sketch_typed_sizes_hold rule 2 (in_2584); handoff 2127 (FIELDS, lineNext in tools.ts)
- constraints-06: dec_typed_numbers_are_read rule 3 (in_2578); handoff 2138 'constraints-06 came with dec_typed_numbers_are_read'
- constraints-09: handoff 2138 (in_2590); in_2591 page check: Parallel on two Verticals and Equal refused 'that is already true of this sketch'
- solids-overlap-figure-unpickable: handoff in_2627 (4), page-checked in_2630; app/src/operation/regions.ts:420
- solids-typed-comma-plus-dropped: dec_typed_numbers_are_read, in_2578, handoff ~7770
- solids-fillet-prompt-typed-moves-body: dec_typed_number_goes_where_it_is_aimed, in_2582, page check in_2583
- solids-zero-size-deletes-body: dec_nothing_taken_away_unasked point 1, in_2578; handoff ~7773 'nothingLeft'
- bodies-01: in_2582, in_2583 page check; operations.ts:1027
- bodies-02: in_2583 page check; modal.ts:386
- bodies-06: handoff in_2627 (3), page-checked in_2630; pointer.ts:907
- history-undo-after-step-edit-removes-last-feature: dec_nothing_taken_away_unasked point 4, in_2578; handoff ~7773 History.lastAt
- history-move-edit-not-undoable: dec_nothing_taken_away_unasked point 4 (History.replaced), in_2578
- history-oversize-fillet-after-edit-is-silent: handoff in_2634 (1), in_2640; session.ts:401; dec_failed_round_leaves_the_rest addition
- history-parameters-cannot-drive-steps: handoff in_2634 (2); dec_named_parameters line 29; modal.ts:347, recognizer.ts:43
- history-no-rollback-indicator: dec_broken_and_rolled_back_say_so, in_2598; page-checked in_2607; ui/controls.ts:65
- touch-stuck-handle-drag: handoff in_2632 (1); input/touch.ts:48
- inspect-fastener-typed-number-resizes-body: handoff in_2582 (dec_typed_number_goes_where_it_is_aimed); main.ts dispatch drops typed digits while fastener panel open
- inspect-section-corrupts-measure: dec_measure_is_of_the_body; handoff in_2612; app/src/interaction/measure.ts:51 (!p.cap), part.ts:31 (cut)
- inspect-delete-edge-destroys-body: dec_nothing_taken_away_unasked (in_2578); modal.ts:906 doDelete guard; handoff 7911 lists it as done
- inspect-inches-ignored-by-measure: dec_measure_is_of_the_body; handoff in_2612; measure.ts:264 inUnitsText
- gaps-05: dec_sketch_typed_sizes_hold item 5; controller.ts:196; handoff in_2587 page check passed
- gaps-10: dec_measure_report.md:59; handoff in_2627 (7953)
- gaps-11: handoff in_2627; app/src/interaction/transfer.ts:108
- firstrun-05: dec_review_rest_2026_12_12.md:18; modal.ts:573-580
- firstrun-09: dec_review_rest_2026_12_12.md:22
- firstrun-12: dec_review_rest_2026_12_12.md:16
- firstrun-13: dec_review_rest_2026_12_12.md:19
- firstrun-16: dec_review_rest_2026_12_12.md:20
- camera-04: picking.ts:166; handoff 7973 (5); in_2634
- camera-06: camera.ts:171; in_2634
- camera-11: boxselect.ts:72; in_2671
- camera-12: dec_files_windows_2026_12_12.md:14; in_2673
- sketch-paste-stacks-copies: modal.ts:1188; dec_sketch_minors_2026_12_12.md:15
- sketch-rotated-view-wrong-size-chip: entry.ts:56; dec_sketch_minors_2026_12_12.md:19
- sketch-snap-cannot-be-overridden: in_2668: snapping on/off key action and Settings row (`snapToggle`)
- sketch-polygon-edges-field-lies: tools.ts:281; dec_sketch_minors_2026_12_12.md:17
- sketch-invalid-number-silent: modal.ts:278; dec_sketch_minors_2026_12_12.md:18
- sketch-undo-mid-figure: modal.ts:921
- sketch-view-turns-on-figure: in_2668: a left drag inside a figure while sketching no longer orbits (`orbitOrCorner`)
- sketch-delete-open-sketch: bodies.ts:61; dec_sketch_minors_2026_12_12.md:22
- sketch-hint-marks-hidden: dec_touch_hints_labels_2026_12_12.md:15; handoff 2219
- sketch-no-shortcuts-icon-only-ring: in_2661 letters R C L E F M, in_2672 O for the ring; the ring stays icon-only (in_2106)
- constraints-05: bubbles.ts:290; handoff 2590
- constraints-07: dec_constraints_say_what_they_do.md:18; handoff 2590
- constraints-08: pointer.ts:278; handoff 2590
- constraints-10: dec_constraints_say_what_they_do.md:18
- constraints-11: handoff 7992 and 8116 (in_2679)
- constraints-12: frame.ts:699; handoff 7993
- constraints-13: modal.ts:554
- solids-origin-click-hides-axes: worldorb.ts:26; dec_solids_minors_2026_12_12.md:17
- solids-push-through-flips-body: in_2661: a push through erases the whole body (`pushedThrough`)
- solids-number-meaning-not-shown: in_2682: a word beside the typed number (compiled only)
- solids-edge-length-field-next-to-fillet-arrow: in_2682: "Length" on a measured length (compiled only)
- solids-right-click-does-not-take-the-face: modal.ts:838; dec_solids_minors_2026_12_12.md:16
- bodies-04: dec_bodies_minors_2026_12_12
- bodies-05: dec_small_fixes_2026_12_12 (session.ts dropRedo)
- bodies-09: dec_sketch_bodies_2026_12_12b (foldMove, modal.ts)
- bodies-14: dec_sketch_bodies_2026_12_12b (pointer.ts hit0)
- bodies-15: dec_bodies_minors_2026_12_12
- history-sketch-edit-not-rolled-back: dec_files_windows_2026_12_12 (frame.ts hiddenItemsOf)
- history-invisible-undo-steps: dec_history_inspect_2026_12_12 item 5 (undoghost.ts)
- history-undo-in-tool-removes-body-under-it: dec_history_inspect_2026_12_12 item 6 (sketchOn.from)
- history-ctrlz-during-step-edit-leaves-rollback: dec_history_inspect_2026_12_12 item 7
- history-keys-on-list: dec_history_inspect_2026_12_12 item 9
- files-02: dec_files_minors_2026_12_12
- files-03: dec_files_windows_2026_12_12
- files-05: dec_files_minors_2026_12_12
- files-06: dec_files_minors_2026_12_12
- files-07: dec_files_minors_2026_12_12; dec_small_fixes_2026_12_12
- files-09: dec_files_minors_2026_12_12
- files-12: dec_files_windows_2026_12_12
- files-13: dec_files_minors_2026_12_12
- files-14: dec_files_minors_2026_12_12
- files-16: dec_files_minors_2026_12_12
- touch-ring-hold-fires-action: dec_touch_minors_2026_12_12
- touch-ring-overlaps-view-buttons: dec_touch_minors_2026_12_12; dec_touch_hints_labels_2026_12_12
- touch-longpress-blocked-by-bubble: dec_keys_and_pushthrough_2026_12_12 (bubbles.ts longPress)
- touch-origin-dot-hides-axes: dec_touch_minors_2026_12_12
- touch-history-bar-not-draggable: dec_touch_minors_2026_12_12; dec_review_rest_2026_12_12
- touch-badge-over-exit-sketch: dec_touch_hints_labels_2026_12_12 (main.ts bottomBarRect)
- touch-gestures-dead-on-overlays: dec_touch_minors_2026_12_12; dec_small_fixes_2026_12_12 (dom-input.ts)
- touch-desktop-wording-on-phone: dec_touch_minors_2026_12_12; dec_sketch_minors_2026_12_12
- touch-portrait-initial-framing: dec_keys_and_pushthrough_2026_12_12
- touch-pans-mode-wheel-step: dec_touch_minors_2026_12_12
- inspect-section-picks-hidden-half: dec_review_rest_2026_12_12
- inspect-material-click-it-cannot-select-body: dec_review_rest_2026_12_12 (found already fixed)
- inspect-circle-edge-two-halves: dec_history_inspect_2026_12_12 item 2
- inspect-fastener-holes-anonymous-history: dec_history_inspect_2026_12_12 item 3
- inspect-panel-white-strip-and-header-overlap: dec_files_windows_2026_12_12 (page check in_2677)
- inspect-silent-invalid-numbers: dec_history_inspect_2026_12_12 item 4
- inspect-clearance-no-feedback: dec_review_rest_2026_12_12
- constraints-04: dec_sketch_typed_sizes_hold point 1 (in_2584); Handoff 2127ish line 7812; typedLocks in control/modal.ts
- solids-no-tool-shortcuts: in_2661; dec_keys_and_pushthrough_2026_12_12; settings.ts keys: extrude e, edge f, move m
