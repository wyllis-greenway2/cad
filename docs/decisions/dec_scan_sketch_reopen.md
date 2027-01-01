---
id: dec_scan_sketch_reopen
kind: decision
status: accepted
origin: human
human_input: in_4124, in_4134
date: 2027-01-01
depends_on:
  - dec_scan_placing: a scan being a sketch of its own is what lets the sketch alone be taken out and made again
---
# A sketch made by a scan opens its scan again

Selected or pointed at, a sketch a scan made shows the scan's pencil; it opens the scan window as it was left. The project keeps the scan,
picture included, with the sketch (`sketchScans`).

Choices of the AI, **not asked**: making the sketch again takes the old one out and puts the new one where it was, and hand edits to the old
one are lost (undo brings them back); if a step is already built on the old sketch, it stays and the new one goes beside it. Sketches made
before this do not have the pencil.

## Rationale

The owner asked that everything made by a scan can go back into it (`in_4124`, `in_4134`).
