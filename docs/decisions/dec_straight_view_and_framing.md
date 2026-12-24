---
id: dec_straight_view_and_framing
kind: decision
status: accepted
origin: human
human_input: in_2578
date: 2026-12-11
depends_on:
  - dec_interaction_spec: the camera's views (straight, perspective, game mode) are specified there; this adds three rules to them
---
# A straight view never ends up inside a body; going inside is for the perspective views; a file opened is framed

Said by the human (`in_2578`), in answer to the walkthrough's `camera-01`, `camera-07` and `sketch-letters-start-game-mode`:

1. **Orthographic (straight) view:** zooming only changes the scale. The eye stays at a fixed distance from the target (`ORTHO_EYE_MM`), so it is never inside a body and the face in front stays in view and can be picked, at any magnification.
2. **3D views (perspective, and game mode) may go inside models**, by the wheel, by flying or by orbiting; nothing keeps the eye out of a body there. (The wheel still stops 0.3 mm short of the surface under the pointer, `in_151`; flying and the wheel over empty space go through.)
3. **Opening a file frames the model** (the camera comes to the whole of it, from the direction it looks from, as soon as there is something to frame, `fitAll`). The X, Y and Z buttons keep their target and zoom, as before.
4. **Game mode (W A S D, Space) is allowed while sketching** (some sketch in it): the keys are not shut out while a tool is armed or a size is typed. The way back is to leave game mode (Esc) and look straight at the plane again (N, or its X Y Z button).

## Rationale

A straight view that can run into the part it shows makes small details impossible to work on; a perspective view that cannot enter a model cannot show its inside (a room, a bore). The human wants both, so the difference is the kind of view, not a rule about bodies.
