"""Build bench cases.  usage: make_all.py [shapes=a,b] [looks=..] [captures=..] [views=24] [baseline=1] [redo=0]

No arguments: the default set, every shape as textured + clean and as plain + phone, 72 frames each, with the
outline baseline (hull.npz, hull_noisy.npz, baseline.json) and a table of its scores in DATA/baseline_table.md.
With looks= or captures= given, every combination of what is named is built.
Cases that already exist are skipped unless redo=1.
"""
import sys
import time

import baseline
import render
import shapes
from case import CASES, DATA
from score import row

DEFAULT = (("textured", "clean"), ("plain", "phone"))


def main(args):
    opt = dict(a.split("=") for a in args)
    names = opt["shapes"].split(",") if "shapes" in opt else list(shapes.SHAPES)
    views = int(opt.get("views", 24))
    if "looks" in opt or "captures" in opt:
        pairs = [(l, c) for l in opt.get("looks", "textured").split(",") for c in opt.get("captures", "clean").split(",")]
    else:
        pairs = DEFAULT
    lines = []
    for shape in names:
        model = None
        for look, capture in pairs:
            name = f"{shape}__{look}__{capture}" + ("" if views == 24 else f"__{views}")
            start = time.time()
            if opt.get("redo") == "1" or not (CASES / name / "meta.json").exists():
                model = model or render.Model(shape)
                render.make_case(shape, look, capture, views, model)
                print(f"  rendered in {time.time() - start:.0f} s", flush=True)
            if opt.get("baseline", "1") == "1":
                if opt.get("redo") == "1" or not (CASES / name / "baseline.json").exists():
                    baseline.run(name)
                import json
                for file, s in json.loads((CASES / name / "baseline.json").read_text()).items():
                    lines.append(f"| {name} | {file} | {row(s)} |")
    if lines:
        head = ("| case | run | volume overlap | cavity recall | false carve | extra | to truth mm (median / 95% / 99%) "
                "| from truth mm (median / 95% / 99%) |\n|---|---|---|---|---|---|---|---|\n")
        (DATA / "baseline_table.md").write_text(head + "\n".join(lines) + "\n")
        print(head + "\n".join(lines))


if __name__ == "__main__":
    main(sys.argv[1:])
