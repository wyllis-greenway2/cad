#!/usr/bin/env python3
"""Snaps and offered constraints stay paired (`in_1925`, `in_1926`).

A read of two files, not a run: `app/src/interaction/rows.ts` (the relations table) and `app/src/interaction/snapmap.ts`.
Fails when
  - a constraint of the table has no line in HOW_OFFERED, or HOW_OFFERED names one the table does not have;
  - a snap (SNAP_OF) is paired with a constraint the table does not have, or one not marked `snap`;
  - a constraint marked `snap` has no snap paired with it;
  - a constraint marked `near` or `list` gives no reason;
  - a constraint of the table, or a mate of bodies (one of `MateMode`, or one face with the world), has no icon in `app/src/ui/icons.ts`.
That every kind of hint is in SNAP_OF is the compiler's check (`Record<Hint["kind"], string>`): `npm run typecheck`.
"""
import re, sys, pathlib

root = pathlib.Path(__file__).resolve().parent.parent / "app" / "src" / "interaction"
rows = (root / "rows.ts").read_text()
snap = (root / "snapmap.ts").read_text()

table = rows[rows.index("export const ROWS"):]
helpers = {m.group(1): m.group(2) for m in re.finditer(r'^const (\w+) = \([^\n]*=> \(\{\s*\n?\s*id: "(\w+)"', rows, re.M)}  # (a helper that makes rows of one fixed id)
ids = set(re.findall(r'\bid: "(\w+)"', table)) | set(re.findall(r'^\s+\w+\("(\w+)"', table, re.M)) | {i for h, i in helpers.items() if re.search(r'^\s+' + h + r'\(', table, re.M)}

snap_of = dict(re.findall(r'(\w+): "(\w+)"', snap[snap.index("export const SNAP_OF"):snap.index("};", snap.index("export const SNAP_OF"))]))
snap_of.update(re.findall(r'(\w+): "(\w+)"', snap[snap.index("export const GUIDE_SNAPS"):snap.index("}", snap.index("export const GUIDE_SNAPS"))]))  # (the dashed guides: level, upright)
how = {}
for m in re.finditer(r'^  (\w+): \{ by: "(\w+)"(?:, why: "([^"]*)")? \},', snap[snap.index("export const HOW_OFFERED"):], re.M):
    how[m.group(1)] = (m.group(2), m.group(3))

bad = []
for i in sorted(ids - how.keys()): bad.append(f"constraint `{i}` of rows.ts has no line in HOW_OFFERED (snapmap.ts): say how it is offered")
for i in sorted(how.keys() - ids): bad.append(f"HOW_OFFERED names `{i}`, which rows.ts does not have")
for hint, rel in sorted(snap_of.items()):
    if rel not in ids: bad.append(f"the snap `{hint}` is paired with `{rel}`, which rows.ts does not have")
    elif how.get(rel, ("", None))[0] != "snap": bad.append(f"the snap `{hint}` is paired with `{rel}`, which HOW_OFFERED does not mark `snap`")
for i, (by, why) in sorted(how.items()):
    if by == "snap" and i not in snap_of.values(): bad.append(f"`{i}` is marked `snap` but no snap in SNAP_OF is paired with it")
    if by in ("near", "list") and not why: bad.append(f"`{i}` is marked `{by}` without a reason")
    if by not in ("snap", "near", "list", "number"): bad.append(f"`{i}`: unknown way `{by}`")
# every offer has an icon of its own (`in_2048`): a constraint of the table, a mate of bodies, a mate with the world. One without showed the measuring stick, silently (`in_2046`).
src = root.parent
icons = (src / "ui" / "icons.ts").read_text()
icon_keys = set(re.findall(r'^\s+"?([\w:]+)"?: svg\(', icons, re.M))
shared = dict(re.findall(r'"?([\w:]+)"?: "(\w+)"', icons[icons.index("export const iconKey"):].split("\n")[0]))
mates = (src / "operation" / "mates.ts").read_text()
modes = re.findall(r'"(\w+)"', mates[mates.index("export type MateMode"):].split("\n")[0])
world = re.findall(r'\["(\w+)", "\w+", "\w+", "\w+"\]', (root / "actions.ts").read_text())  # (the mates of one face with the world: horizontal, vertical)
for i in sorted(ids):
    if shared.get(i, i) not in icon_keys: bad.append(f"constraint `{i}` has no icon in ui/icons.ts (nor one it shares, in iconKey)")
for m in modes + world:
    if f"mate:{m}" not in icon_keys: bad.append(f"the mate `mate:{m}` has no icon in ui/icons.ts")
if not modes or not world or not icon_keys: bad.append("could not read the mates or the icons (the files changed shape: bring this check up to date, do not weaken it)")
if not ids or not how or not snap_of: bad.append("could not read the tables (the files changed shape: bring this check up to date, do not weaken it)")

# whatever is suggested can also be made by hand from the ring (`inv_suggested_is_in_ring`, `in_2113`): a constraint marked `snap` or `near`, and the mate of a body snap, is in the `of` of some entry of constraintlist.ts
cl = (root / "constraintlist.ts").read_text()
in_ring = set(re.findall(r'"([\w:]+)"', " ".join(re.findall(r'of: \[([^\]]*)\]', cl))))
body_mates = set(re.findall(r'"(mate:\w+)"', snap[snap.index("export const BODY_SNAPS"):].split("\n")[0]))
for i, (by, why) in sorted(how.items()):
    if by in ("snap", "near") and i not in in_ring: bad.append(f"`{i}` is suggested (`{by}`) but no entry of the Constraints ring (constraintlist.ts) makes it (`inv_suggested_is_in_ring`)")
for m in sorted(body_mates):
    if m not in in_ring: bad.append(f"the body snap's mate `{m}` is suggested but no entry of the Constraints ring makes it (`inv_suggested_is_in_ring`)")
if not in_ring: bad.append("could not read the ring's entries (constraintlist.ts changed shape: bring this check up to date, do not weaken it)")

if bad:
    print("check_snaps: FAILED")
    for b in bad: print("  -", b)
    sys.exit(1)
print(f"check_snaps OK: {len(ids)} constraints, {len(snap_of)} snaps paired")
