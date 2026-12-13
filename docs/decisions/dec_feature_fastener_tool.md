---
id: dec_feature_fastener_tool
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2689, in_2703, in_2704
date: 2026-12-13
depends_on:
  - dec_parts_tool: the Fastener tool's helper bar and panel are that entry's; the typed values and the single fastener are added to them
  - dec_parts_fastener_pilot: the fastener types, their sizes and the hole numbers that become the defaults are that entry's tables; a typed value stands in place of a table value
alternative_to:
---
# The Fastener tool extended: defaults by fastener type, typed values, one fastener anywhere

**Where it came from.** The walkthrough of `in_2689` found no Hole command. The AI proposed one (section 4 of `docs/reviews/migrant_walkthrough_2026-12-12_features.md`; this entry was `dec_feature_hole_command`). The owner turned the separate command down and extended the tool that exists. `in_2703`: "F5 maybe but we already can make holes manually so why would we need this?" `in_2704`: "F5, yes our fastener hole already covers all of this, although the fastener tool may need some polishing to cover it well. I am not sure if our fastener tool handles positioning one fastener in an arbitrary position in the object well." and "F5 lets yes lets extend the fastener tool, to have defaults set by fastener type, but you could type in your own values for pilot hole, over sized holes, thread holes or whatever perimeters you think we need."

**Decided.**
- **No new Hole command and no key for one.** Holes for fasteners are the Fastener tool's; a plain hole is a circle and a cut, as now.
- **Defaults by fastener type.** Choosing a fastener type and size fills in the hole's numbers from the tables (`dec_parts_fastener_pilot`), as now.
- **Typed values.** The user can type their own value in place of a default: the pilot hole, the oversized (clearance) hole, the threaded hole, and the other numbers of a hole the AI finds are needed (the owner left that list to the AI: "or whatever perimeters you think we need"). A typed value is kept, and the default is offered again but not put back by itself (the AI's reading of the owner's standing rule, offer and never do automatically).
- **One fastener at an arbitrary position.** The tool is to place a single fastener where the user wants it on the body. The owner was not sure it does this well today; it is to be read and mended as part of this.

**The AI's list of values, for the owner to confirm (not approved one by one):** hole diameter (clearance), pilot or tap drill diameter, thread diameter and pitch, depth (empty is through), counterbore diameter and depth, countersink diameter and angle.

**Built (2026-12-13; compiled and read, not run in a page; the tests in `app/test/fastenerextend.test.ts` are written and not run).**

- **Defaults by fastener type and size.** `holeStandard(size, fit)` (`app/src/operation/fasteners.ts`) gives every number of a hole from the tables of `dec_parts_fastener_pilot`; each box of the panel shows its number as the grey text of an empty box, and it follows the type, the size and the fit as they are changed.
- **Every value typed over.** The panel (`app/src/ui/holepanel.ts`) has, under Type and Size: **Fit** (close, normal, loose: ISO 273's fine, medium and coarse, each with its diameter; the panel had no fit at all before and always cut the normal one), **Hole diameter**, **Thread diameter**, **Pitch**, **Tap drill**, **Counterbore diameter**, **Counterbore depth**, **Countersink diameter**, **Countersink angle**, and the **Depth** it had (empty is through). Only the rows the type of hole has are shown. A typed thread diameter or pitch moves the tap drill with it (the diameter less the pitch) unless the tap drill is typed too. The numbers go to the cut, the preview and the automatic spacing (`holeNumbers`, `receiverProfile`, `receiverProblem`, `receiverSteps`, `headRadius`).
- **A typed value is kept until the standard is asked for again.** It stays when the size or the type is changed (a number of a type that is not showing waits for it). While any box holds a number a row **Typed sizes** appears with one button, **Use standard**, and a line that names each typed number with the standard's beside it ("hole diameter 5 mm (standard 4.5 mm)"); emptying one box gives that one back. Nothing is put back by itself. A hole cut with a typed number is named so in History ("Clearance hole M4 (typed sizes)").
- **Refused, with the reason said:** a typed number that is not above zero; a countersink or counterbore not wider than its hole; a tap drill not smaller than its thread, a pitch not smaller than the thread; a clearance part not wider than the tap drill; a countersink angle outside 60° to 120°.
- **One fastener at an arbitrary position.** The row **Holes** chooses "in rows" (as before, the default) or "one, by a click". With it on, the click that selects a face puts the fastener where the face was clicked, and each further click on that face puts it there (`holesPointer`, `holesFaceAt` in `main.ts`; a press that moves away is given back to the view as a drag). It is then **dragged** (press on it), and while dragged it is drawn onto the middle of the face or the centre of a round edge of it, or into line with one of those or with the middle of a straight edge, within `settings.fastener.snapPx` (the dashed line of the snap is drawn, the snap is said in the panel's line; Alt, or the snaps switched off in Settings, holds it free); or **typed**: two distances, as two boxes in the panel and as two numbers in the view with their lines (`holeNotes`), measured from the two nearest edges of the face that are not parallel. The edges are chosen when it is placed and stay while it is moved; an edge of the face selected with it (Shift + click) is measured from instead. On a face with fewer than two such edges (a disc, a slot) the lines through the middle of the face fill in. A fastener that stands off the face is said, not refused. Code: `app/src/interaction/holeone.ts` (pure), `flatOne`, `roundOne`, `oneMoveTo`, `oneSnapAt` in `addpart.ts`.
- **Round faces.** (1) A flat face whose outline is a whole circle (the top of a post, a flange) now has an outline (`readFaceOutline`, `operation/pathmaps.ts`): rows go round it (a bolt circle is "edges stepped in") and one fastener goes on it. It was refused before ("the face has no straight or curved edges to follow"). (2) One fastener on a round wall (a post, a bore, a piece of one) goes in straight toward the axis where the wall was clicked, with two typed numbers: how far from the end of the wall, and the angle round the axis; it snaps half way along the wall.
- **The units mismatch in the panel is mended.** Every length box is read in the number system in use (as it was), and now says that system's unit beside it (it said "mm" in inches too); the boxes of a row start at `settings.fastener` (30, 10, 8 mm) written in the system in use (they started at "30", "10", "8", which in inches were inches); the panel's lines use the shared length formatting and the Decimals choice (`shared/units.ts`).

**Refused on round faces, and why.** A cone, a sphere, a torus or a free curved face: the tool takes a round face only where the kernel reports an axis and a radius for it (a cylinder), since the way in is "straight toward the axis"; any other curved face is not offered as a surface. A place past the end or the side of the round wall. A nut on the far side of a curved surface ("not made for a curved surface yet", as before). A screw put into a hole on a curved surface whose depth is not typed (how far the hole goes is not known there, as before). While a fastener is dragged over a round wall the pointer is followed on the plane that touches the wall at the fastener, so a long drag round the wall lags the pointer; the typed angle is exact.

**Not built.**
- **More sizes.** The owner's go-ahead asked for the sizes to be extended from the standard. `dec_parts_fastener_pilot` point 5 (accepted) lets a number into the tables only when two independent sources read in full agree, and none from memory. One open table was looked up (BOLTS, `docs/sources/README.md`): it has nominal numbers only and its "ISO 10642" row is DIN 7991's head, so it cannot be the second source. The sizes stay M3 to M8. Until the sheets for M10 and M12 are read (ISO 273, 4032, 4762, 7089, 10642, the hosts of the first reading), a larger or a fine thread is made by typing: the thread diameter, the pitch and the hole diameter. **For the owner:** allow the hosts again and say which sizes (M2, M2.5, M10, M12 were the AI's thought; ISO 10642 has no M2 or M2.5).
- The thread itself is not modelled or recorded: a tapped hole is its tap drill, as before; the typed thread and pitch only set that drill.
- The refusal lines that come from `operation/fasteners.ts` state millimetres whatever the number system (that file is pure and formats nothing); the old dialog (`receiverDialog`, no longer opened from the app) is as it was.
- The sketch's own hint engine is not used for the dragged fastener: its snaps are worked out for the face (`holeSnap`), of the same kinds (onto a point, into line with one). Snapping to other fasteners already cut, or to round numbers, is not there.
- The typed numbers in the view take only numbers above zero (the bubbles' own rule); zero or a negative distance is typed in the panel.

**The AI's own choices, for the owner to confirm.**
- The list of values (above) and which type of hole has which.
- "close / normal / loose" as the names of the fits, with ISO 273's own words in the row's line.
- "in rows" stays the default; one fastener is a choice in the panel, not a new tool or key.
- A click places, a press that moves is a drag of the view: on a touch screen a long press on the selected face does not open the ring while "one, by a click" is on (the press is held back until it moves or lets go).
- The two edges are the nearest two that are not parallel (within about 11 degrees, `settings.fastener.parallelSin`), kept until the fastener is placed anew.
- The countersink angle is taken between 60° and 120° (`SINK_ANGLE_RANGE`); the countersink of a typed angle is still as wide at the surface as the standard head unless its diameter is typed.
- A hole smaller than the screw, or any other odd number, is not refused: the user knows best. Only what cannot be cut is.
- "(typed sizes)" after the name in History.
- A typed counterbore depth is where the screw's head sits (on the washer there, if one is put in).

## Rationale

The owner: the tool that exists already covers holes, so a second command would be a second way to the same thing (clutter). What the testers lacked was any diameter that is not a screw's and a hole where they wanted one; typed values over the table's defaults and a single freely placed fastener give both without a new tool. The user knows best what hole they need; the table only offers.
