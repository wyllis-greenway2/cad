---
id: inv_suggested_is_in_ring
kind: invariant
status: accepted
origin: human
human_input: in_2113, in_2112, in_1925, in_1926
date: 2026-12-07
depends_on:
  - dec_menu_picking: the ring is where every operation is chosen by hand
alternative_to:
---
# Whatever is suggested can also be made by hand from the circle menu

The human (`in_2113`): a constraint does not have to be suggested, but **every constraint that is suggested (a snap's offer, a bubble's offer for a selection, a body snap's mate) is also an entry of the Constraints ring**, so nothing can be done from a suggestion that cannot be done by hand. A snap is paired with a constraint that it offers (`in_1925`, `in_1926`, `snapmap.ts`); this adds that the constraint is reachable from the ring (`constraintlist.ts`: `CONSTRAINT_ENTRIES.of`).

**Checked** by `tools/check_snaps.py`: every constraint marked `snap` or `near` in `HOW_OFFERED`, and every mate a body snap (`BODY_SNAPS`) is paired with, is listed in the `of` of some entry. (To be built; until then it is checked in review.)

## Rationale

A suggestion is a shortcut; if it were the only way to a constraint, the ring would not be the whole tool and a person who wanted that constraint with no snap near would have no way to ask for it.
