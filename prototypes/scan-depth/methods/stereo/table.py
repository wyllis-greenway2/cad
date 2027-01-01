"""Results table from the score files in the case folders.  usage: table.py [LOOK__CAPTURE ...]
Rows: the bench's outline baseline (baseline.json) and every result_stereo_*.json of the case.
"share" is the share of the hull's picture matched at full size; under run.TEXTURE_ENOUGH stereo should not be used."""
import json
import sys

from common import DATA
from run import TEXTURE_ENOUGH
from score import row

SHAPES = "block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump".split()
print("| case | run | overlap | cavity recall | false carve | extra | to truth mm | from truth mm | share |")
print("|---|---|---|---|---|---|---|---|---|")
for kind in sys.argv[1:] or ["textured__clean", "plain__phone"]:
    for shape in SHAPES:
        d = DATA / "cases" / f"{shape}__{kind}"
        if not (d / "baseline.json").exists():
            continue
        base = json.loads((d / "baseline.json").read_text())
        for k in ("hull", "hull_noisy", "hull_noisy_strict"):
            print(f"| {shape}__{kind} | outline {k} | {row(base[k])} | |")
        for f in sorted(d.glob("result_stereo_*.json")):
            s = json.loads(f.read_text())
            share = s.get("full_size_match_share")
            note = "" if share is None else f"{share:.2f}" + ("" if share >= TEXTURE_ENOUGH else " too plain")
            print(f"| {shape}__{kind} | **stereo {f.stem[14:]}** | {row(s)} | {note} |")
