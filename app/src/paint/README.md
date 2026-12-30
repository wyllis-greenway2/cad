# Spray paint (`dec_spray_paint`)

A tool in hand (`interaction/inhand.ts`) that paints colours and pieces of pictures onto one body. `start.ts` is the
wiring, `compiler/skin.ts` the surface and what is done to its colours (by hand, and from its shape), `ui/palette.ts` the window of the palette,
`ui/picture.ts` the picture over the whole window,
`ui/handles.ts` the points of the cage.

The paint is kept only while the page is open: it is in no History step, no saved file and no export, and it shows only
while the tool is in hand.

## Taking it out
1. Delete this folder.
2. `main.ts`: the lines that name `paint` or `PAINT_ID`.
3. `ui/view.ts`: `setPainted` and `recolourPainted`.
4. `interaction/inhand.ts`: `stays` (if no other tool uses it). `interaction/control/pointer.ts` (the menu row, its place in Sculpt, its condition) and `modal.ts` (`tool:paint`).
5. `ui/icons.ts`: `spray`. `tools/check_layers.py`: `"paint"` in `FEATURES`.
