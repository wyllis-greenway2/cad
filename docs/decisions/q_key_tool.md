---
id: q_key_tool
kind: question
status: open
origin: ai-unreviewed
human_input: in_3678, in_3679, in_3684, in_3690, in_3691, in_3739
date: 2026-12-26
depends_on:
  - dec_split_screen: the splitter would apply this tool to the faces its cuts make
  - dec_feature_fastener_tool: fastener keys would be made by that tool's holes and hardware
alternative_to:
---
# A key tool: matching features across two touching faces

The human's idea: two surfaces get a mating key that matches them together (pins, dovetails, fastener holes and so on), as a tool of its own that the splitter applies (`in_3678`).

One tool called Connect, beside the Fastener tool, is decided (`dec_connect_tool`). The rest is the AI's proposal, not approved, nothing built:

1. **It works on a seam:** the area where two bodies' faces touch. A split makes seams; bodies modelled touching have them too.
2. **One key step per seam** holds a list of keys (type, place, size), each marked automatic or the person's (`dec_splitter_auto_and_manual`), kept by lasting face names.
3. **Types** say what happens to each side and what loose part is made: peg and socket, loose dowel, fastener (the Fastener tool's receiver), then tongue and groove or dovetail along a line.
4. **All keys of a seam must come apart the same way.** Pins and screws go straight across it; a dovetail slides along it, so the two do not mix.
5. **Clearance** is one number per step, as a clearance group; a printer's error stays in the manufacturing version (`dec_parts_tolerance`).
6. **Order:** dowels and pegs on a flat seam; the splitter applies them; screws; lines (tongue, dovetail); curved and faceted seams.

**Where it sits (proposed for `in_3679`):** one tool, beside the Fastener tool, for how two parts are held together. A seam holds several connectors of mixed kinds: at points (pin, screw, clip) or along a line (lip, tongue and groove, dovetail). It is not a motion joint and not a mate.

**To settle with the human:** any two touching bodies or only cut pieces; whether Connect uses the Fastener tool's holes for screws; which type is first.

## Connector catalogue (proposed for `in_3690`)

- **At points:** dowel pin, printed peg and socket, spring pin, wood dowel, biscuit, loose tenon, mortise and tenon, screw or bolt (with nut, insert or tapped hole), rivet, snap hook, ball snap, magnet, mould registration key.
- **Along a line:** lip, tongue and groove, spline strip, rebate, dovetail, snap bead, glue channel, gasket groove, masonry keyway, weather-stripping style seal groove.
- **The cut's own shape:** finger (box) joint, puzzle tabs, scarf, half-lap, stepped joint.
- **Data, two kinds:** bought parts from sourced size tables; shaped features from rules with numbers the person can type.
- **Standards seen only in search results, none read** (`docs/sources/README.md`): ISO 2338, ISO 8734, ISO 8752, ISO 13337, DIN 68150-1. A number enters a table only as `dec_parts_fastener_pilot` requires.

## First set (proposed after `in_3691`)

Lip, tongue and groove, dovetail (along a line); peg and socket, loose pin, snap hook (at points). No screws or inserts: this drops point 3's fastener type and "screws" from the order. The Fastener tool's hole kinds have no heat-set insert (read in `fasteners.ts`, 2026-12-26).

## Next types (proposed for `in_3739`, not approved)

The types offered follow from how the two parts meet, all in Connect:
- **Faces face to face** (built): add a snap (bead and hollow) to lip and tongue; then a snap hook with its window.
- **Boards meeting at a corner:** finger (box), dovetail, mitre with spline.
- **Boards end to end:** half-lap, scarf, finger scarf.
- **Later:** sliding dovetail on a straight seam (it cannot go round a closed rim), hinged latches and clasps.

Order proposed: snap bead, finger corner joint, snap hook, half-lap and scarf, dovetail.

## Rationale

One place for how two parts hold together, whether the parts came from a cut or were modelled apart.
