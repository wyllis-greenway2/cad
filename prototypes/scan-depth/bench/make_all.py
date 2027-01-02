"""Build bench cases.  usage: make_all.py [set=round2] [shapes=a,b] [looks=..] [captures=..] [views=24 | frames=72]
                                       [baseline=1] [redo=0] [table=1]

No arguments: the default set, every shape as textured + clean and as plain + phone, 72 frames each, with the
outline baseline (hull.npz, hull_noisy.npz, baseline.json) and a table of its scores in DATA/baseline_table.md.
With looks= or captures= given, every combination of what is named is built.
Cases that already exist are skipped unless redo=1. table=0 prints the table without writing the file.

set=round2: the second default set (28 cases): the four held-out shapes as textured + clean, faint + phone and
ceramic + phone; cup, block, pocket_box and relief_block as wood + phone, logo + phone, ceramic + phone and
ceramic + turntable. Its table goes to DATA/baseline_table_round2.md. shapes= narrows it.
frames=N is views=N/3 (three rings): frames=36 gives cases named ...__12, frames=24 gives ...__8.
"""
import json
import sys
import time

import baseline
import render
import shapes
from case import CASES, DATA
from score import row

DEFAULT = (("textured", "clean"), ("plain", "phone"))
HELDOUT = ("heldout_vase", "heldout_part", "heldout_tray", "heldout_figure")
ROUND2 = ([(s, l, c) for s in HELDOUT for l, c in (("textured", "clean"), ("faint", "phone"), ("ceramic", "phone"))]
          + [(s, l, c) for s in ("cup", "block", "pocket_box", "relief_block")
             for l, c in (("wood", "phone"), ("logo", "phone"), ("ceramic", "phone"), ("ceramic", "turntable"))])


def main(args):
    opt = dict(a.split("=") for a in args)
    round1 = [s for s in shapes.SHAPES if s not in HELDOUT]  # the first default set stays the ten shapes
    names = opt["shapes"].split(",") if "shapes" in opt else round1
    views = int(opt.get("views", 24))
    if "frames" in opt:
        assert int(opt["frames"]) % 3 == 0, "frames must be a multiple of 3 (three rings)"
        views = int(opt["frames"]) // 3
    if "looks" in opt or "captures" in opt:
        pairs = [(l, c) for l in opt.get("looks", "textured").split(",") for c in opt.get("captures", "clean").split(",")]
    else:
        pairs = DEFAULT
    todo = [(s, l, c) for s in names for l, c in pairs]
    table = "baseline_table.md"
    if opt.get("set") == "round2":
        todo = [(s, l, c) for s, l, c in ROUND2 if "shapes" not in opt or s in names]
        table = "baseline_table_round2.md"
    elif "set" in opt:
        sys.exit("unknown set: " + opt["set"])
    lines, model = [], None
    for shape, look, capture in todo:
        if model is not None and model.name != shape:
            model = None
        name = f"{shape}__{look}__{capture}" + ("" if views == 24 else f"__{views}")
        start = time.time()
        if opt.get("redo") == "1" or not (CASES / name / "meta.json").exists():
            model = model or render.Model(shape)
            render.make_case(shape, look, capture, views, model)
            print(f"  rendered in {time.time() - start:.0f} s", flush=True)
        if opt.get("baseline", "1") == "1":
            if opt.get("redo") == "1" or not (CASES / name / "baseline.json").exists():
                baseline.run(name)
            for file, s in json.loads((CASES / name / "baseline.json").read_text()).items():
                lines.append(f"| {name} | {file} | {row(s)} |")
    if lines:
        head = ("| case | run | volume overlap | cavity recall | false carve | extra | to truth mm (median / 95% / 99%) "
                "| from truth mm (median / 95% / 99%) |\n|---|---|---|---|---|---|---|---|\n")
        if opt.get("table", "1") == "1":
            (DATA / table).write_text(head + "\n".join(lines) + "\n")
        print(head + "\n".join(lines))


if __name__ == "__main__":
    main(sys.argv[1:])
