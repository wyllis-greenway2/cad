---
id: q_part_splitter
kind: question
status: open
origin: ai-unreviewed
human_input: in_1850
date: 2026-12-24
depends_on:
  - prin_manufacture_agnostic: a splitter in the modeler may take only plain sizes and angles, never a machine or route
  - dec_manufacturing_prep: its point 2 puts the split in a manufacturing version; a generic splitter would widen or change that
alternative_to:
---
# How should a generic part splitter work?

The human asked to brainstorm (`in_1850`). The AI's proposal, none of it approved and nothing built:

1. **A split is cuts, joints and pieces.** A cut is a surface (a flat plane first); each separate patch of a cut face gets a joint or a plain face; the pieces regenerate from these.
2. **Limits are plain data the splitter reads:** an envelope each piece must fit in, the room between mating faces, the thinnest wall, and per piece a *making direction* with a rule for surfaces against it (overhang angle, no undercut, straight sides). A machine profile fills them in from outside, or a person types them. Findings advise and never block (`in_546`).
3. **A joint is data:** what it does to each side (or a loose key and two sockets), which ways the two sides can come apart, what it asks of the making direction. First: plain face, loose dowel, peg and socket, sliding dovetail.
4. **Assembly is checked:** some order exists in which every piece slides into place without hitting those already there.
5. **Manual first** (place planes, joints appear, findings live), automatic suggestion of planes later.

**To settle with the human:** what "puzzle" means (glued or bolted, or holding itself together); where the parts come from (modelled here or imported meshes); whether the splitter is a modeling tool with typed limits or part of a print route.

## Rationale

Keeping limits as data lets one splitter serve printing, machining and sheet work (`in_1850`) without the modeler knowing the route (`in_576`).
