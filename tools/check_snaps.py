#!/usr/bin/env python3
"""Snaps and offered constraints stay paired (`in_1925`, `in_1926`).

A read of two files, not a run: `app/src/interaction/rows.ts` (the relations table) and `app/src/interaction/snapmap.ts`.
Fails when
  - a constraint of the table has no line in HOW_OFFERED, or HOW_OFFERED names one the table does not have;
  - a snap (SNAP_OF) is paired with a constraint the table does not have, or one not marked `snap`;
  - a constraint marked `snap` has no snap paired with it;
  - a constraint marked `near` or `list` gives no reason;
  - a constraint of the table, or a mate of bodies (one of `MateMode`, or one face with the world), has no icon in `app/src/ui/icons.ts`.
  - a row of the table of alignments of bodies (`app/src/operation/aligntable.ts`, `dec_body_alignment`) names a mate (its lock) that is no `MateMode`, or the mate's offer has no icon; a row, between two parts
    or between whole bodies, has no icon `align:<id>`, or is not in the list of saved names (`SAVED`: the history's name for its steps).
  - a row's lock between two straight edges (`edgeMate`) is no `MateMode` or has no icon; or a row's lock (`mate`, `edgeMate`) is in no entry of the Constraints ring (`inv_suggested_is_in_ring`: what a bubble
    offers to keep can also be made by hand).
  - a row has an `axisLabel` (Same axis) and `sameAxis` is not in `SAVED`; or a mate of points, lines and planes (`PART_KINDS`, `app/src/operation/mates.ts`) is the lock of no row, or has no icon or no entry
    of the Constraints ring.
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

# the table of alignments of bodies (`dec_body_alignment`, `in_2662`): one name and one icon for a relation wherever it is offered, and the lock a row is paired with is a mate that exists
at = (src / "operation" / "aligntable.ts").read_text()
a_table = at[at.index("export const ALIGN_ROWS"):at.index("\n];", at.index("export const ALIGN_ROWS"))]
a_rows = dict(re.findall(r'^\s+row<[^\n]*?\(\{ id: "(\w+)"[^\n]*?\bmate: ("\w+"|null)', a_table, re.M))  # (one row to a line: its id, then its mate)
for name, stem, letters, mate in re.findall(r'^const (\w+) = \([^\n]*=> row<[^\n]*?\(\{ id: `(\w+)\$\{"(\w+)"\[k\]\}`[^\n]*?\bmate: ("\w+"|null)', at, re.M):  # (a helper that makes one row for each axis)
    for k in re.findall(r'\b' + name + r'\((\d)\)', a_table): a_rows[stem + letters[int(k)]] = mate
b_table = at[at.index("const BODY_ROWS"):at.index("\n];", at.index("const BODY_ROWS"))]
b_rows = set(re.findall(r'\{ id: "(\w+)"', b_table))
for letters in re.findall(r'^const side = [^\n]*id: `\$\{s\}\$\{"(\w+)"\[k\]\}`', at, re.M):  # (the sides level along each axis: one helper, a row for each side and axis)
    b_rows |= {s + c for s in re.findall(r'side\("(\w+)", k\)', b_table) for c in letters}
saved = re.findall(r'"(\w+)"', at[at.index("const SAVED"):].split("\n")[0])
for i, mate in sorted(a_rows.items()):
    if mate != "null" and mate.strip('"') not in modes: bad.append(f"the alignment `{i}` is kept by the mate `{mate}`, which is no MateMode (operation/mates.ts)")
    if mate != "null" and f"mate:{'level' if i == 'level' else mate.strip(chr(34))}" not in icon_keys: bad.append(f"the lock of the alignment `{i}` has no icon in ui/icons.ts")  # (`lockKind`, interaction/align.ts: level faces are offered as `mate:level`)
edge_mates = dict(re.findall(r'^\s+row<[^\n]*?\(\{ id: "(\w+)"[^\n]*?\bedgeMate: "(\w+)"', a_table, re.M))  # (the lock of a row between two straight edges, where its `mate` is the one of two axes)
for i, mate in sorted(edge_mates.items()):
    if mate not in modes: bad.append(f"the alignment `{i}` is kept between edges by the mate `{mate}`, which is no MateMode (operation/mates.ts)")
    if f"mate:{mate}" not in icon_keys: bad.append(f"the lock of the alignment `{i}` between edges has no icon in ui/icons.ts")
for i, mate in sorted(list(a_rows.items()) + list(edge_mates.items())):  # (`dec_body_alignment` stage 4: the lock a bubble offers is a mate the ring makes too)
    lock = None if mate == "null" else f"mate:{'level' if i == 'level' and mate.strip(chr(34)) == 'parallel' else mate.strip(chr(34))}"
    if lock and lock not in in_ring: bad.append(f"the lock of the alignment `{i}` (`{lock}`) is in no entry of the Constraints ring (constraintlist.ts, `inv_suggested_is_in_ring`)")
for i in sorted(set(a_rows) | b_rows):
    if f"align:{i}" not in icon_keys: bad.append(f"the alignment `{i}` has no icon `align:{i}` in ui/icons.ts")
    if i not in saved: bad.append(f"the alignment `{i}` is not in SAVED (aligntable.ts): the history could not name its steps (append it, never reorder)")
if re.search(r'axisLabel: "', a_table) and "align:sameAxis" not in icon_keys: bad.append("the alignment named by its `axisLabel` (Same axis) has no icon `align:sameAxis` in ui/icons.ts")
if re.search(r'axisLabel: "', a_table) and "sameAxis" not in saved: bad.append("a row has an `axisLabel` but `sameAxis` is not in SAVED (aligntable.ts): its steps would be saved as 0 and the history could not name them (`rowName`; append it, never reorder)")
# a mate of points, lines and planes (`PART_KINDS`, operation/mates.ts; `dec_body_alignment` stage 4) is made with the motion of the row it keeps (`rowOfMate`, interaction/mate.ts `partMateCommand`): one that is
# the lock of no row would be refused every time with the words for a wrong selection. Each has its row, its icon and its entry of the ring.
part_modes = re.findall(r'(\w+): \[', mates[mates.index("const PART_KINDS"):].split("\n")[0]) if "const PART_KINDS" in mates else []
locks = {m.strip('"') for m in a_rows.values()} | set(edge_mates.values())
for m in part_modes:
    if m not in modes: bad.append(f"the mate of parts `{m}` (PART_KINDS, operation/mates.ts) is no MateMode")
    if m not in locks: bad.append(f"the mate of parts `{m}` is the `mate` or `edgeMate` of no row of ALIGN_ROWS (aligntable.ts): it could not be made (`rowOfMate`)")
    if f"mate:{m}" not in icon_keys: bad.append(f"the mate of parts `mate:{m}` has no icon in ui/icons.ts")
    if f"mate:{m}" not in in_ring: bad.append(f"the mate of parts `mate:{m}` is in no entry of the Constraints ring (constraintlist.ts, `inv_suggested_is_in_ring`)")
if len(part_modes) < 6: bad.append("could not read the mates of points, lines and planes (PART_KINDS in operation/mates.ts changed shape: bring this check up to date, do not weaken it)")
if "align" not in icon_keys: bad.append("the Align tool of the ring has no icon `align` in ui/icons.ts")
if len(a_rows) < 15 or len(b_rows) < 12 or not saved: bad.append("could not read the table of alignments (aligntable.ts changed shape: bring this check up to date, do not weaken it)")

if bad:
    print("check_snaps: FAILED")
    for b in bad: print("  -", b)
    sys.exit(1)
print(f"check_snaps OK: {len(ids)} constraints, {len(snap_of)} snaps paired")
