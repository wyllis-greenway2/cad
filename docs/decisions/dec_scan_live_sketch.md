---
id: dec_scan_live_sketch
kind: decision
status: accepted
origin: human
human_input: in_4134, in_4138
date: 2027-01-01
depends_on:
  - dec_scan_placing: the live sketch and its picture are placed by it
---
# The scan's sketch is real, live, over its picture, and hand edits are kept

As soon as a picture is traced, Image to sketch makes the real sketch and opens it over the picture, to be drawn in with the ordinary tools;
a change of the scan's settings makes it anew. Once it has been edited by hand it is not replaced unasked: the window asks, to keep the
edits or replace them with the new trace.

Choices of the AI, **not asked**: Done keeps the sketch; Cancel puts the project back as it was when the window opened, hand edits
included; no key ends the scan; the picture is bent to lie under the traced lines; in line art the eraser is taken up with a button. After Done or Cancel the next scan starts empty, and Cancel gives back the
view; a sketch made anew keeps the old one's name; a setting that traces nothing takes the unedited sketch away.

## Rationale

The owner's words (`in_4134`, `in_4138`).
