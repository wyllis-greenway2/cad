# Scan to Impression (the folder's first name, Scan 3): a picture of a carving made into a 3D panel

**⋯ → Scan to Impression.** A trial (`dec_scan3d`), kept in this one folder so it can be taken out.
The plain background is cut off, the depth comes from a depth model (Depth Anything V2 Small, with a little of the light and shade for the
fine carving; if it cannot run, light and shade alone: bright stands out, dark is cut in), and the panel can be
added to the model as a mesh body or saved as a `.glb` with the picture's colour on it.

**Repair** (`compiler/shapes.ts`, `dec_scan_rebuild`), once the depth is read: straight frames, an even border, round rims, a repeat of
any size (`compiler/repeat.ts`) and a mirror are looked for, listed with ticks and drawn over a small copy of the photo; the ticked ones are built into the depth, as far as **Rebuild** says.
A border whose unit is carved takes its carving from the photo (`compiler/ornament.ts`); the likely carvings are shown to pick from.

## Limits

- One picture holds no depth: the model guesses it, and without the model a dark stain reads as a hole and a bright one as a bump.
- The picture should be taken straight on: a slant is not undone.
- Shapes are looked for on a whole rectangle only, and their outlines cannot be moved.
- A background that is not plain is kept as part of the panel. Holes right through the panel are not cut.
- A mesh body in the model has no colour.

It all happens in the world view. Scan 3's window asks for a picture: **Upload image**, or a picture dragged and dropped onto the page. The photo stands in the view, upright on the ZX plane and facing the front, and is only shown: four marks (`ui/cropmarks.ts`) are dragged around the part wanted (laid flat by them), **Remove background** (off by itself) shades
what it would take away, and nothing is made until **Make 3D**. **Fine detail** (starts at
nothing) adds the light's finer part to the model's shape, cleaned
(`compiler/detail.ts`: no spikes, smoothed along each ridge, tops levelled), up to 200%, and only in and beside the photo's
shadows, so that open faces stay smooth. **Detail depth** (100% is the model as it is) makes the relief within each
area deeper or shallower and leaves the broad shape. **Smooth features** (ripples go, steps stay), **Flat background** (what is nearly on the floor is laid flat) and **Steep cuts** (slopes
become walls) and **Even depth** (the depth scale evened so high points meet one top and low points one floor, the carving kept) start at nothing and work on the depth already read (`compiler/filters.ts`); pushed far they damage the carving. **Mesh detail** (5 to 100%, starting at 50%) sets how many triangles the panel has, and the count is shown. On a whole rectangle they are placed
where the shape needs them, along ridges and grooves (`compiler/tin.ts`); a panel cut to its outline keeps square cells, joined where flat. The photo is read at up to 1800 points on its longer side, and the grid
measured is up to 1400 cells on it (1600 in the saved file, which has the most triangles). On flat ground only a tenth of **Fine detail** is
applied, or the wood's grain would be pressed into it. **Carved lines** (0 to 200%, starting at 0) cuts the photo's thin dark lines into the carving, not the flat ground. **Sharp detail** (0 to 200%, starting at 100) has the depth model read the panel's two halves again, larger (each up to 1288 on its longer side),
after the first shape is shown, and takes from those readings what is finer. **Remove background** cuts nothing when carving would be left outside the cut.

While the depth is read the light and shade's guess comes slowly up in the flat photo, to half its height at most, then goes over into the model's
shape. A photo worn on the part is drawn matte. After **Make 3D** the photo fades out; **Show photo** brings it back. The window has a light height slider
and a matte-or-gloss slider for the part.

The photo and the panel are drawn in the world view (`ui/view/trial.ts`, the app's own) with the model out of sight; looking round and game
mode work, nothing else is picked or changed, Esc leaves. Undo and Redo step through what was done in Scan 3, not the model's history. The panel's lower left corner is at the origin, there and in the model.

## Surface detail

Where the computer serving the app can run it (`app/scandetail/README.md`: Python, a graphics card, a 2.5 GB model fetched once), a second model
(Marigold Normals) reads which way each point of the carving faces, and its fine shape is put on the depth model's broad one (`platform/detail.ts`,
`app/scandetailserver.ts`). It takes the place of the halves' readings: **Sharp detail** sets how much of it there is, and **Fine detail** goes to
nothing. Without it the panel is made as before. To take it out: `app/scandetail/`, `app/scandetailserver.ts`, its line in `vite.config.ts`.

## The depth model

`model/depth-anything-v2-small.onnx` (50 MB, the 16 bit form; Apache-2.0, `model/LICENSE.txt`, checksum in `docs/licenses.md`), run by onnxruntime-web
(MIT). Both are fetched from the app's own server, only when a photo is chosen. The runtime runs in a sealed frame
(`platform/depthframe.ts`): no access to what the browser keeps for the app, and no connections. Base, Large and Giant of the same model
are non-commercial: never put one of those in its place. The training pictures' terms are not checked: ask a lawyer before a paid release.

## Taking it out

1. Delete this folder, and `npm uninstall onnxruntime-web` in `app/` (and its two rows in `docs/licenses.md`).
2. `app/src/main.ts`: the `createScan3d` import and line, the `scan:three` branch, and `"scan:three"` in `MENU_KEYS`.
3. `app/src/interaction/appmenu.ts`: the `scan:three` row, icon and place. `app/src/interaction/preferences.ts`: the `scanThree` row.
4. `tools/check_layers.py`: `"scan3d"` in `FEATURES`.
5. The texts below, from `app/src/locales/` (left there, they do no harm), and `dec_scan3d`.
6. `npm run typecheck`, then `python3 tools/check_layers.py`.

## Texts only this folder uses

- "Scan to Impression"
- "Sharp detail"
- "Carved lines"
- "Sharpening the detail"
- "Smooth all"
- "Smooth features"
- "Adjust photo"
- "Reading the depth"
- "Looking for shapes"
- "Save with colour"
- "Drag and drop a picture here"
- "A carving, taken straight on, on a plain background works best."
- "Upload image"
- "Type a size above 0."
- "The panel could not be added to the model."
- "Panel added to the model"
- "Make 3D"
- "Drag the four round marks around the part you want, then press Make 3D."
- "Detail depth"
- "Flat background"
- "Steep cuts"
- "Even depth"
- "Remove background"
- "Fine detail"
- "Reading the depth. This can take a minute."
- "Drag to turn. The depth comes from the depth model."
- "The depth model could not run. The depth is guessed from light and shade."
- "Rebuild"
- "Straight frame"
- "Round rim"
- "Repeated pattern, {0} times"
- "Even border, {0} by {1}"
- "No shapes were found."

**Edit lines** (`compiler/lines.ts`, `ui/linemarks.ts`): the photo's thin dark lines, found as separate strokes and drawn over the panel. A stroke is dragged
up to pull it out or down to push it in; **Line width** sets the chosen one (or all, with none chosen); **Reset line** and **Remove line** act on the
chosen one. The surface is rebuilt when the stroke is let go. Undo takes each back.

The depth model runs on the graphics card (WebGPU) where the sealed frame can reach one with half-size numbers, else on the processor; an error or an
empty answer from the card sends the same picture to the processor. The note under the panel says which read it, and in how long.

The surface, the mesh, the shapes and the strokes are worked out in a thread of their own (`thread.ts`, `worker.ts`, `compiler/build.ts`), so the page stays free; the shape shown is the last one finished.

The depth is asked first of the server the app came from (`app/scandepthserver.ts`, `/__depth`: a picture's numbers in, the depth's out), which runs
the model natively with `onnxruntime-node`; where that is not there or fails, the browser reads it as above. A real server takes the same exchange.
**To remove the folder**, take out this file, its two lines in `vite.config.ts`, `app/.npmrc` and the package too.

The panel is made lying flat and stood upright at the end (`cornered`, `start.ts`): back face towards +y, carving towards the front, lower left
corner at the origin; the saved GLB stands y-up as glTF has it. The less used rows (Sharp detail, Carved lines, Even depth, Flat background, Steep
cuts, Smooth features, Repair) are folded under **More**.

**Brush** (`compiler/paint.ts`, `ui/paintbrush.ts`): push in, pull out or smooth where painted, on the panel's height grid, after every slider and the
strokes of Edit lines; strokes are kept as places in shares of the panel, so they hold as sliders move. Push and pull show while painted, smooth when let
go. **Reset camera** appears here too when the panel is out of sight.

**Chisels** (`carve`, `compiler/paint.ts`): **V chisel** and **Round gouge** are two more of the brush's doings. A stroke is the way gone, cut with a
sharp or a hollow cross-section, **Cut width** and **Cut depth** in mm, ends thinning out unless unticked. With **Only along the photo's lines** the
brush paints an area and the found lines under it are cut instead.

## Opening a scan again (`dec_scan_reopen`)

The step a panel is added as keeps the scan in its `scan` param (`../compiler/scansaved.ts`): the photo as a JPEG and every setting. The pencil on its History row calls `edit(stepId)`; Done replaces the mesh of that step, Cancel leaves it. The depth is read again each time.
