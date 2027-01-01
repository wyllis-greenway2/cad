"""Cross-sections: truth, the baseline (true cameras), ours.  usage: pictures.py OUT.png TITLE CASE_FOLDER:RESULT_FILE...

One row per case: the upright slice through the object's middle (y = the aim), solid in dark. Third and later
columns: the result files named (npz with field, x, y, z, as run_case.py saves them).
"""
import sys

sys.path.insert(0, "/home/user/cad/prototypes/scan-depth/bench")
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

from case import CASES, load_case


def slice_of(field, x, y, z, y0, xs, zs):
    """field > 0 on the slice y = y0, looked up at the nearest grid point; outside the grid is empty."""
    j = int(np.argmin(np.abs(y - y0)))
    ix = np.round((xs - x[0]) / (x[1] - x[0])).astype(int)
    iz = np.round((zs - z[0]) / (z[1] - z[0])).astype(int)
    okx, okz = (ix >= 0) & (ix < len(x)), (iz >= 0) & (iz < len(z))
    out = np.zeros((len(zs), len(xs)), bool)
    out[np.ix_(okz, okx)] = (field[ix[okx], j][:, iz[okz]] > 0).T
    return out


def main(out, title, items):
    rows = [i.split(":") for i in items]
    cols = max(len(r) for r in rows) + 1
    fig, ax = plt.subplots(len(rows), cols, figsize=(2.6 * cols, 2.0 * len(rows)), squeeze=False)
    for r, (folder, *files) in enumerate(rows):
        c = load_case(folder)
        t = c.truth
        y0 = c.meta["aim"][1]
        xs = np.arange(t["x"][0] - 10, t["x"][-1] + 10, 0.5)
        zs = np.arange(t["z"][0] - 15, 3, 0.5)
        h = np.load(CASES / f"{c.meta['shape']}__textured__clean" / "hull.npz")
        pics = [("truth", slice_of(t["sdf"], t["x"], t["y"], t["z"], y0, xs, zs)),
                ("outlines, true cameras", slice_of(h["field"], h["x"], h["y"], h["z"], y0, xs, zs))]
        for f in files:
            name, _, label = f.partition("=")
            g = np.load(c.dir / name)
            pics.append((label or name, slice_of(g["field"], g["x"], g["y"], g["z"], y0, xs, zs)))
        for k in range(cols):
            a = ax[r, k]
            a.set_xticks([]); a.set_yticks([])
            if k >= len(pics):
                a.axis("off"); continue
            label, im = pics[k]
            show = np.where(im, 0.25, 1.0)
            if k:  # where it differs from truth: red = added, blue = cut away
                rgb = np.dstack([show] * 3)
                rgb[im & ~pics[0][1]] = (0.9, 0.45, 0.4)
                rgb[~im & pics[0][1]] = (0.3, 0.5, 0.9)
                show = rgb
            a.imshow(show, cmap="gray", vmin=0, vmax=1, origin="upper")  # row 0 is the highest point: upright
            a.set_title(label, fontsize=7)
            if k == 0:
                a.set_ylabel(c.meta["shape"], fontsize=8)
    fig.suptitle(title + "   (grey solid, red added, blue cut away)", fontsize=8)
    fig.tight_layout()
    fig.savefig(out, dpi=80)


if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2], sys.argv[3:])
