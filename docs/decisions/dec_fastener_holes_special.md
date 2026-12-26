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
- **Sizes:** clearance holes are ISO 273 (fine, medium, coarse), already in the true geometry.
- **Every Cut's walls go into a clearance group** (`hole_clearance`, starting at 0) and a nut pocket's flats into another (`nut_clearance`, starting at -0.1 mm a face; the number is the AI's, not reviewed). Positive adds material, as everywhere in the tool. Tapped holes and floors are left out. As every clearance, it reaches STL, 3MF and OBJ, not STEP.
- Cuts made before this keep no answers: their icon says to delete and cut again.

## Rationale

A hole's size depends on the fastener (the standard) and on the material and the machine (the extra room). Keeping the second as one parameter lets it be changed for all holes at once without touching the standard's sizes.
