# scan-stress

**Meant to learn** (the person's approval is the last entry of `docs/human-input.md` on 2027-01-01): how the
video-to-model scan and its cleanup behave on many objects whose true shape is known, filmed by a made phone with real faults; then
fix what is found.

## The run's plan and rules (a new session can carry on from here)
- 150 parts: about 60 to work on, about 90 held back and never looked at while fixing; held-back ones scored with the old and the new code.
- Parts: Google Scanned Objects (Gazebo Fuel, 1,033 household objects, CC BY 4.0), made shapes with exact dimensions, and hard cases
  (hair, soft bodies that move, shiny, see-through, black, white on white).
- Fixes go on `claude/festive-lovelace-82qq85`; the main line is not touched. Change only the scan's processing, the cleanup and what they use.
- True size and shape before smoothness; holes and thin pieces kept; when a scan cannot be good, say so rather than invent.
- Processing may take up to twice as long for a clear gain. No paid services, no GPL or AGPL, record any library in `docs/licenses.md` before
  it ships. Commit after each fix; keep a fix only if the working set gets no worse elsewhere.
- Work files (videos, models) stay outside the repository.
- Deliver: table of passes and failures, pictures of the worst, what was fixed with numbers before and after, what could not be.

## How to run it
Needs Python with numpy, opencv, scipy, onnxruntime, pillow and numba (test use only, none of it ships), and node.
`python cases.py <work>` makes the 150 cases; `python batch.py <work> <tag> work --jobs 3` runs the working ones;
`python held.py <work> <new scan folder> <old scan folder> <old app folder>` the held-back ones in pairs;
`python report.py <work> new old` the numbers; `show.py`, `poses_check.py` for looking closer. A film takes about 1.5 min and
a scan about 4 min with three at a time on four cores. A background job is stopped after 2 h: start it again, it carries on.

**Grades.** *good*: at least 92% of each surface within 3 mm of the other, and every size within 3 mm or 4%. *fair*: 75%, and
6 mm or 10%. *score*: the share within 3 mm, both ways together (1.00 is all of it).

## Learned (2027-01-01, rendered films; no real phone video was used)

89 held-back parts, each scored by the scan as it was on the main line and as it is after the fixes:

| kind (parts) | old: good / fair / bad / no model | new: good / fair / bad / no model | mean score old → new |
|---|---|---|---|
| real household objects (39) | 2 / 1 / 14 / 22 | 2 / 7 / 18 / 12 | 0.27 → 0.48 |
| made shapes of exact size (20) | 2 / 1 / 8 / 9 | 4 / 7 / 8 / 1 | 0.39 → 0.77 |
| hard objects (14) | 2 / 2 / 5 / 5 | 4 / 0 / 10 / 0 | 0.36 → 0.57 |
| hard filming (16) | 0 / 0 / 0 / 16 | 6 / 2 / 4 / 4 | 0.00 → 0.65 |
| **all (89)** | **6 / 4 / 27 / 52** | **16 / 16 / 40 / 17** | **0.26 → 0.59** |

Better on 59 parts, worse on 9, the same on 21. Scan time unchanged (median 243 s and 244 s, three at a time).
The old scan often did not find the sheet at all under these made lights, so part of the gain is over a case a real room may
not have. The user's real films are the check that is still to be made.

**Fixed** (what was wrong → what it does now):
- The lens was guessed (700 px) when the sheet's shape was read: A4 came out 1.36 and the cameras stood about 25 mm off. Both
  are solved from the sheet's right angles: 4 to 15 mm, and after allowing for overall size about 2 mm.
- A sheet in warm light was not found.
- Outlines could not grow much past the first rough model, and shadows got in. The empty sheet's print now says where
  nothing stands and where something does (`pagelook.py`). A dish's floor stays, a block's outline overlaps the truth by 98%.
- A film whose print was too small or noisy to recognise crashed: the sheet is placed by its corners.
- The final carve left a box 6 mm too wide on every side; the black padding of the frames carved away parts; tall parts were
  cut at the rough box's height; the top was trimmed about 2 mm short.
- Failures say what to change, in one sentence that reaches the app.

**Not solved**
- **Bad models are still handed over without a warning** (40 of 89 graded bad; some are scraps). The next thing to do: judge
  the model against its own outlines and say when it cannot be trusted.
- Hollows seen from above (cups, dishes) are filled in: outlines cannot see them.
- Thin parts (wire, a raised tail, an excavator's arm, a card hang-tab) are lost in part or whole.
- White or see-through parts, and hair (the scan wraps the hair, not the head).
- White paper on a white table, or on a checked cloth with white squares: the sheet is not found.
- Sizes run 2 to 3% large, from the lens estimate.
- The nine that got worse include three that had a poor model and now have none (cases 9, 39, 49): on 9 the stricter final
  carve removes everything. Two fallbacks were tried and dropped, as they made shapes that were mostly wrong.
- The automatic cleanup neither helps nor harms the score (0.731 → 0.727), and on boxes it can shave false flat patches.

**About the held-back parts.** One (case 66) was looked at while fixing and counts as working. The others were opened only
after both scans of all of them were scored. The working parts were not all run again with the final code.
