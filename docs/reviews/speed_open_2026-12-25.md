# What is still slow: where to start next time (2026-12-25)

An index of the findings; the detail is in the files named. Figures are from their own dates and were not measured again on 2026-12-25.

## Open
1. **Engine build with many through cuts**: about 105 s and 1.6 GB in node (28.6 s before `b569b2c9`). Tried and taken back: results change when fewer intermediate models are worked out, because the kernel depends on what it worked out before. Roadmap "## Now", item (c).
2. **First change after opening** waits for the shapes to be built again (median 0.11 s, worst 10 s on the fixtures). Keeping built shapes in the browser is approved (`dec_speed_audit_fixes` item 6, `in_3245`), **not built**; keeping them in files or on a server is not decided. `design_saved_shapes_2026-12-23.md` (stage 1, the opening result, is built).
3. **Some edits**: diameter and hole changes of 1.1 to 2.4 s; full moves on square parts 3 to 8 times slower than before (the price of the move mend). Roadmap "## Now".
4. **Line art sketches**: freezes of 1 s at 240 curves, 6 s at 1300. Roadmap, "Line art in Scan".
5. **The owner's laptop** overheats and slows everything: `slow_machine_2026-12-24.md`. Its note that the view redraws continuously while waiting was read from the code, not measured.
6. **A device slow only at working the model out** is not noticed by the speed check (`dec_speed_check`).

## Also read
`speed_audit_2026-12-23.md` (causes), `speed_results_2026-12-23.md` (before and after), `tools/speed_bench.ts` (the comparison; see the roadmap on listings that differ between folders).

## Not known
How the app feels in a browser today: much was added by other sessions since the last measurement.
