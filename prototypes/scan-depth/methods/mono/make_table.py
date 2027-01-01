"""The results table from the saved scores.  usage: make_table.py [careful=1] [steady=drop]  (prints markdown)"""
import json
import sys
import mono

careful = "careful=1" in sys.argv
steady = "_drop" if "steady=drop" in sys.argv else ""
shapes = "block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump".split()
f = lambda s: (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | "
               f"{s['to_truth_mm']['median']:.2f} / {s['to_truth_mm']['p95']:.2f} | "
               f"{s['from_truth_mm']['median']:.2f} / {s['from_truth_mm']['p95']:.2f}")
print("| shape | capture | cameras | run | overlap | cavity recall | false carve | result to truth med / 95% | truth to result med / 95% |")
print("|---|---|---|---|---|---|---|---|---|")
for cap in ("textured__clean", "plain__phone"):
    for noisy in (False, True):
        for sh in shapes:
            name = f"{sh}__{cap}"
            c = mono.load_case(name)
            run = mono.hull_file(noisy)[:-4]
            base = json.loads((c.dir / "baseline.json").read_text())[run]
            cam = "noisy" if noisy else "true"
            print(f"| {sh} | {cap.replace('__', ' ')} | {cam} | {run} | {f(base)} |")
            for kind in ("", "_careful") if careful else ("",):
                p = mono.OUT / name / f"score_mono{'_noisy' if noisy else ''}{kind}{steady}.json"
                if p.exists():
                    print(f"| {sh} | {cap.replace('__', ' ')} | {cam} | **mono{kind}** | {f(json.loads(p.read_text()))} |")
                else:
                    print(f"| {sh} | {cap.replace('__', ' ')} | {cam} | mono{kind} | not run | | | | |")
