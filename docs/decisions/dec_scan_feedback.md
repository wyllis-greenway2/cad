---
id: dec_scan_feedback
kind: decision
status: accepted
origin: human
human_input: in_4183
date: 2027-01-01
depends_on:
  - dec_scan_fresh_link: the notes are made by that scan's processing and shown on its screens; another pipeline needs another source of them
alternative_to:
---
# A scan goes on in poor conditions and says what would make it better

The video scan does the best it can with what it is given, even when the film is poor, and tells the person what would make the result better
(paper, print, lighting, the surface under the page, blur or a dirty lens, and the like), so that they are not left guessing why it came out
as it did.

How it is done is the AI's own and **not reviewed by the owner**: the processing writes codes (`fit/notes.py` into `notes.json` and
`notes_bare.json`), the app holds the sentence for each code; up to three are shown after the empty page is filmed, with a button to film it
again that never blocks, and on a finished or failed scan; where a late step finds nothing, a coarser shape is handed over and marked as such
(`fit/fallback.py`); a model that disagrees with what was seen is marked "may be wrong". Every threshold was set on rendered films, none on a
real phone film. The wording and the translations are the AI's.

## Rationale

"they might not understand why the quality is not great because the app isn't speaking to them" (`in_4183`).
