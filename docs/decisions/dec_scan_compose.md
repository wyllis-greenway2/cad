---
id: dec_scan_compose
kind: decision
status: accepted
origin: human
human_input: in_3842
date: 2026-12-27
depends_on:
  - dec_scan_line_art: it works inside the line art of that screen, and the lines it gives are that screen's free curves
alternative_to:
---
# Scan to Sketch finds what repeats and mirrors, and uses it as far as the person asks

Asked (`in_3842`): a generic, flexible way, not one made for one picture: find repeats, symmetry and embedded geometry, think from the large
inward, and use them to make up for noise and lost parts, with sliders and other help from the person.

**Built, in line art: Find patterns** (`scan2d/compiler/compose.ts`). The choices are the AI's, **not reviewed**:
- A repeat, a mirror and a turn are one thing, a move of the picture onto itself. Each is tried and kept when it beats what chance scores.
- Each found one is listed with the share of the picture that bears it out; those at 55% or more are ticked, under 40% not listed.
- **Perfect** (starts at 60 once asked for): under 100 the copies only vote on where the lines are; at 100 the lines of one part are laid
  down again as exact copies, where most copies agree; elsewhere they stay as traced. 0 is the line art as it was.
- **Strictness**: how alike two places must be for one to have a say on the other.
- **Choose area** is how the person says which part to look at (large to small).

**Tried on the owner's twelve pictures** (run in Node, not in the app's page): a frieze came out as four equal units, floral panels as
mirrored ones; an acanthus scroll found nothing. Wrong: a symmetric frame made the shell panel's carving seem mirrored (boxed to the
carving alone, nothing is found); a 4-fold turn on the deity panel mixes four different figures (untick it). The lines themselves are still
broken and doubled, and do not close.

**Not built:** patterns found again at other places (a small flower repeated in a border); a different turn for each ring of a mandala;
a tilted picture set straight first; closed outlines from the perfected lines; straight lines and circles fitted to what is geometric.

**Asked next (`in_3843`):** patterns piece by piece: different ones in different parts, small repeated shapes, large to small or small to
large. **Tried, not in the app** (`prototypes/scan-zones`): zones from the large circles and squares, then the order inside each. The flower
squares and the vine border of the deity panel are found; the rings are not. The AI's proposal, not decided: both directions, and the
smaller a piece is, the more copies in the more regular order it must show.

**Depth (`in_3844`, asked).** Tried on the deity panel (`prototypes/scan-zones/depth.py`): cutting the border's cells along the depth model's
grooves gave a whole flower on all four sides from one reading; without depth the best of the rules tried did so on one or two. Depth also
told copies from near misses better, clearly on three sides. One photo. Not in the app.

**Rebuilding the depth (`in_3845`, asked).** Tried on the deity panel (`prototypes/scan-zones/rebuild.py`, zones written in by hand):
one cross-section for the frames, true circles for the rims, one flower from 36 copies at even spacing, a mirror only where both sides
agree. Frames, rims and border came out clearly better, seen as shaded pictures by the AI only. Built into the app since (`dec_scan_rebuild`).

## Rationale

Nothing in it knows what a flower is, so it can work on a picture nobody tried. A copy that is not alike round about has no say, which keeps
a symmetric frame or one matching corner from forcing the rest.
