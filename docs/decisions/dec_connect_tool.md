---
id: dec_connect_tool
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3678, in_3679, in_3684, in_3691, in_3693, in_3700, in_3708, in_3718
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

**Faces apart** (`in_3718`): two selected rim faces need not touch. The first face's body is mated flush onto the second, then turned and slid in the plane until the openings lie over one another; Cancel puts it back. Compiled and read, **not run**.

The AI's own, not reviewed: width half and height three quarters of the thinnest wall, gap 0.2 mm, between 0.6 and 5 mm (`settings.connect`); the lip stands from the cavity's edge outward; both faces need an opening; the model itself changes live instead of a see-through preview; the window lets go when anything else is done.

## Rationale

The human's idea touched fasteners, joints, lips and clips (`in_3679`); one tool covers how parts hold without a tool for each.
