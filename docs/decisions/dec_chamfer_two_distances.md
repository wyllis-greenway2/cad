---
id: dec_chamfer_two_distances
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_431, in_432
date: 2026-11-15
depends_on:
alternative_to:
---
# A chamfer with a distance along each face (distance-distance)

`in_431` asked for a chamfer with two distances besides the equal-distance one. **Can be built:** the kernel takes it (`chamfer({ distances: [d1, d2], selectedFace })`), where `selectedFace` names the face d1 is measured along, one face for the whole call. **Choices for the human:** (1) which face is d1 along: *recommended* the face the person picks (click a face of the selected edge; a swap button turns d1 and d2 round), so several edges can share one face only if they all lie on it, else the edges are done one at a time in a single step; (2) how it is shown: *recommended* a second field and arrow in the chamfer's bubble, Tab goes between them, `value` is d1 and a new `d2` is the other, with equal as the default (d2 empty); (3) the fallbacks: the region fallbacks (curved faces, variable sizes) take equal distances only at first, and a distance-distance chamfer they cannot make is refused with the reason, not approximated. **Approved as recommended (`in_432`); building.

**Built (`in_432`):** the chamfer's size chip gets *Two distances* once the size is a chamfer and the straight edges selected all lie on a flat face, and *Swap faces* beside it; two numbers (the first along the lit face, the second along the other; Tab goes between them; equal until the second is typed); the lit face is drawn selected; the step has `mode: chamfer`, `value` (d1), `d2` and `face` (`nx,ny,nz,d,px,py,pz`), and is never chamfered together with other steps. The kernel measures d1 along that face (`chamfer({distances, selectedFace})`); an edge that does not lie on it, a face that has gone, or distances the kernel cannot make is refused with the reason and nothing is approximated. **Not built:** choosing the face by clicking it (only the swap), curved faces for d1, edges on different faces in one step.

**Changed (`in_517`):** the chip is offered whenever the edges lie on a flat face, as Variable is, not only while the size is negative: it used to vanish as the pointer left the arrow for the chip (the live size changed sign on the way). Choosing it makes the operation a chamfer whatever the sign of the arrow.

## The first face is a side of the edge (`in_2203`)
The step still records `face` (`nx,ny,nz,d,px,py,pz`), but the kernel (`edgeMod`, `interpreter.mjs`) uses only its normal: of the flat faces that have every selected edge on them, the one that faces most nearly that way is the first face. It is not looked up by where it was, so a pull of that face or of a wall (`dec_rounds_belong_to_edges`) cannot lose it; if no face beside the edges faces that way, or the edges share no flat face, the chamfer is refused (left out as a round a pull was made before) with the reason. Files made before work unchanged.

## Rationale

The first face is the real choice: the kernel needs it, and a rule that is invisible (the face with the lower reference) would make d1 and d2 swap for no reason the person can see.

## A size that changes along the edge is given by sections (`in_2127`, `in_2128`)
Variable no longer has five fixed places (start, a quarter, the middle, three quarters, end). The chip asks for **Sections** (1 to 8, two by default): the edge is cut into that many equal parts, and there is a number for the **Start**, one for each cut (a dash: the round runs on between its neighbours) and one for the **End** (a rim has none). Tab goes Start, the cuts, End, Sections; a digit typed on Sections sets it. The step keeps `value`, `end` and `sizes` ("a|b|c", a blank where none was typed; `compiler/graph.ts` `stationsOf` makes the stations); the old `mid`, `q1`, `q3` of earlier files are still read. It works for a fillet and a chamfer (the sign of the size); **Two distances stays constant** (not combined with Variable: two numbers at every cut and a kernel that sweeps both is left for later). With more than 4 numbers the chip is a window of the History kind (`ui/chip.ts`, `TOO_MANY`), one row each. Not built: small marks on the edge where each number applies.

## Arrows at every cut, and the Fillet / Chamfer setting (`in_2130`)
- **An arrow for each place that has a size** (Variable, a straight edge): at the start, at each cut and at the end (`gizmo.ts`, `edge:0`, `edge:cut:i`, `edge:end`). Each has a bubble with its number (`entry.ts` `stationEntries`); a size not given shows, greyed, the size the round runs through there (`operations.ts` `stationSizes`: a straight line between the nearest sizes that are given), and follows them until it is given. Dragging an arrow gives that place a size of its own. With more than four places (4 or more sections) the bubbles give way to the window.
- **The window's boxes are the gear box's:** `ui/chip.ts` builds them with `panelShell`, `panelRow` and `numberInput` (`ui/panelkit.ts`); a size not given is an empty box with the size it runs at as its greyed hint.
- **Fillet or Chamfer is a setting of the bar** (`Op.mode`): a plain number typed is of the kind that is on; pulling the arrow still turns it from one to the other (out a fillet, in a chamfer) and sets the setting; a minus typed is a chamfer; Two distances is a chamfer. Sections is one button on the bar that adds one section each press (1 to 8, round).

