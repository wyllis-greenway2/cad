"""Where combo is worse than the outline carve the app makes today (8% of views may disagree).  usage: worse.py TAG CASE...

Per case, combo minus that carve: volume overlap, false carve (share of the true solid removed), and the 95% and 99%
distance from the result's surface to the truth's (mm; "result to truth": parts of the result that are far from any
true surface). A mark in the last column when: overlap lower by more than 0.01 (O), false carve higher by more than
0.03 (F), result-to-truth 95% higher by more than 1 mm (D95), 99% higher by more than 1 mm (D99).
"""
import json
import sys
from pathlib import Path

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data")
tag = sys.argv[1]
print("| case | overlap: carve, combo | false carve: carve, combo | result to truth 95%: carve, combo | 99%: carve, combo | worse in |")
print("|---|---|---|---|---|---|")
count = {}
for name in sys.argv[2:]:
    b = json.loads((DATA / "cases" / name / "baseline.json").read_text())["hull_noisy"]
    m = json.loads((DATA / "combo" / "results" / f"{name}_{tag}.json").read_text())
    marks = [w for w, bad in (("O", m["volume_overlap"] < b["volume_overlap"] - 0.01), ("F", m["false_carve"] > b["false_carve"] + 0.03),
                              ("D95", m["to_truth_mm"]["p95"] > b["to_truth_mm"]["p95"] + 1), ("D99", m["to_truth_mm"]["p99"] > b["to_truth_mm"]["p99"] + 1)) if bad]
    for w in marks:
        count[w] = count.get(w, 0) + 1
    print(f"| {name.replace('__', ' ')} | {b['volume_overlap']:.3f}, {m['volume_overlap']:.3f} | {b['false_carve']:.3f}, {m['false_carve']:.3f} | "
          f"{b['to_truth_mm']['p95']:.2f}, {m['to_truth_mm']['p95']:.2f} | {b['to_truth_mm']['p99']:.2f}, {m['to_truth_mm']['p99']:.2f} | {' '.join(marks)} |")
print(f"\n{len(sys.argv) - 2} cases; marks: {count}")
