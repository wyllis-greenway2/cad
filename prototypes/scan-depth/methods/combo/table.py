"""The per-shape table on the default 20 cases.  usage: table.py [TAG] [check=1]

Columns: outline carve (round 1's two, noisy cameras, and combo's own start hull), stereo alone and mono alone
(round 1's results with noisy cameras), combo. Cells: volume overlap / cavity recall / false carve / surface 95% mm
(result to truth). Round 1's scores are read from the files those tracks saved with bench/score.py; check=1 scores
their saved meshes again here and prints any cell that differs.
The bar: combo not more than 0.01 under the best outline carve, and not more than 0.02 under the better of stereo
and mono.
"""
import json
import sys

import lib

SHAPES = ["block", "cylinder", "cup", "mug", "bowl", "bracket", "plate_hole", "pocket_box", "relief_block", "lump"]
args = [a for a in sys.argv[1:] if "=" not in a]
tag = "_" + args[0] if args else ""
check = "check=1" in sys.argv
cell = lambda s: "not run" if s is None else (f"{s['volume_overlap']:.3f} / {s['cavity_recall']:.2f} / "
                                              f"{s['false_carve']:.3f} / {s['to_truth_mm']['p95']:.2f}")
load = lambda f: json.loads(f.read_text()) if f.exists() else None
print("| case | outline strict (round 1) | outline 8% (round 1) | combo's start hull | stereo alone | mono alone | combo | bar |")
print("|---|---|---|---|---|---|---|---|")
misses = []
for look in ("textured__clean", "plain__phone"):
    for shape in SHAPES:
        name = f"{shape}__{look}"
        src = lib.ROOT / "cases" / name
        base = load(src / "baseline.json") or {}
        stereo = load(src / "result_stereo_noisy.json")
        mono = load(lib.ROOT / "mono" / name / "score_mono_noisy_drop.json") or load(lib.ROOT / "mono" / name / "score_mono_noisy.json")
        mine = load(lib.ROOT / "combo" / "results" / f"{name}{tag}.json")
        if check:
            import numpy as np
            c = lib.case_mod.load_case(src)
            for what, old, file in (("strict", base.get("hull_noisy_strict"), "hull_noisy_strict.npz"), ("8%", base.get("hull_noisy"), "hull_noisy.npz"),
                                    ("stereo", stereo, "result_stereo_noisy.npz"),
                                    ("mono", mono, "result_mono_noisy_drop.npz" if (src / "result_mono_noisy_drop.npz").exists() else "result_mono_noisy.npz")):
                z = np.load(src / file)
                new = lib.score(c, z["verts"], z["tris"])
                same = old is not None and abs(new["volume_overlap"] - old["volume_overlap"]) < 0.002
                print(f"  check {name} {what}: {cell(new)} {'same' if same else 'DIFFERS from ' + cell(old)}", flush=True)
        word = ""
        if mine:
            outline = max(base["hull_noisy_strict"]["volume_overlap"], base["hull_noisy"]["volume_overlap"])
            best = max(stereo["volume_overlap"], mono["volume_overlap"])
            a, b = mine["volume_overlap"] - outline, mine["volume_overlap"] - best
            word = "ok" if a >= -0.01 and b >= -0.02 else f"MISS ({a:+.3f} to outline, {b:+.3f} to best)"
            if word != "ok":
                misses.append(name)
        print(f"| {shape} {look.replace('__', ' ')} | {cell(base.get('hull_noisy_strict'))} | {cell(base.get('hull_noisy'))} | "
              f"{cell(mine and mine.get('start_hull'))} | {cell(stereo)} | {cell(mono)} | {cell(mine)} | {word} |")
print("misses:", misses or "none")
