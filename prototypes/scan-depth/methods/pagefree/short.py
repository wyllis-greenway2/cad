"""The per-shape table: baseline against the cameras found without reading the page.  usage: short.py"""
import json
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
from case import CASES, DATA

RUNS = DATA / "pagefree" / "runs"
ORDER = "block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump".split()


def cell(s):
    if not s:
        return "-"
    return f"{s['volume_overlap']:.3f}, {s['to_truth_mm']['median']:.2f} / {s['to_truth_mm']['p95']:.2f}, {s['cavity_recall']:.2f}, {s['false_carve']:.3f}"


def ours(tag, name, key):
    p = RUNS / tag / name / "report.json"
    if not p.exists():
        return "not run"
    r = json.loads(p.read_text())
    if "sim" not in r:
        return f"FAILED ({r['placed']} of {r['frames']} frames)"
    s = r.get(key, {}).get("score")
    return (cell(s) + f" [{r['placed']}]") if s else "-"


cols = ["shape", "baseline, TRUE cameras", "baseline, page finder imitation (8%)", "baseline, page finder imitation (strict)",
        "page in view, clean", "page in view, phone", "mottled table, plain object, clean",
        "bare table, textured object: table from truth", "same: table from points", "same: up from motion sensor"]
print("Each cell: volume overlap, to-truth median / 95% mm, cavity recall, false carve [frames placed of 72].\n")
print("| " + " | ".join(cols) + " |")
print("|" + "---|" * len(cols))
for sh in ORDER:
    b = json.loads((CASES / f"{sh}__textured__clean" / "baseline.json").read_text())
    print("| " + " | ".join([sh, cell(b["hull"]), cell(b["hull_noisy"]), cell(b["hull_noisy_strict"]),
                             ours("page", f"{sh}__textured__clean", "self"), ours("page", f"{sh}__plain__phone", "self"),
                             ours("speckle", f"{sh}__plain__clean", "self"), ours("plain", f"{sh}__textured__clean", "sim"),
                             ours("plain", f"{sh}__textured__clean", "self"), ours("plain", f"{sh}__textured__clean", "gravity")]) + " |")
