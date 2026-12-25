# Overnight run, 2026-12-25 (`in_3484`): choices made for you, to review

The owner's rule (`in_3484`): where the behaviour is an obvious choice, the AI's recommendation is taken; where it is a matter of look or use and the AI is not sure, it is stored below and asked. These choices are the AI's, **not reviewed by the owner**. Left to other sessions: face name stability and performance.

## Taken (review when you like)

- Restore without a stopped step takes out the whole action that added it (as one Ctrl+Z would), and a later reorder naming it is dropped.
- A saved view belongs to the project opened from that file and is applied once.
- A drawn corner of a sketch on a face is always brought into the sketch's plane.
- A circle touching a side from inside, cut by nothing, counts as a hole when its centre is inside.
- A hole touched by a line is made, with a zero-thickness wall, rather than refused (to be given a warning, the AI's pick).
- Restore while a file is still being read will be made to wait (the AI's pick, not yet built).
- Lengths filled into inch boxes will be shown with at most 6 decimals (the AI's pick, not yet built).

## Stored for you to answer

- A fillet or chamfer typed at exactly a wall's width stops 0.1% short and leaves a strip (now said). Should it take the whole face instead?
- Should gears offer diametral pitch in inch mode? (Your answer 8 converts the module to inches; diametral pitch is a different number.)
