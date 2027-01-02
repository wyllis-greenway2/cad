---
id: dec_scan_cleanup_trust
kind: decision
status: accepted
origin: ai-proposed-human-approved
human_input: in_4189
date: 2027-01-01
depends_on:
  - dec_scan_part: this is its Cleanup; a change to what Scan part promises would change what Cleanup may do
---
# Scan cleanup: the edge wins, and a snap is trusted by what stands behind it

The owner wants lines on the edges and also noise tidied by what is known of designed parts (`in_4187`), weighted by context
(`in_4188`), and approved building the AI's proposal (`in_4189`):

- Every traced point carries how much its edge is in doubt (soft, faint, or with a second edge beside it).
- A change may carry a line from the edge point by point only: where the measured drawing already was, plus a little for the doubt,
  times how much the change is trusted. Not the worst error of the whole piece.
- Trust comes from the kind of relation and from how many features show it. Shallow curve to straight, rows of two and insets get the
  least. Equal sizes, one centre and one wall width, shown by several features, may overrule the edge on one of them (Designed and up).
- The drawing is levelled the way most long sides agree on.
- New relations: one wall width round several holes, even spacing, holes on one circle about a bigger one.

Not built: mirroring and other symmetry, marking the places where a line left the edge so that a tap puts it back, round numbers.

## Rationale

The owner's head gasket sat up to 1.3 mm off its photo because a piece could move as far as its own worst error, and because chance
agreements (a tipped level angle, insets, columns) counted as much as real ones (roadmap, `in_4186`).

The figures (how much doubt, which relation may overrule, the trust of each) are the AI's, tuned on the gasket and on drawn test
pictures; the owner was not asked about them.
