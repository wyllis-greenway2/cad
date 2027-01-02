---
id: dec_scan3d
kind: decision
status: accepted
origin: human
human_input: in_3781
date: 2026-12-27
---
# Scan 3: a picture of a carving becomes a 3D panel, in its own folder

**⋯ → Scan 3** takes a picture of a carved panel and makes a 3D panel that looks the same. A trial, all in `app/src/scan3d/`, so it can
be deleted (its README says how).

The AI's choices, not reviewed: the plain background is cut off; depth is guessed from light and shade with no model and no new
dependency; starting sizes 300 mm wide, 20 mm deep, 8 mm thick; "Add to model" makes a mesh body; "Save with colour" writes a `.glb`
with the picture on it; "scan 3" was taken as the row's name.

**The depth model** (`in_3790`, the human's): the depth comes from Depth Anything V2 Small, run in the browser (`app/src/scan3d/model/`,
licence in `docs/licenses.md`). The AI's choices, not reviewed: the 27 MB file; 770 points on the longer side; a little of the light's fine
part added back; a "Depth model" tick box to compare with light and shade alone; the runtime sealed in a frame with no access to the app's
storage and no connections. Open: the model's training pictures' terms (a lawyer, before a paid release).

**Changed after the first use** (`in_3795`, the human's; the fixes proposed by the AI): the 50 MB 16 bit model; the shape is the model's alone, with
a **Fine detail** slider that starts at nothing for the light's finer part; the depth range is taken from the panel's points; **Set panel
corners** cuts the panel out by four dragged corners and lays it flat. Light and shade alone is still used if the model is off or cannot run.

**While the depth is read** (`in_3797`, the human's) a turning mark is shown, not the light-and-shade panel. **The background** is cut away by
itself only when the photo's edge is mostly one light colour (a dark photo lost its carving to the cut); **Remove background** switches it (the
AI's rule and tick box).

**More control** (`in_3798`, the human's yes to the AI's proposal): **Detail depth**, a percentage for the relief within each area with the broad
shape left alone; a light direction control for the preview; up to 480 cells on the longer side; nothing sliced off the model's highest or
lowest points.

**Something at once** (`in_3799`, the human's): while the depth is read the photo is shown as a flat panel, which rises into relief when the
answer comes. No light-and-shade steps in between (the AI's choice: the model gives no partial answer, so they would not be progress).

**Setup first** (`in_3800`, the human's): a chosen photo is only shown; the person chooses the part by four corners and presses **Make 3D**.
**Remove background** is off unless ticked and shades what it would take (the AI's choice; this replaces cutting by itself for a light edge).

**In the world view** (`in_3802`, the human's): Scan 3's own preview is gone; the panel is drawn in the world view with the model put out of
sight, and only looking is let through (the AI's choice). The light is turned by the app's own sliders (`dec_look_controls`).

**All in the world view** (`in_3806`, the human's): the window asks for the picture, which lies in the world view and is cropped there by its corners; no
screen over the view. A photo worn on the part is matte. While the depth is read, a little of the light-and-shade depth comes slowly up, and the model's
replaces it when it arrives (this takes the place of the flat panel of `in_3799`). The AI's choices, not reviewed: half the guessed height at most; the
drop box with the picture mark in the window.

**Its own light and finish, and the photo fading** (`in_3811`, the human's): the window has the light sliders and a matte-or-gloss slider for the part;
after **Make 3D** the photo fades out, and **Show photo** brings it back. The AI's choices, not reviewed: it fades over six seconds while the shape rises;
the photo is matte and the part without it takes the usual finish, each with its own slider value; the finish is not carried into the model.

Undo and Redo while Scan 3 is open step through what was done in it (the photo, the marks, Make 3D, the settings, the light and finish sliders), not the model's history (`in_3814`).

Its window has a Mesh detail slider: the panel is built from the depth with 5 to 100 percent of the triangles, with the count shown (`in_3822`).

**Three filters** (`in_3848`, the human's; proposed by the AI after a trial on 11 photos, `prototypes/scan3d-repeat/`): sliders **Smooth, keep edges**,
**Flat background** and **Crisp cuts**, each from nothing, on the depth already read. A fourth, flattening the face, was left out (it wiped domed parts).
The AI's choices, not reviewed: the names, the order they apply in, and that 100% is the trial's full strength.

**Even depth** (`in_3852`, the human's; the idea theirs, after rejecting a two-level filter that flattened): a slider that evens the depth scale so high
points near by meet one top and low points one floor, keeping the carving. The AI's choices, not reviewed: areas of 1/24 of the long side, no
area stretched more than three times.

**The window tidied** (`in_3865`, the human's): the app's own wait sign; **Find shapes** is **Repair**; Depth is a slider among the sliders; no Depth model box
(the model is always used); **Smooth all** and **Smooth features**; of the light only its height; **Done** in place of Add to model; no Use the whole photo;
**Adjust photo** keeps the panel's rows below. The AI's choices, not reviewed: the headings Size, Shape, Smooth, View; matte-or-gloss and Back to default
kept; Depth from 1 to 100 mm. This replaces the Depth model box, the light sliders and those names above.

**Close-ups** (`in_3939`: hunt the loss down, do not add it back; the fix the AI's): the model reading the whole panel at once is what washes detail out,
so it is then given close-ups a third of the panel across, and their finer shape is added to the whole's (**Sharp detail**). Nothing is taken from the
photo's lines or grain. **Smooth all** is applied last. The panel's grid on the screen goes up to 640 cells on the longer side.

**A second model** (`in_3940`, then `in_4281` to `in_4286`, the human's; the model and method proposed by the AI): a surface-direction model, Marigold
Normals, gives the carving's fine shape and the depth model keeps the broad one. It runs on the computer serving the app, on its graphics card
(`app/scandetail/`); without one the panel is made as before. Approved to carry on and to build in; **not to be released before a lawyer has cleared
its licence** (`in_4283`, `docs/licenses.md`). The AI's choices, not reviewed: it is set by **Sharp detail** and takes the halves' place; **Fine
detail** goes to nothing when it arrives; it is not used without a graphics card.

**Fine detail cleaned** (`in_3944`, the human's idea; the method the AI's, `compiler/detail.ts`): no lone specks, smoothed along each ridge and groove and
not across, faint grain to nothing, tops levelled; the dial goes to 200%.

**Speed** (`in_3945`; the choice the AI's): close-ups are read only when **Sharp detail** is turned up, and it starts at 0.

**Fine detail in shadows only** (`in_3946`, the human's): it works where the photo is darker than its surroundings, and just beside.

**Variable mesh** (`in_3947`; the numbers the AI's): flat stretches of the panel are meshed with cells up to 16 wide, sharp places with single ones, within
0.4% of the depth; the screen's grid goes to 800 cells on the longer side and the saved file's to 1000.

**Cancel** (`in_3948`; Done and Esc treated alike by the AI): the part, its history and the model's reading are dropped, and the window opens empty.

**Edge mesh** (`in_3951`, `in_3952`, the human's idea; the method the AI's, `compiler/tin.ts`): on a whole rectangle, points are added where the surface is
furthest off, then edges are turned to lie along the shape. **Mesh detail** sets the triangle count, starting at 20%. A panel cut to its outline keeps
square cells.

**Carved lines** (`in_3958`; the method the AI's, tried on six panels): a slider, starting at 0, cuts the photo's thin dark lines into the carving, leaving
the flat ground alone.

**Stress test** (`in_3964`, 57 carvings; the changes the AI's): **Sharp detail** reads the panel once more, larger, in place of close-ups, and starts at
100%. **Remove background** cuts nothing when carving would be left outside. This replaces close-ups and Sharp detail from 0 wherever this entry says so.

**Two halves** (`in_3965`; the AI's): **Sharp detail** reads the panel's two halves larger, in place of one larger reading, and takes less blur off the
merge, which was making a glow round tall shapes.

**Closer to the picture** (`in_4278`; the changes and numbers the AI's, tried on the human's carvings): the photo is read at up to 1800 points, the
screen's grid is 1400 cells and the saved file's 1600, **Mesh detail** starts at 50%, and **Fine detail** is held back on flat ground. This
replaces the grid sizes and the Mesh detail start above.

**Smaller readings** (`in_3968`; the AI's): the first reading is 518 when halves follow, and a half has at most 610k points. No new sliders: the
methods' own values stay fixed.

**Narrow Fine detail** (`in_3969`): with a model's depth, Fine detail takes only what of the light is a few points wide, where it had blurred it
first and taken a wide band. Lines drawn on the surface to push or pull by hand were asked about and are not built.

**Editable lines** (`in_3970`): the photo's thin dark lines are shown as strokes over the panel; the person drags one out or in, sets its width, or
removes it. How they are found and shaped is the AI's.

**Finer lines** (`in_3973`): **Line width** goes finer, starts at half what it did and reads in millimetres; the lines drawn on screen are thinner.

**Graphics card** (`in_3976`): the depth model runs on it where it can, with the processor to fall back on, and the panel says which and how long.

**Local server** (`in_3988`): the depth is read by the server the app is served from, with the browser to fall back on, over an exchange a real
server can take over later. The sealed frame is left as it is.

**Upright, and tidied** (`in_3998`): the photo and the panel stand on the ZX plane facing the front; the less used rows are under **More**, none
removed. Which rows are the less used is the AI's.

**Brush** (`in_4004`, `in_4005`): push in, pull out or smooth where painted, with size and strength as the Sculpt tool has them; kept as strokes
over the panel, so sliders can still be moved. **Crisp cuts** is now **Steep cuts**. **Reset camera** covers the panel too.

**Chisels** (`in_4007`): the brush also cuts, as a V chisel or a round gouge, along the way drawn or along the photo's lines where painted.

## Rationale

The approach may not work out; removing it should not disturb the rest.
