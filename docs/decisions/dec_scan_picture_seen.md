---
id: dec_scan_picture_seen
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4196
date: 2027-01-01
depends_on:
  - dec_scan_live_sketch: the picture under a real sketch is what is made see-through; without that sketch there is nothing to see past it to
---
# The scanned picture can be faded, put over the sketch, or all but taken away

While Scan to Sketch is open and its sketch stands, a slider sets how strongly the picture shows (half by default), a tick puts it over
the sketch, and the wheel held down all but takes it away, as in the paint tool (`in_4196`). The picture lies on the sketch's plane,
a hair behind it.

The owner asked for the slider, the default, the switch and the wheel; the tick's wording, that the slider at 0 is "off", and the
distance behind are the AI's, not asked.

## Rationale

Lines, points and dimension arrows were hard to see over the picture, and the picture hard to read under the sketch.
