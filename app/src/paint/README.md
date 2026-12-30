# Spray paint (`dec_spray_paint`)

A tool in hand (`interaction/inhand.ts`) that paints colours and pieces of pictures onto one body. `start.ts` is the
wiring, `compiler/skin.ts` the surface and what is done to its colours (by hand, and from its shape), `ui/palette.ts` the bar's buttons and their cards, as Sculpt's are,
`ui/picture.ts` the picture over the whole window,
`ui/handles.ts` the points of the cage,
`ui/gpu.ts` the round brush on the graphics card (spray, blend; the circle is in the material, `ui/view.ts`). The same
is done on the processor where drawing is in software or the card fails its self-test.

Leaving the tool makes a History step (`paintBody`) that keeps the colours with the project (`compiler/keep.ts`); the
painted body is drawn over the model with them. A body whose shape a later step changes shows no paint. No export
carries it.

## Taking it out
1. Delete this folder.
2. `main.ts`: the lines that name `paint` or `PAINT_ID`.
3. `ui/view.ts`: `setPainted`, `recolourPainted`, `setCoats` and `paintParts`.
   `operation/scene.ts` `bodyPaint`, `operation/commands.ts` `paintBody`, `interaction/changewords.ts` (a project saved
   with paint then opens without it).
4. `interaction/inhand.ts`: `stays` (if no other tool uses it). `interaction/control/pointer.ts` (the menu row, its place in Sculpt, its condition) and `modal.ts` (`tool:paint`).
5. `ui/icons.ts`: `spray`. `tools/check_layers.py`: `"paint"` in `FEATURES`.
