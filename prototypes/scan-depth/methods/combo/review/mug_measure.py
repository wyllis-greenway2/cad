"""Track mug's measures (methods/mug/measure.py, imported unchanged) on results in R2/results/mug_A|mug_B.

usage: mug_measure.py METHOD...    e.g. hull hull_strict stereo mono_careful_s1 combo combo_page
Section pictures of methods whose name starts with "combo" go to ../pictures/mug_sections_<method>.png (geometry only).
"""
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "mug"))
import numpy as np  # noqa: E402
import measure as M  # noqa: E402

f = lambda v: "  -  " if v is None or not np.isfinite(v) else f"{v:.2f}"
print("| method | half | volume cm3 | floor mm (top) | wall median (10% to 90%) mm | no wall | wall under 1 mm | outer skin inside 8% hull: median / 95% mm, share over 2 mm | handle hole mm2 |")
print("|---|---|---|---|---|---|---|---|---|")
for method in sys.argv[1:]:
    for half in "AB":
        n, _ = M.numbers(half, method)
        print(f"| {method} | {half} | {n['volume']:.0f} | {n['floor']:.0f} ({n['top']:.0f}) | {f(n.get('wall_median'))} ({f(n.get('wall_10'))} to {f(n.get('wall_90'))}) | "
              f"{f(n.get('wall_missing'))} | {f(n.get('wall_under_1mm'))} | {n['outside_median']:.2f} / {n['outside_95']:.2f}, {n['outside_over_2mm']:.3f} | {n['handle_hole_mm2']:.0f} |", flush=True)
print()
print("| method | solids A and B overlap | removed A / B cm3 | removed parts overlap | surface A to B mm, all: median / 95% | skin the hull had (share): median / 95% | new skin (share): median / 95% |")
print("|---|---|---|---|---|---|---|")
for method in sys.argv[1:]:
    h = M.halves(method)
    print(f"| {method} | {h['solid_overlap']:.3f} | {h['removed_A_cm3']:.0f} / {h['removed_B_cm3']:.0f} | {h['removed_overlap']:.3f} | {f(h['all_median'])} / {f(h['all_95'])} | "
          f"({h['old_skin_share']:.2f}) {f(h['old_skin_median'])} / {f(h['old_skin_95'])} | ({h['new_skin_share']:.2f}) {f(h['new_skin_median'])} / {f(h['new_skin_95'])} |", flush=True)
    if method.startswith("combo"):
        M.picture(method, HERE.parent / "pictures" / f"mug_sections_{method}.png")
