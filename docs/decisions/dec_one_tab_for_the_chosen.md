---
id: dec_one_tab_for_the_chosen
kind: decision
status: accepted
origin: human
human_input: in_2999
date: 2026-12-17
depends_on:
  - dec_touch_sketching: the pull tab is the finger's stand-in for dragging an arrow or ring; this says which arrows and rings get one
alternative_to:
---
# A pull tab stands only by what is chosen

**Asked (`in_2999`):** on a touch screen only the arrow (or ring) that is chosen has a pull tab, not every arrow and ring of the operation (the mover orb showed 3, or 6 in the orient mode with both its arrows and rings). Arrows can be chosen several at once (the latched Shift, as with the mouse): then there is **one** tab, joined by a dashed line to each of the chosen arrows, and pulling it moves freely along the axes chosen. A **turn** is about one axis at a time, so only the ring chosen has a tab. Tapping free space still applies an operation (a deliberate feature, `in_2999`).

**How it is built (the AI's reading):** `touchHelperOf` (`interaction/frame.ts`) gives a pad to the handle chosen (`handleSel`, or the only one an operation has), to the arrows whose axes are held (`lockAxes`, same family: `move:`, `piv:`, `scale:`), and, for a rotate or a revolve, to the ring of the axis it turns about (`rot:`, `rev:turn:`); its first tip is where the drag starts, the others are in `also`, drawn as dotted lines by `ui/touchcursor.ts`, the one pad standing off the middle of the tips (`main.ts`). The other arrows and rings have no tab: a tap near one chooses it (`TouchHelper.handles`, as before). This replaces the pads on every arrow and ring of the phone sweep (`dec_phone_sweep_2026_12_14`, point 8, `in_2809`), which stay for the one chosen. The tutorial's move step now says "Tap an arrow, then drag its tab."

## Rationale

A tab on every arrow bunches up (they were 50 px apart and hid each other and the orb) and does not say which arrow a pull will move. One tab on what is chosen says it, and with several arrows chosen the one tab with its lines says the freedom of movement the same way Shift does with a mouse.
