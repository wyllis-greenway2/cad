---
id: q_scan_cleanup_recipe
kind: question
status: open
origin: ai-unreviewed
date: 2027-01-01
---
# When may scan cleanup move a line off the traced edge?

The owner wants lines on the edges and also noise tidied by what is known of designed parts (`in_4187`).

The AI's proposal, not answered: the edge wins by default; a relation may move a line off it only where the edge is poorly seen (blur,
shadow) or where several other features agree on the relation (one dented member of a group); one witness never does. Relations ranked by
how surely parts have them, and the moved places shown.

The owner answered yes and added that a snap should be weighted by its context (`in_4188`). Hints proposed by the AI, not answered: a hole
beside a curved edge (shared centre, one wall width), an edge following a row of holes (offset), repeats (equal size, spacing, copies),
mirroring, slots with full round ends, one corner radius, round numbers only when the true size is known.
