---
id: dec_connect_tool
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3678, in_3679, in_3684, in_3691, in_3693, in_3700, in_3708, in_3718, in_3721, in_3727, in_3741, in_3744, in_3748, in_3768, in_3771, in_3841, in_3879, in_3880, in_3894
date: 2026-12-26
depends_on:
  - dec_feature_fastener_tool: the tool sits beside that one
alternative_to:
---
# One Connect tool for how two parts are held together

There is one tool, **Connect**, beside the Fastener tool, for how two parts are held together (`in_3684`). The splitter applies it rather than having keys of its own (`in_3678`).

It is about **mating surfaces**. Screws, threaded inserts and other fasteners stay with the Fastener tool. Its first set is for 3D printing and plastic parts (`in_3691`). How the rest works is still open (`q_key_tool`).

A new connector is sized from the wall thickness at the seam; a number the person types over stays as typed (`in_3693`).

Picking two faces previews a connector at once, a lip, without asking for the type first (`in_3700`). The AI's, not reviewed: pegs instead on a solid face, where a lip makes little sense.

## Built: the lip

**Connect** (ring, Fabricate) takes two rim faces of two bodies that lie on each other, or one, finding the other. The lip is made at once on the first face's body and a matching groove in the second, as one History step `lip` (`interaction/connect.ts`, the `lip` op in `interpreter.mjs`). A window has Lip on (which side), Width, Height, Gap, Cancel and Done; the numbers can also be changed from the History row. The human tried it: "pretty good".

**Faces apart** (`in_3727`): the parts are **not moved**. Each face is cut to fit the other where it is: the second is cut as if the first were laid on it, openings over one another (the step keeps the twist, `fit`; `compiler/kernel/facefit.mjs`). **The window asks** (`in_3727`): Connect is always available, and without a seam selected it says what to select and keeps each face picked. Compiled and read, **not run**.

The AI's own, not reviewed: width half and height three quarters of the thinnest wall, gap 0.2 mm, between 0.6 and 5 mm (`settings.connect`); the lip stands from the cavity's edge outward; both faces need an opening; the model itself changes live instead of a see-through preview; the window lets go when anything else is done.

**More types** (`in_3721`, read by the AI as connector types): tongue and groove (middle of the wall, a third of it wide), pegs and sockets, and loose pins as bodies. Pegs and pins also go on solid faces, in a row along the longer side; on a rim they are spread round the middle of the wall. A lip and a tongue still need openings. The counts (4 on a rim, 2 on a solid face) and sizes are the AI's. Compiled and read, **not run**.

**Snap bead** (`in_3741`): a lip or a tongue takes a **Snap catch**, 0 (none) unless typed: a bead with 45° flanks round the outer side of the raised ring and its hollow in the groove's wall. It refuses where less than 0.1 mm of wall would be left outside the hollow or the lip is too low. The shape and limits are the AI's. Compiled, **not run**.

**The other joints** (`in_3744`): snap hooks (face to face), a sliding dovetail rail (solid faces), and, for two boards that touch, finger, dovetail and mitre with spline at a corner (a board's end on the other's side) or half-lap, scarf and finger scarf end to end (faces of like size). The board end is the smaller face. `compiler/kernel/occt/joints.mjs`. Hinged latches are not built. Every shape, default and limit is the AI's. Compiled, **not run**.

**Places** (`in_3748`): pegs, pins, hooks and rails are laid with the Fastener tool's own rows (`holerows.ts`): around the edges, along the middle or one edge, by number or spacing, in rows; hooks and rails take an angle; each is dragged in the view and Delete takes it out. The step keeps each place from the middle of its face (`connectlayout.ts`, params `at`, `layout`, `lay`). A solid face starts on the Fastener tool's **Automatic** choice with its spacing and inset (`in_3771`; it had been left out); a rim goes round the middle of its wall, a corner each first. Drawn lines are not carried over. Compiled, **not run**.

**One face alone, and faces of different shapes** (`in_3768`): with one face picked the window offers **This face only**; **Pick mating face** (also from the step's pencil) makes the connector again with both. Faces of different size that stand apart are not moved: the smaller one's outline is put on the larger, dragged, turned, and measured centred or from a side (a clicked side); the step keeps those distances (`put`), so they hold when the larger face changes size. These are the AI's stand-in for sketch dimensions and constraints: the sketcher itself is not used, and there are no other constraints yet. Compiled, **not run**.

**The face's icon, a made mate, and following changes** (`in_3841`): a face that is part of a connector carries an icon (as a gear does): edit the connection, pick or change the mating face, or **Make the mating part**. The made part is a plate of the face's outline, standing 10 mm or more off it, built by the connector's own step (`make`: its thickness, 5 mm to begin, the AI's number), so it is rebuilt from the face every time. Faces are read where they are now; two that lay together and were moved apart keep their joint; places keep their distance from the edges when the face changes size (`sized`), their number does not change. Compiled, **not run**.

**Sockets stay inside** (`in_3879`): each peg and pin socket is tried against the solids as they are (other joints' sockets already in them) with 0.8 mm of material round and below it (the AI's number; less in a thin rim); one that breaks out is moved in toward the face's middle, else left out, and the step says so. Hooks, rails, lip and tongue are not checked yet. The window's guides are carried by the moves of the piece made after the step (`movedSince`); the rings show where a part was asked for, not where it was moved in to.

**Fastener holes stay clear of the sides too** (`in_3880`): the holes the Fastener tool places itself on a flat face (Automatic, edges, one edge, middle) are tried against the body's surface (`interaction/holeroom.ts`, 0.8 mm of wall) before they are shown; one that would break out of a side or into another hole is moved in, else left out, and the note says so. Holes the person placed (one, picked points, lines, dragged) and holes on round faces are not moved. A hole deeper than the part still goes through it.

## Hexagon pins (`in_3894`)

Pegs and sockets and Loose pins take a **Shape**: Round or Hexagon, for printing a pin lying on its side. The width of a hexagon is across its flats, and the gap is added to each flat. By default (AI's choice) one corner points toward the model's up (Z) as it lies along the face, and one away, so two walls stand upright; on a level face the corner points toward Y. **Turn** turns every pin and socket of the joint together about its own axis. A later 3D printing tool is to set it from the printing direction.

## Rationale

The human's idea touched fasteners, joints, lips and clips (`in_3679`); one tool covers how parts hold without a tool for each.
