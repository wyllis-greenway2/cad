# The 2D scan system

A photo of something flat or carved becomes a sketch: **⋯ → Scan to Sketch** (part trace, line art, filled shapes, repeated shape; **Find patterns** in line art, `compiler/compose.ts`).
A trial (`dec_scan_part`, `dec_scan_line_art`, `dec_scan_area_filled`, `dec_scan_repeat`): kept in this one folder so it can be taken out.
The folders inside are the app's layers, and `tools/check_layers.py` holds them to the same rules; only `main.ts` may import from here.

The picture stands in the world view (`dec_scan_world`) and the scan's sketch is made for real over it and left open to draw in (`dec_scan_live_sketch`); the host's `show`, `lookAt`, `onPlane`, `sketch` and `inView` in `main.ts` are for that.

**Your scans** (`dec_scan_reopen`): Make sketch also keeps the picture and settings in the browser; the Scan Part screen opens them again, and Make sketch then draws a new sketch.

## Taking it out

1. Delete this folder.
2. `app/src/main.ts`: the `createScan2d` import and line, the `scan:part` branch, `scan2d` in the `again:` of `createScanStart`, and `"scan:part"` in `MENU_KEYS`.
3. `app/src/interaction/appmenu.ts`: the `scan:part` row, icon and place. `app/src/interaction/preferences.ts`: the `scanPart` row.
4. `tools/check_layers.py`: `"scan2d"` in `FEATURES`.
5. The throwaway experiments behind it: `prototypes/photo-outline`, `photo-solve`, `line-art`, `enhance-repeats`.
6. The texts below, from `app/src/locales/` (left there, they do no harm).
7. `npm run typecheck`, then `python3 tools/check_layers.py`.

Keep: `platform/photo.ts` (Carve face reads pictures with it), and the sketch speed-ups, equal radius on arcs and other fixes made
along the way. They are not part of this.

## Texts only this folder uses

- "Correct camera tilt"
- "Sheet under the part"
- "No sheet"
- "A4"
- "US Letter"
- "Lay the part on the sheet, with all four corners in the picture, on a surface of another colour."
- "No sheet was found. Show all four corners, on a surface of another colour."
- "The part is close in colour to what it lies on. Try a sheet of a very different colour."
- "Cleanup"
- "As measured"
- "Tidy"
- "Designed"
- "Idealized"
- "Make sketch"
- "Find patterns"
- "Perfect"
- "Strictness"
- "No patterns were found."
- "Repeats across"
- "Repeats down"
- "Left-right mirror"
- "Top-bottom mirror"
- "Slanted mirror"
- "Turns {0} times"
- "Scan to Sketch"
- "A flat part on a plain background, shot from above."
- "Tracing the photo…"
- "No part was found. Try a plainer background."
- "Type the width of the part."
- "The sketch could not be made."
- "Sketch made from the photo"
- "Scan as"
- "Part outline"
- "Line art from a photo"
- "Line art from a drawing"
- "Undo erasing"
- "Paint over the picture to erase lines."
- "No lines were found. Try another picture."
- "Filled shapes"
- "Darkness"
- "Choose area"
- "Whole picture"
- "Drag a box on the picture."
- "No shapes were found. Try another darkness."
- "Repeated shape"
- "One copy"
- "{0} copies combined"
- "Choose area round one copy of the shape."
- "Too few copies to combine: this is one copy alone."
- "The copies do not agree well enough to combine: this is one copy alone."
- "Press a box on the picture to leave that copy out or put it back."
