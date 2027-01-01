"""Tables from DATA/shading/results.jsonl (made by run_all.py).  usage: table.py [selfshadow|relief|detect|shadow]"""
import json
import sys

import common as cm

rows = [json.loads(l) for l in (cm.OUT / "results.jsonl").read_text().splitlines()]
what = (sys.argv[1:] + ["relief"])[0]
order = {f"{s}__{l}": i for i, (l, s) in enumerate((l, s) for l in ("textured__clean", "plain__phone") for s in cm.SHAPES)}
rows = sorted((r for r in rows if r["what"] == what), key=lambda r: (r["setting"], order.get(r["case"], 99)))
if what in ("relief", "selfshadow", "flatten"):
    cell = lambda s: (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | "
                      f"{s['to_truth_mm']['median']:.2f} / {s['to_truth_mm']['p95']:.2f} | {s['from_truth_mm']['median']:.2f} / {s['from_truth_mm']['p95']:.2f}")
    print("| case | cameras | run | volume overlap | cavity recall | false carve | result to truth median / 95% | truth to result median / 95% |\n|---|---|---|---|---|---|---|---|")
    for r in rows:
        cams = "noisy" if r["setting"] == "fair" else "true"
        print(f"| {r['case']} | {cams} | outline | {cell(r['baseline'])} |")
        print(f"| | | {dict(selfshadow='shadow carve', flatten='flatten').get(what, what)} | {cell(r['score'])} |")
elif what == "detect":
    print("| case | cameras | corners wrong | AUC dark | AUC misfit | AUC spread | dark > 0.3: precision / recall | spread > 0.35 | either |\n|---|---|---|---|---|---|---|---|---|")
    for r in rows:
        cams = "noisy" if r["setting"] == "fair" else "true"
        print(f"| {r['case']} | {cams} | {100 * r['wrong']:.0f}% | {r['auc_dark']:.2f} | {r['auc_misfit']:.2f} | {r['auc_spread']:.2f} | "
              + " | ".join(f"{r[k][0]:.2f} / {r[k][1]:.2f}" for k in ("dark", "spread", "either")) + " |")
else:
    print("| case | cameras | light off, degrees | wrong volume removed (found light) | true solid cut | wrong volume removed (true light) |\n|---|---|---|---|---|---|")
    for r in rows:
        cams = "noisy" if r["setting"] == "fair" else "true"
        a, b = r["removed"]["found light"], r["removed"]["true light"]
        print(f"| {r['case']} | {cams} | {r['light_off_deg']:.1f} | {100 * a[0]:.2f}% | {100 * a[1]:.2f}% | {100 * b[0]:.2f}% |")
