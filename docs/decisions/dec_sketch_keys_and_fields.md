---
id: dec_sketch_keys_and_fields
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2637, in_2639, in_2691, in_2696, in_2698, in_2702
date: 2026-12-12
depends_on:
  - dec_game_mode_hold_space: how game mode is begun decides whether W A S D (and D for a dimension) are free in a sketch; this entry's first rule is that entry's, seen from the sketch
---
# Small rules for keys and number fields in a sketch (`constraints-11`, `-12`, `-13`)

The human approved working through the constraints minors of the walkthrough (`in_2637`). What was done:

- **W A S D and game mode (changed by `in_2696`, `in_2698`: `dec_game_mode_hold_space`).** As first decided (`in_2639`) W A S D always began game mode, D included: the human wanted no exception, and an earlier try that made D the dimension key in a straight view was taken back. The owner has since approved game mode by holding Space: W A S D move the view only while Space is held, and with Space let go the letter keys are free. Whether D then becomes the key of the dimension tool was asked (`in_2693`: "they cannot use D for that?") and has since been answered: **D is the Dimension key while Space is not held** (`in_2702`; built, `dec_game_mode_hold_space` point 8). `constraints-01` stays as it is.
- **Clicking away from a dimension's number box keeps the number** when it is a good one (above 0, an angle below 360); a bad one is put back. Enter keeps and Escape puts back, as before.
- **A dimension bubble moved off its line keeps its dimension line** (not only while pointed at), so it can be read at a glance.
- **Escape with something selected in a sketch lets the selection go first**; the next Escape leaves the sketch (`in_1376` stands: Escape leaves sketch mode when nothing else is open; kept by `in_2691`, question 5, with the words "Sketch 1 closed (Esc)" said when it does, see `dec_normal_cad_sketches`; the words are not built yet).
- **Not changed:** the ring of constraints stays icon-only with the name in the tooltip and nothing dimmed (`in_2106`); `constraints-14`'s wish for default keys per constraint is left as a question to the human.

## Rationale
Each was a surprise in the walkthrough: a lost view, a lost number, a floating number, and a sketch left when only a selection was meant to go.
