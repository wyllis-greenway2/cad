"""Wild frames, put in on purpose, to see what catches them without truth.

usage: wild.py outline CASE_FOLDER      one camera moved sideways by 1 .. 391 mm: does the outline check see it?
       wild.py page CASE                three page cameras spoiled (turned half round, 30 mm off, 8 mm off):
                                        does the refinement see it, and where do those cameras end up?
"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
import checks  # noqa: E402
import measure  # noqa: E402
import refine  # noqa: E402
from case import load_case  # noqa: E402


def outline(folder):
    c = load_case(folder)
    z = np.load(c.dir / "hull_noisy.npz")
    axes = [z["x"], z["y"], z["z"]]
    base = checks.outline_fit(c, c.R_noisy, c.t_noisy, z["field"], axes, c.masks)
    print(f"{c.name}: outline overlap with no frame spoiled: median {np.median(base):.3f}, lowest {base.min():.3f}, "
          f"flagged {np.where(checks.wild(base))[0].tolist()}")
    print("| moved mm | " + " | ".join(f"frame {f}" for f in (5, 30, 60)) + " |")
    for d in (1, 2, 3, 4, 6, 8, 16, 391):
        cells = []
        for f in (5, 30, 60):
            t = c.t_noisy.copy()
            t[f] = t[f] + [d, 0, 0]  # the camera moves d mm along its own x: the picture slides sideways
            fit = base.copy()
            fit[f] = checks.outline_fit(c, c.R_noisy, t, z["field"], axes, c.masks, [f])[0]
            cells.append(f"{fit[f]:.3f} {'caught' if checks.wild(fit)[f] else 'missed'}")
        print(f"| {d} | " + " | ".join(cells) + " |")


def page(name):
    c = load_case(name)
    R, t = c.R_noisy.copy(), c.t_noisy.copy()
    F, mid = np.diag([-1.0, -1, 1]), np.array([210.0, 297, 0])
    t[10] = R[10] @ mid + t[10]  # the sheet taken the wrong way round
    R[10] = R[10] @ F
    t[33] = t[33] + [30, 0, 0]
    t[55] = t[55] + [8, 0, 0]
    before = measure.errors(c, R, t)
    out = refine.refine(c, R, t, work=refine.WORK / c.name / "wild", redo=True)
    after = measure.errors(c, out["R"], out["t"])
    print("| frame | spoiled how | page camera off mm / px | status after | page gap px | camera off after mm / px |")
    for f, how in ((10, "sheet the wrong way round"), (33, "30 mm sideways"), (55, "8 mm sideways")):
        print(f"| {f} | {how} | {before['pos'][f]:.1f} / {before['px'][f]:.1f} | {out['status'][f]} | "
              f"{out['page_gap_px'][f]:.1f} | {after['pos'][f]:.2f} / {after['px'][f]:.2f} |")
    rest = np.setdiff1d(np.arange(c.n), [10, 33, 55])
    print(f"other frames after: {measure.line({k: v[rest] for k, v in after.items()})}; "
          f"other frames not 'refined': {[(int(i), str(out['status'][i])) for i in rest if out['status'][i] != 'refined']}")
    print(f"largest page gap among the other frames: {out['page_gap_px'][rest].max():.1f} px")


if __name__ == "__main__":
    {"outline": outline, "page": page}[sys.argv[1]](sys.argv[2])
