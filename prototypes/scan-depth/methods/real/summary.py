"""The short tables of this track from results.json, baseline.json and real_measure.json.  usage: summary.py
1: per case, the method from round 1's start (NTT) and from what the pipeline found (RRR), raw and placed.
2: the swaps, overlap only, one row a case.
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import CASES  # noqa: E402

ROUND1 = {"cup textured": "0.896 (clean)", "mug textured": "0.898 (clean)", "block textured": "0.993 (clean)",
          "bracket textured": "0.975 (clean)", "pocket_box textured": "0.967 (clean)", "cup plain": "0.564",
          "mug plain": "0.605", "block plain": "0.968", "bracket plain": "0.861", "pocket_box plain": "0.890"}
OWN = "pipeline's own model"
names = sorted(p.parent.name for p in CASES.glob("*__phone__v144/real_measure.json"))
short = lambda n: n.replace("__phone__v144", "").replace("__", " ")
load = lambda p: json.loads(Path(p).read_text()) if Path(p).exists() else {}
cell = lambda s: f"{s['volume_overlap']:.3f} / {s['cavity_recall']:.2f} / {s['false_carve']:.3f}"
p95 = lambda s: f"{s['to_truth_mm']['p95']:.2f}"

print("| case | method | README round 1 overlap | outline 8%: imitated start (NTT) | found start (RRR) | pipeline's own model "
      "| method from NTT | method from RRR | RRR placed | 95% mm NTT / RRR |")
print("|---|---|---|---|---|---|---|---|---|---|")
for n in names:
    a, b = load(CASES / f"{n}__NTT" / "results.json"), load(CASES / f"{n}__RRR" / "results.json")
    for kind in ("stereo", "mono"):
        if kind in a and kind in b:
            r1 = ROUND1[short(n)] if (kind == "stereo") == ("textured" in n) else "not run"
            print(f"| {short(n)} | {kind} | {r1} | {cell(a['outline 8%']['raw'])} | {cell(b['outline 8%']['raw'])} "
                  f"| {cell(b[OWN]['raw'])} | {cell(a[kind]['raw'])} | {cell(b[kind]['raw'])} "
                  f"| {cell(b[kind]['placed'])} | {p95(a[kind]['raw'])} / {p95(b[kind]['raw'])} |")

codes = ["TTT", "NTT", "TTR", "TRR", "RRT", "RTR", "RRR"]
print("\n| case | method | " + " | ".join(codes) + " | RRR placed | RRT placed |")
print("|---|---|" + "---|" * (len(codes) + 2))
for n in names:
    r = {c: load(CASES / f"{n}__{c}" / "results.json") for c in codes}
    for kind in ("stereo", "mono", "outline strict"):
        if sum(kind in r[c] for c in codes) < 3 or (kind == "outline strict" and "stereo" not in r["RRR"] and "mono" not in r["RRR"]):
            continue
        get = lambda c, w="raw": cell(r[c][kind][w]) if kind in r[c] else ""
        print(f"| {short(n)} | {kind} | " + " | ".join(get(c) for c in codes) + f" | {get('RRR', 'placed')} | {get('RRT', 'placed')} |")
