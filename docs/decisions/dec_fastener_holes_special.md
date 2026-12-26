---
id: dec_fastener_holes_special
kind: decision
status: accepted
origin: human
human_input: in_3587
date: 2026-12-26
depends_on:
  - dec_clearance_tool: the holes' extra room is a clearance group, so a change to how groups work changes this
alternative_to:
---
# Fastener holes have their own icon, an offer of a fastener, and a clearance group

- **A selected wall or countersink of a fastener hole has the fastener icon**, as a gear has its own: **Edit fastener holes** opens the Fastener tool again with the answers the Cut was made from, and **Put screws (nuts) in these holes** makes the Cut again with them. A new cut with none offers the same in a note.
- **Editing takes the old Cut out and makes it anew**, one step of undo (the choice of how is the AI's, not reviewed): the new steps go at the end of History.
- **Sizes (`in_3589`): a screw's hole is drawn at the screw's own size** (M3: 3 mm) and **the ISO 273 room is the clearance of its wall** (fine, medium, coarse), a parameter for each size and fit (`hole_M3_medium`), each plus `hole_clearance` (starts at 0; positive adds material), the one number that loosens or tightens them all. As every clearance, it reaches the view and STL, 3MF and OBJ, **not STEP, measures or drawings**: there the hole is the screw's size. A typed diameter and a tapped hole are drawn as they are and take none. Counterbores and countersinks keep their own sizes.
- **A nut pocket's flats** have `nut_clearance` (starts at -0.1 mm a face; the number is the AI's, not reviewed).
- **Seats follow the surface (`in_3613`; approving the AI's proposal):** a counterbore's floor and a countersink's cone move with the clearance of the surface the hole was cut into, in the view and the mesh exports, so a screw head stays flush; a later change of the value is followed. A seat put in a group of its own keeps that. The history is cut from the true surface.
- Cuts made before this keep no answers: their icon says to delete and cut again.

## Rationale

A hole's size depends on the fastener (the standard) and on the material and the machine (the extra room). Keeping the second as one parameter lets it be changed for all holes at once without touching the standard's sizes.
