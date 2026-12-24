---
id: q_part_splitter
kind: question
status: open
origin: ai-unreviewed
human_input: in_3373, in_3374, in_3375
date: 2026-12-24
depends_on:
  - prin_manufacture_agnostic: a splitter in the modeler may take only plain sizes and angles, never a machine or route
  - dec_manufacturing_prep: its point 2 puts the split in a manufacturing version; a generic splitter would widen or change that
alternative_to:
---
# How should a generic part splitter work?

The human asked to brainstorm (`in_3373`). The AI's proposal, none of it approved and nothing built:

1. **A split is cuts, joints and pieces.** A cut is a surface (a flat plane first); each separate patch of a cut face gets a joint or a plain face; the pieces regenerate from these.
2. **Limits are plain data the splitter reads:** an envelope each piece must fit in, the room between mating faces, the thinnest wall, and per piece a *making direction* with a rule for surfaces against it (overhang angle, no undercut, straight sides). A machine profile fills them in from outside, or a person types them. Findings advise and never block (`in_546`).
3. **A joint is data:** what it does to each side (or a loose key and two sockets), which ways the two sides can come apart, what it asks of the making direction. First: plain face, loose dowel, peg and socket, sliding dovetail.
4. **Assembly is checked:** some order exists in which every piece slides into place without hitting those already there.
5. **Manual first** (place planes, joints appear, findings live), automatic suggestion of planes later.

**To settle with the human:** what "puzzle" means (glued or bolted, or holding itself together); where the parts come from (modelled here or imported meshes); whether the splitter is a modeling tool with typed limits or part of a print route.

## Other tools: what was found (2026-12-24, `in_3374`; sources in `docs/sources/README.md`)

The printing version comes first (`dec_splitter_print_first`). Read on GitHub: users of the slicers' cut tools ask for more than one dovetail per cut (OrcaSlicer closed it as done, Bambu Studio's is open); one report of connectors staying on the uncut mesh (Bambu Studio, closed unfixed for lack of information), one of none appearing (PrusaSlicer, open, not reproduced), and cut information lost on STL export (PrusaSlicer, working as designed). Seen only in search results: boolean and non-manifold errors after cuts, manual connector placement, no fit to the bed, fit values from 0.15 to 0.5 mm with "print a test pair", connectors breaking thin walls, pins snapping across layers, LuBan liked as easy and disliked for price. Several free splitters already fit the bed and add pegs, so that alone is not a difference. Not read: Reddit and the maker forums.

## How auto and manual share one thing (proposed, 2026-12-24, `in_3375`)

One split step holds a plain list of cuts (plane, the piece it cuts) and joints (cut face, place on it, type, size). Automatic splitting only **writes entries into that list**; the step only builds what the list says, so a rebuild never re-chooses. Each entry is marked automatic or the person's; editing one makes it the person's, and running automatic again replaces only the automatic ones. When the part changes, entries stay and broken ones are flagged (`prin_history_additive`). Pieces are a linked copy, the original kept (`dec_manufacturing_version`). Suggested order: one cut by hand; dowel joints by hand; limits and warnings; automatic joints; automatic cuts.

## Interfaces of other tools (2026-12-24, in the human's words "how exiting interfaces work"; sources in `docs/sources/README.md`)

Read on GitHub: PrusaSlicer's cut tool is manual, one plane or dovetail at a time, connectors placed in a sub-mode, and they cannot be edited after the cut without undoing later work (issue 10865). splitSTL (browser) is nearest to the wanted flow: printer preset or custom volume, "Plan cuts", draggable planes, pins added and moved on a cross-section with a fit colour, exploded view, a fit mark per piece, export of pieces and dowels. EasySlice keeps an editable cut list and leaves the original. BedSplit Lite splits to a printer size with a part list, without connectors. Seen only in search results: Bambu Studio and Orca follow Prusa's pattern; LuBan cuts to a typed machine size; PrintPal and others split to the bed with connectors. No CAD program with a separate splitting view of a copy was found (not proof there is none). Nothing was tried by hand.

## Rationale

Keeping limits as data lets one splitter serve printing, machining and sheet work (`in_3373`) without the modeler knowing the route (`in_576`).
