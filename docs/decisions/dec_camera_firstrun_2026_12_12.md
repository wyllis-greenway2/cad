---
id: dec_camera_firstrun_2026_12_12
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_2671, in_2672, in_2691, in_2698
date: 2026-12-12
depends_on:
  - dec_history_inspect_2026_12_12: the same walkthrough, the camera and first-run items put to the human next
---
# Camera and first-run items

Approved with changes (`in_2671`). Built (compiled only, no page check run): a box select takes whole bodies whose box lies inside the drawn box (`boxselect.ts`); status messages start with a capital and a refusal is shown red (`ui/notices.ts`); the restore offer says when the last change was made (`main.ts`).

No change: camera-03 and firstrun-15 (already covered), camera-14 (no special zoom rules), camera-17 (the tutorial system shows gestures), firstrun-07 (a click on a world pane orthos to the plane and the panes then go), firstrun-11 (no units in bubbles). Keyboard use (firstrun-14, `in_2672`): O opens the ring at the pointer on the selection (not while an operation, tool or typing is going on); with the ring open the arrows go round it and Enter chooses the lit option; with nothing being made or typed the arrows turn the view; X, Y and Z look along the world axes (all rebindable in Settings, `ring`, `lookX`, `lookY`, `lookZ`). Built, compiled only.

**Answers to the questions of the walkthrough of 2026-12-12 (`in_2691`; `docs/reviews/migrant_walkthrough_2026-12-12_questions.md`; none of it built yet):**
- **17, "17 b":** the arrow keys stay the view's; they do not nudge a selected body. (The option as put also carried, as the AI's recommendation either way, Ctrl+D to duplicate and the pasted copy left selected; the owner's answer was the letter.) The arrows are to be eased and smooth (`in_2698`, `dec_game_mode_hold_space`).
- **25, "25 a":** zoom to fit by a double middle click and by Home, with no button (the fit-all button stays declined, `in_2617`).
- **26, "26 yes":** taken as the three the AI had recommended: a Settings choice for the middle button and for the wheel's direction; N for look at the selection; a row that lists the shortcuts. The fourth option (a letter with nothing bound to it says so) was not among the recommended ones and is **not confirmed: open, to be asked**.
- **28, "28 I will take your recommendation":** a box select keeps its hold, and the hold is taught; a box drawn from right to left takes what it touches; a box does not take faces. A Settings choice for the hold was the other option and was not taken.
- **24** (a typed size or a new body partly off the screen: left as it is) is in `dec_untouched_items_2026_12_12` (gaps-12).

## Rationale

The human answered each item; items declined are not built so that the app keeps one rule per gesture.
