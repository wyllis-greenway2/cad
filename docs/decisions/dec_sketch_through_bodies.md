---
id: dec_sketch_through_bodies
kind: decision
status: provisional
origin: ai-unreviewed
human_input: in_2146, in_2632
date: 2026-12-08
depends_on:
  - dec_normal_cad_sketches: the sketch mode, its plane and the cut being off by default are what this sits on; a change to how a sketch is opened changes what "the sketch plane" is here
alternative_to:
---
# An open sketch shows through bodies and is picked before them; the bodies stay solid

**The human's thought (`in_2146`, after a recording of a circle drawn inside a body that could not be seen or picked unless a tool was armed and the body had gone half see-through):** sketch mode makes the sketch viewable through bodies and gives it selection priority over the bodies between it and the click; the picture is then always the normal rendering, no semi-wire-frame. The AI read it this way and built it (not yet seen in the page; the human has not approved the reading):

1. **No see-through body for sketching.** The bodies were made see-through (`fadeBody`) whenever a tool was armed, the view was straight at the plane and a body lay in front of it; that came and went with every tool and every turn of the view. Now only the bodies being cut (Boolean) are see-through.
2. **What is drawn shows through** (`ui/view/content.ts`): while a sketch is open (`Frame.sketching`) the drawn lines are drawn a second time with no depth test, in the same ink. (Faces of closed sketches and the amber and teal marks were already drawn over the body.)
3. **Picking before the bodies** (`pickPlaneOf` in `control/state.ts`): while a sketch is open, the plane it is on is the plane whose near side takes no click, from any view and with or without a tool (it was only in a straight view with a tool armed): a body face nearer than the plane is not hit, so a drawn part behind it is.

4. **Only the open sketch shows through** (`in_2149`): the lines on its plane; others stay behind the body.

5. **Kept when the tool is put away** (`in_2632`): the hidden sketches of the plane that a drawing tool revealed stay revealed while the sketch is open on that plane (`controller.ts`); before, Esc after drawing hid the extruded figures again and they could not be picked.

**Not changed:** the looks of the view are still `solid`, `see-through` (the View menu's wire-frame, the bodies being cut), `cut` (a plane's hatch and cap), `marked` (teal, red); the cut along the sketch plane is still off by default and has its icon (`in_2143`). The faint far-side edges of a body while a tool is armed (`hiddenEdges`) are as they were.

## Rationale

A sketch that cannot be seen or picked where it lies inside or behind a body forces the person to wait for a see-through picture that depended on the tool and the view. Making the sketch itself visible and first in line to be picked, in the normal picture, gives one stable rule. The risk is a drawn part seen through a body being picked when the person meant the body: the pick takes drawn parts first only while a sketch is open, and Exit sketch gives the bodies back.
