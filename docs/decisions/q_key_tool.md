---
id: q_key_tool
kind: question
status: open
origin: ai-unreviewed
human_input: in_3678, in_3679, in_3683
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

## Rationale

One place for how two parts hold together, whether the parts came from a cut or were modelled apart.
