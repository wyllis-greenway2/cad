---
id: dec_sketch_keys_and_fields
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2637, in_2639
date: 2026-12-12
depends_on:
  - dec_game_menu_in_space: W A S D begin game mode (`in_469`); no exception for D (`in_2639`)
---
# Small rules for keys and number fields in a sketch (`constraints-11`, `-12`, `-13`)

The human approved working through the constraints minors of the walkthrough (`in_2637`). What was done:

- **W A S D always begin game mode, D included** (`in_2639`: the human wanted no exception; an earlier try made D the dimension key in a straight view and was taken back). `constraints-01` stays as it is.
- **Clicking away from a dimension's number box keeps the number** when it is a good one (above 0, an angle below 360); a bad one is put back. Enter keeps and Escape puts back, as before.
- **A dimension bubble moved off its line keeps its dimension line** (not only while pointed at), so it can be read at a glance.
- **Escape with something selected in a sketch lets the selection go first**; the next Escape leaves the sketch (`in_1376` stands: Escape leaves sketch mode when nothing else is open).
- **Not changed:** the ring of constraints stays icon-only with the name in the tooltip and nothing dimmed (`in_2106`); `constraints-14`'s wish for default keys per constraint is left as a question to the human.

## Rationale
Each was a surprise in the walkthrough: a lost view, a lost number, a floating number, and a sketch left when only a selection was meant to go.
