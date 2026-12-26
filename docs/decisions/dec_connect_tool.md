---
id: dec_connect_tool
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3678, in_3679, in_3684, in_3691, in_3693, in_3700
date: 2026-12-26
depends_on:
  - dec_feature_fastener_tool: the tool sits beside that one
alternative_to:
---
# One Connect tool for how two parts are held together

There is one tool, **Connect**, beside the Fastener tool, for how two parts are held together (`in_3684`). The splitter applies it rather than having keys of its own (`in_3678`).

It is about **mating surfaces**. Screws, threaded inserts and other fasteners stay with the Fastener tool. Its first set is for 3D printing and plastic parts (`in_3691`). Nothing is built. How it works is still open (`q_key_tool`).

A new connector is sized from the wall thickness at the seam; a number the person types over stays as typed (`in_3693`).

Picking two faces previews a connector at once, a lip, without asking for the type first (`in_3700`). The AI's, not reviewed: pegs instead on a solid face, where a lip makes little sense.

## Rationale

The human's idea touched fasteners, joints, lips and clips (`in_3679`); one tool covers how parts hold without a tool for each.
