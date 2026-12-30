# Scan 3: repeats, mirrors and reading in pieces (throwaway, `dec_scan3d`)

`python try.py photo model.onnx outdir x0 y0 x1 y1` (numpy, pillow, onnxruntime). The photos and pictures made are not kept here.

**Meant to learn:** does folding a repeating, mirrored frieze onto itself clean up the depth model's answer?

**Learned**, on one photo (an 860 by 341 carved frieze, four palm leaves), judged by the AI from shaded renders, not in the app:
- Reading the depth in overlapping pieces (each at the model's full input size, its broad shape taken from the whole) is clearly better:
  cleaner flutes and scrolls, less of the watermark, less dark one-sided edges.
- Combining repeats was worse, with mirrors and without: smeared scrolls, wobbly arches, seams at the joins. The period and axes were found
  and the copies matched 0.8 on edges (one end copy 0.5), but the bend that lines them up is not good enough. The idea is not disproved;
  this way of lining the copies up is not enough. A next try would fit one smooth warp per copy, or trace the curves and fit them.

**Does reading in pieces hold generally? No.** `pieces.py` on 11 of the owner's photos (judged by the AI from shaded renders), pieces at half
and at 0.7 of the long side:
- Clearly better: only the frieze above.
- About the same or slightly crisper: 4 (deities, flower, dark scroll, pierced panel).
- Worse: 6 (dark corner, small square, dark medallion, white mandala badly, tall narrow scroll, small scroll panel): detail washed flat in places.
- Larger pieces did not fix it. Likely (not shown): a piece of dense carving loses the context that lets the model see relief in it, and
  small photos have no more to give.
So not to be switched on for every picture.

**Filters on the depth already read** (`filters.py model.onnx outdir name:photo:x0,y0,x1,y1 ...`), asked for by the owner. Meant to learn:
do four hand-made filters improve the result on 11 photos? Learned (AI's eye, shaded renders, not in the app):
- At full strength they damage: Flat face wipes domed parts flat, Flat background swallows low relief, all four together wash panels out.
- At half strength nothing breaks and the gains are modest. Crisp cuts helps most (edges, flutes), at the price of a slightly outlined look;
  Smooth, keep edges cleans grain and softens fine grooves; Flat background is mild; Flat face does little good.
- None brings back detail the model did not read.
`HALF` in the script is the strength.

**Levels** (`levels.py`), asked for by the owner: one floor and one top for the whole panel, smooth between. Learned (AI's eye, 8 photos,
shaded renders, not in the app):
- At half strength it helps flat-cut patterns much (dark corner, small square, dark scroll, tall bird).
- It hurts rounded or finely ribbed carving: frieze flutes break up, flower petals get dark rings and lose their dome, small figures and tiles break.
- At full strength fine detail is lost (the white mandala breaks into specks). Steep walls are worse. Three and four levels give odd terraces.

**Even depth** (`even.py`): the owner rejected levels (it flattens) and asked for the carving kept with only its depth scale evened, so high
points meet one top and low points one floor. A smooth surface over the highs and under the lows, each point keeping its place between them,
no area stretched more than three times. Learned (AI's eye, 8 photos, shaded renders): nothing is flattened or lost; over small areas
(1/24 of the long side) it gives clearly more definition; over wide areas (1/10) the change is slight.

**Deep cuts** (`cuts.py`): the owner lost detail on a crisp carving, and Feature lines drew lines on smooth boards. Learned (AI's eye, one
photo, shaded renders): reading the model finer (1036) barely helps; cutting where the photo is a good deal darker than its surroundings,
with a fixed floor so grain stays under it, brings the grooves back sharp and deep and leaves smooth boards nearly smooth. Some speckle on
glossy rounded parts; small raised beads (flower petals) are not helped. Built into the app in place of Feature lines.

**Lines of one height** (`lines.py`): Deep cuts made smooth parts rough and the depth jumpy (the owner). Learned (one photo, AI's eye): thin
crests of the photo's dark lines, with a detection threshold, each stamped by the same amount on the model's smooth surface, leave the boards
smooth at the lower settings; high detection brings the grain back. Built into the app in place of Deep cuts.

**Close-ups** (`tiles.py`): the owner found the lines noisy and asked what washes the detail out. Learned (one photo, AI's eye): it is the model
reading the whole photo at once (a patch covers about 33 of its pixels); the app's later steps change little. Overlapping close-ups, their fine part
only added to the whole reading, bring back grooves and petals with no grain. About 10 times the time of one reading. Built into the app.

**Surface directions** (`normals.py`, `both.py`): the owner wants the model to look like the photo. Learned (one photo, AI's eye): a model that
reads which way each point faces (Metric3D v2 small) gives rounder, truer ribs, flutes and domes than depth; its close-ups from the full-size photo,
with the depth close-ups' fine part added, look the most like the carving so far. Fine hairlines are still soft. Its licence for sale is not
settled (`docs/sources/README.md`), the model is 150 MB, and it takes several times longer. Not in the app.

**Fine detail without spikes** (`spikes.py`): the owner: it does most of the job but is spiky seen from the side. Learned (two photos, AI's eye,
top and low side views): a small median, smoothing along the ridge lines only, faint values to nothing and a soft ceiling remove the spikes and
keep the edges. Built into the app.

**Speed** (`speed.py`): one reading on one processor thread here: 2.9 s at 770, 1.4 s at 630, 0.9 s at 518 (native; a browser is slower). 630
loses a little in flowers and leaves, 518 more (AI's eye).

**Likeness** (`app.ts`, `six.py`: photos through the app's own surface and mesh code; six of the user's panels). Main shapes come through;
feathers, scales and veins do not. Sharp detail (close-ups) sharpens petals and leaf edges. Cutting the photo's thin dark lines brings feathers
and scales back, speckled; gentler, specks taken out and kept off the flat ground, with Sharp detail, was best (AI's eye). Three times the
triangles changed little. All the meshes were closed (no unpaired edge).

**Stress test** (`stress.ts`, `stress.py`, `stress_show.py`; 57 of the user's carvings). All meshed closed. The automatic background cut threw
away most of the carving on 5 dark photos. One larger reading (1288) was as sharp as the ten close-ups or sharper, about half their time, and
did not tear shapes (the close-ups hollowed grape clusters). A mirrored second reading and an input with its contrast evened changed nothing to
the eye. 1288 by 1288 took 4 GB, so the larger reading is capped by its number of points. (`stress.ts` now runs the app's one larger reading.)

**Sharper again**: a finer grid (1400 for 800) changed nothing to the eye. Two larger halves in place of one larger whole gave faces eyes and a
mouth; taking less blur off the merge (radius a sixteenth, not a seventy-second, of the longer side) removed a glow round tall shapes. Both
together are now the app's (`halves`, `fineShape`): about 10 s of reading here, one thread.

**Speed**: on one processor thread (the browser's), each half at 940k points took 10 to 15 s, at 610k 5 to 8 s, much the same to the eye; a first
reading at 518 for 770 (0.6 s for 2 s) changed nothing once the halves were in. Both are the app's now. `s518_less` and the like need their
inputs made at those sizes by a throwaway script that was not kept.
