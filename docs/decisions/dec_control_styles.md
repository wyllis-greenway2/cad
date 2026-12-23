---
id: dec_control_styles
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_3219, in_3221, in_3304, in_3305, in_3306, in_3310, in_3311, in_3312, in_3313, in_3314, in_3315, in_3319, in_3326
date: 2026-12-23
depends_on:
  - dec_ui_unification: the round pill grows out of the round button and number pill that entry made the shared shapes
  - dec_feature_dark_theme: the colours live in the one place that entry built
  - dec_touch_targets: the shapes keep its finger sizes
alternative_to:
---
# Two shapes for controls, and a few picked colours

Proposed by the AI with pictures (`docs/reviews/css_audit_2026-12-23.md`), chosen by the owner, built when they said "Start building" (`in_3315`).

**Shapes.**
- **The round pill:** number bubbles, constraint and action icons (26 circle, the corner lock a 16 filled badge), word buttons, the corner buttons, Undo, Redo and X Y Z (34 with a mouse), the right click ring (34), the motion bar's controls, messages and tips; the touch pull circle (44, teal edge and icon). One 16 badge. One number box.
- **Shortcut keys in Settings are the squarer type** (`in_3319`): one button per key with the x inside, at the right of the row, its name at the left.
- **The squarer, borderless type:** History tabs and row icons, either/or toggles, small drop-down menus, number pad keys.

**Colours.** Picked: paper, ink, teal `#1ab8b3`, strong teal `#21807d`, amber `#f2c14e`, red `#a85f58`, green `#84a97a`, black for shadows. Greys are ink at a strength on paper (pale 7%, line 22%, faded 65%). Hover, selected and ring are the colour at 8, 18 and 40%. The dark theme swaps paper with its own paper and ink, and swaps the two teals; nothing else differs. No blue: its jobs are teal's. Not under this: 3D materials, the drawing sheet, file layer colours, body paints, the tutorial's body drawings.

**Assumed by the AI, shown on the comparison page and not changed by the owner:** other either/or choices are round in the bottom bar and squarer in Settings and dialogs; anything not named keeps its size; finger sizes stay, apart from the pull circle.

**Second pass** (`in_3326`): spacing, corners and shadows come from a few shared values in `shared/style.ts`, and the white message bar and the dialog choice chips are built from the shared shapes. A few pixels may move.

## Rationale

The owner wants few definitions reused everywhere instead of many near-equal ones (`in_3221`, `in_3306`), without compressing what is good as it is, such as the small sketching bubbles.
