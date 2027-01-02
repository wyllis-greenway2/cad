---
id: dec_scan_depth_shadow
kind: decision
status: provisional
origin: ai-proposed-human-approved
human_input: in_4219
date: 2027-01-01
depends_on:
  - dec_scan_part: it changes which pixels that trace takes for the part
---
# The depth model tells a part from its shadow

The owner asked to try the depth model in Scan to Sketch (`in_4219`); how it is used is the AI's and not yet tried by the owner.

A part lying on something is traced at once from the picture alone. Then Scan to Impression's depth model reads the picture, and where
what stands up disagrees with the outline, the picture is read again without what the model says lies flat. The model never draws the
edge. The second reading is taken only if it then agrees well with the model (over 0.945 in common), so a part the model cannot see
changes nothing. Not used with a sheet of paper. A kept scan says whether the reading changed it, and is read so when opened again.

Measured on drawn pictures with the app's own resizing and code: of 14 with hard shadows 8 came out nearer the true outline and none
worse (mean error 1.15 to 0.76); the soft-shadow, dented and blurred sets were unchanged. The 0.945 was chosen on these same pictures.
Not measured on real shadowed photographs, and not seen in a browser.

## Rationale

The colours cannot always tell a hard shadow from a dark part; shape can.
