# Scan 3: a picture of a carving made into a 3D panel

**⋯ → Scan 3.** A trial (`dec_scan3d`), kept in this one folder so it can be taken out.
The plain background is cut off, the depth is guessed from light and shade (bright stands out, dark is cut in), and the panel can be
added to the model as a mesh body or saved as a `.glb` with the picture's colour on it.

## Limits

- One picture holds no depth: figures come out as shallow reliefs, a dark stain reads as a hole, a bright one as a bump.
- The picture should be taken straight on: a slant is not undone.
- A background that is not plain is kept as part of the panel. Holes right through the panel are not cut.
- A mesh body in the model has no colour.

## Taking it out

1. Delete this folder.
2. `app/src/main.ts`: the `createScan3d` import and line, the `scan:three` branch, and `"scan:three"` in `MENU_KEYS`.
3. `app/src/interaction/appmenu.ts`: the `scan:three` row, icon and place. `app/src/interaction/preferences.ts`: the `scanThree` row.
4. `tools/check_layers.py`: `"scan3d"` in `FEATURES`.
5. The texts below, from `app/src/locales/` (left there, they do no harm), and `dec_scan3d`.
6. `npm run typecheck`, then `python3 tools/check_layers.py`.

## Texts only this folder uses

- "Scan 3"
- "Smoothing"
- "Save with colour"
- "Add to model"
- "Choose a photo of a carving, taken straight on, on a plain background."
- "Type a size above 0."
- "Drag to turn. The depth is guessed from light and shade."
- "The panel could not be added to the model."
- "Panel added to the model"
