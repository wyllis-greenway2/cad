# Face-naming stress test

Run on demand, from the repository root. It is not part of `npm test`.

    node tools/naming_stress.ts --seeds 1-400 --jobs 3              # a table by kind of reference
    node tools/naming_stress.ts --seeds 1-100000 --jobs 3 --minutes 9 --out results.json
    node tools/naming_stress.ts --seed 62                           # replay one seed, cut its failures down, print how to redo them by hand
    node tools/naming_stress.ts --seed 62 --no-shrink

About 400 seeds take 2 to 3 minutes on 3 processes. A seed always gives the same part and edits (while the generator is unchanged).
Each worker process is replaced after 40 seeds, because the kernel keeps its memory.

## What a seed does

A block with pockets, windows, notches, bosses and holes; then 1 to 4 picks (push/pull, fillet, chamfer, hollow, sketch on a face, projection,
a constraint to a corner or rim, a flush or coaxial mate), made through the calls a pick ends in (`startOp`/`runOp`, `planeForDrawing`,
`projectCommand`, `actionsFor`, `mateCommand`); then 1 to 4 edits early in History (heights, sketches moved and resized, holes, a step
deleted or suppressed, a cut added just after the block) and one more (a boss added just after the block, or the number of a push, fillet
or chamfer changed). On odd seeds a step is made from the sketch on a face, as a body of its own (`sketch+step`). After each edit every reference is judged; after the last one also after
save and reopen, and after undo.

## Further families (`--family`)

    node tools/naming_stress.ts --family all --seeds 1-240 --jobs 4 [--out results.json]
    node tools/naming_stress.ts --family looks,size --seeds 1-500
    node tools/naming_stress.ts --family partial --seed 25          # replay one seed in words

`families.ts`; the seeds are their own, and nothing in the parts above changes with them. No shrinking: a seed is one small part with one to three edits.

- **alike**: equal slots (pieces of one face that look alike) with a push, hollow, boss on a sketch or fillet on one piece; a ring cut by equal holes with a hollow, name or Move on one piece. Moves, resizes, more or fewer slots, turns, a mirror of the body on itself. A push of a ring piece is left out (the app refuses it).
- **partial**: repeat or mirror of a pocket, loft cut, sweep cut, a pocket flush with a side, a cut or boss drawn on a plane of its own; edits that leave a figure partly or wholly off the body.
- **size**: fillet or chamfer on a slotted block (made before the slots, after them on one piece, or with the slots put in before), then the size changed by the step's number (all of it) or by Push/pull on the round face of one piece (that piece meant).
- **looks**: names, colours and a Move on the pieces of a slotted block, then cuts removed, suppressed, reordered, put in, moved. "(merged away)": the piece ran into another, which kept its own.
- **holepocket**: a pocket put in before a hole that takes part of it (judged wrong when unsaid), and a chamfer on the hole's rim.

The classes are right, told, false alarm, silent wrong, and silently lost (what was meant is on nothing and nothing is said). "told" is any mark or message of the app after the edit.
A judgement is made after every edit of a seed, so one fault can be counted once per edit; the lists name the seeds.

## The judge

`model.ts` works out from the parameters alone which face or edge was meant and where it is now; it reads no name the app made.
Where the app's reference landed is read from the body's triangles and from the drawn parts.

- **right**: where it was meant, and nothing said.
- **told**: broken, "?", lost, adrift, or a message.
- **false alarm**: told, although it is right, in one piece and in no other face's plane.
- **silent wrong**: not where it was meant (or what was meant is gone) and nothing said. This is the one to fix.
- **off face**: a sketch in the right plane that no longer lies over its face.

A face in two pieces is expected on both (`dec_split_face_both_pieces`). A pick that is not right as soon as it is made is left out of the
part and counted apart ("picks left out"). A break that is wrong from the first moment shows only there and in the coverage table
("wrong as made"), not in "silent wrong": read both.

The run ends with coverage tables: how many picks of each kind were judged or left out, how many edits of each kind the app took, and the
judgements for each kind of reference by the edit just made.

## Checking the test itself

Copy the tool beside another copy of the app (`git archive <commit> app | tar -x -C <dir>`, link `app/node_modules`, copy `tools/naming_stress*`
into `<dir>/tools/`) and run the same seeds there: an app from before the naming fixes, or with a name lookup broken on purpose, must give more
silent wrong (or more "wrong as made") than HEAD.

## Limits

- **Push/pull**: a push of a face of a block, pocket or boss normally changes that step's number and keeps no face. The test therefore makes
  the push step of its own (`noEdit`), which the app writes only when later steps cannot take the new number, and in Pick again.
- Only box shapes and round through holes, all standing on XY. No revolves, sweeps, lofts, patterns, moves of bodies, gears or imports.
- Constraints are only a point on a corner and a circle on a rim; no dimensions, no constraints to edges.
- A sketch and a mate are judged by the plane (a sketch also by lying over the face), a corner or rim by its place seen from above: a move to another
  face in the same plane is not seen. A sketch keeps its own coordinates when its face moves sideways, so "off face" is not by itself a fault.
- A hollow is only the pick of its part, and is judged by which faces are open.
- Fillets and chamfers are found on the body by size, place and direction; a mistake smaller than about 0.05 mm is not seen.
