"""One line per case and camera set: outline baseline against stereo.  usage: table_short.py [LOOK__CAPTURE ...]
Each cell: overlap, to-truth median / 95% mm, cavity recall, false carve."""
import json
import sys

from common import DATA

SHAPES = "block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump".split()
cell = lambda s: (f"{s['volume_overlap']:.3f} | {s['to_truth_mm']['median']:.2f} / {s['to_truth_mm']['p95']:.2f} | "
                  f"{s['cavity_recall']:.2f} | {s['false_carve']:.3f}")
print("| case | cameras | outline: overlap | to truth | cavity recall | false carve "
      "| stereo: overlap | to truth | cavity recall | false carve | match share |")
print("|---|---|---|---|---|---|---|---|---|---|---|")
for kind in sys.argv[1:] or ["textured__clean", "plain__phone"]:
    for shape in SHAPES:
        d = DATA / "cases" / f"{shape}__{kind}"
        if not (d / "baseline.json").exists():
            continue
        base = json.loads((d / "baseline.json").read_text())
        for cams, hull in (("true", "hull"), ("noisy", "hull_noisy")):
            f = d / f"result_stereo_{cams}.json"
            if f.exists():
                s = json.loads(f.read_text())
                share = s.get("full_size_match_share")
                print(f"| {shape}__{kind} | {cams} | {cell(base[hull])} | {cell(s)} | {'' if share is None else share} |")
