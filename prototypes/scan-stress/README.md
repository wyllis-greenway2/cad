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

## Learned
(filled in as the run goes)
