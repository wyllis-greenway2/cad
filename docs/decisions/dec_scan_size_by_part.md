---
id: dec_scan_size_by_part
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4199
date: 2027-01-01
depends_on:
  - dec_scan_live_sketch: the part chosen is one of the real sketch's; without that sketch there is nothing to choose
---
# A scan is sized by any one of its lines or circles

The owner: the longest side is not always obvious or easy to measure; setting, say, the centre hole's diameter should size the whole
scan (`in_4199`). While Scan to Sketch is open, a click on a circle, arc or straight line of the sketch turns the length box into that
part's diameter, radius or length; the number typed scales everything. With nothing chosen the box is the longest length, as before.

Single parts are still changed alone with the sketch's own dimensions. The click as the way to choose, and that a scale typed after
hand edits asks before replacing them (as the longest length does), are the AI's, not asked.

## Rationale

The part one can measure with callipers is the one to size by.
