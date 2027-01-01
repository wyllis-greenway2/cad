"""Where the found cameras are against the true ones, seen from above.  usage: pictures_cams.py OUT.png TAG:CASE_FOLDER...

The found cameras are laid on the true ones by the similarity fit. Each true camera is a dot; a line runs from it
to the found camera with the error drawn 30 times larger. A cross marks a frame that was not placed.
"""
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

import align
from case import DATA, load_case

GROW = 30


def main(out, items):
    fig, ax = plt.subplots(1, len(items), figsize=(3.1 * len(items), 3.4), squeeze=False)
    for a, item in zip(ax[0], items):
        tag, folder = item.split(":")
        c = load_case(folder)
        r = np.load(DATA / "pagefree" / "runs" / tag / c.name / "sfm.npz")
        ok = r["ok"]
        true = align.centres(c.R, c.t)
        a.plot(true[~ok, 0], true[~ok, 1], "x", color="0.5", ms=5)
        if ok.sum() >= 8:
            R, t, _ = align.similarity(r["R"][ok], r["t"][ok], c.R[ok], c.t[ok])
            got = align.centres(R, t)
            err = np.linalg.norm(got - true[ok], axis=1)
            for p, q in zip(true[ok], got):
                a.plot([p[0], p[0] + GROW * (q[0] - p[0])], [p[1], p[1] + GROW * (q[1] - p[1])], "-", color="#c0392b", lw=1)
            a.plot(true[ok, 0], true[ok, 1], ".", color="#1f3a5f", ms=4)
            a.set_title(f"{tag}: {c.name}\n{ok.sum()} of {c.n} placed, median {np.median(err):.2f} mm, worst {err.max():.1f} mm", fontsize=7)
        else:
            a.set_title(f"{tag}: {c.name}\n{ok.sum()} of {c.n} placed", fontsize=7)
        a.plot(*c.meta["aim"][:2], "s", color="0.3", ms=6)
        a.set_aspect("equal"); a.invert_yaxis(); a.set_xticks([]); a.set_yticks([])
    fig.suptitle(f"Cameras from above: true (dots), error to the found camera drawn x{GROW} (red), not placed (x)", fontsize=8)
    fig.tight_layout()
    fig.savefig(out, dpi=80)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2:])
