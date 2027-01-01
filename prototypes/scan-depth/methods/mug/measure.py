"""Judge a result on the real mug without truth: sections and numbers against the outline model, and half A against B.

usage: measure.py METHOD [METHOD...]        e.g. measure.py hull stereo mono mono_careful shadow
For each method and each half (R2/results/mug_A|mug_B/<method>.npz; "hull" is hull_noisy, "hull_strict" the strict one):
  floor      height above the page of the lowest empty cell on the mug's axis (= the top if the inside is not dug)
  wall       thickness of the first solid run outwards from the axis, over heights and directions away from the handle:
             median, spread (10% to 90%), share of places with no wall at all (a hole through the side)
  outside    how far the result's outer skin lies inside the outline model's (hull_noisy of that half)
  handle     area in mm2 of closed empty space in the cut through the handle, outside the body (0 = hole filled)
Then half A against half B: overlap of the two solids, overlap of what each REMOVED from its hull, and distance
between the two surfaces (median / 95%), split into skin the outline model already had (within 2 mm of it) and new skin.
Pictures (geometry only): pictures/sections_<method>.png
"""
import sys

import numpy as np
import open3d as o3d
from scipy import ndimage

import mugc

RES = mugc.R2 / "results"
AZ = np.radians(np.arange(0, 360, 5))
RS = np.arange(0, 75, 0.25)


def load(half, method):
    if method.startswith("hull"):
        return mugc.load_field(mugc.CASES / f"mug_{half}{mugc.SUFFIX}" / ("hull_noisy_strict.npz" if "strict" in method else "hull_noisy.npz"))
    return mugc.load_field(RES / f"mug_{half}{mugc.SUFFIX}" / f"{method}.npz")


def sample(field, axes, pts):
    idx = [(pts[..., k] - axes[k][0]) / (axes[k][1] - axes[k][0]) for k in range(3)]
    return ndimage.map_coordinates(field, idx, order=1, mode="constant", cval=-5.0)


def frame_of(field, axes):
    """The mug's axis (x, y), top height, and the handle's direction, from the outline model."""
    occ = field > 0
    top = -axes[2][np.nonzero(occ.any((0, 1)))[0].min()]
    k = np.argmin(np.abs(axes[2] + 0.5 * top))
    inside = ndimage.distance_transform_edt(occ[:, :, k])
    i, j = np.unravel_index(inside.argmax(), inside.shape)
    centre = np.array([axes[0][i], axes[1][j]])
    gx, gy = np.meshgrid(axes[0], axes[1], indexing="ij")
    far = occ.any(2) & (np.hypot(gx - centre[0], gy - centre[1]) > inside.max() + 6)
    handle = np.arctan2((gy[far] - centre[1]).mean(), (gx[far] - centre[0]).mean()) if far.sum() > 20 else 0.0
    return centre, float(top), float(handle), float(inside.max())


def polar(field, axes, centre, heights):
    """field sampled at [height, direction, radius]."""
    h, a, r = np.meshgrid(heights, AZ, RS, indexing="ij")
    pts = np.stack([centre[0] + r * np.cos(a), centre[1] + r * np.sin(a), -h], -1)
    return sample(field, axes, pts)


def numbers(half, method):
    hf, haxes, _, _ = load(half, "hull")
    centre, top, handle, radius = frame_of(hf, haxes)
    field, axes, verts, tris = load(half, method)
    heights = np.arange(1.0, top + 2, 1.0)
    P, PH = polar(field, axes, centre, heights) > 0, polar(hf, haxes, centre, heights) > 0
    column = P[:, :, 0].mean(1) > 0.5  # solid on the axis, per height
    empty = np.nonzero(~column)[0]
    floor = float(heights[empty[0]]) if len(empty) else top
    away = np.abs(np.angle(np.exp(1j * (AZ - handle)))) > np.radians(40)
    rows = (heights > floor + 8) & (heights < top - 8)
    first = P.argmax(2)  # first solid cell outwards
    none = ~P.any(2)
    run_end = np.array([[first[i, j] + np.argmin(P[i, j, first[i, j]:]) for j in range(len(AZ))] for i in range(len(heights))])
    thick = (run_end - first) * 0.25
    outer = lambda Q: np.where(Q.any(2), Q.shape[2] - 1 - Q[:, :, ::-1].argmax(2), 0) * 0.25
    sel = np.outer(rows, away)
    dug = sel & ~P[:, :, 0][:, :1].repeat(len(AZ), 1) if len(empty) else np.zeros_like(sel)
    out = dict(floor=floor, top=top, radius=radius, volume=float((field > 0).sum() / 1000))
    if dug.any():
        t = thick[dug & ~none]
        out.update(wall_median=float(np.median(t)) if len(t) else np.nan, wall_10=float(np.percentile(t, 10)) if len(t) else np.nan,
                   wall_90=float(np.percentile(t, 90)) if len(t) else np.nan, wall_missing=float((none & dug).sum() / dug.sum()),
                   wall_under_1mm=float(((thick < 1.0) & dug).sum() / dug.sum()))
    body = np.outer((heights > 5) & (heights < top - 8), away)
    gap = (outer(PH) - outer(P))[body]
    out.update(outside_median=float(np.median(gap)), outside_95=float(np.percentile(gap, 95)), outside_over_2mm=float((gap > 2).mean()))
    # the cut through the handle: closed empty space outside the body
    r, h = np.meshgrid(np.arange(0, 80, 0.5), np.arange(0.5, top + 6, 0.5))
    cut = sample(field, axes, np.stack([centre[0] + r * np.cos(handle), centre[1] + r * np.sin(handle), -h], -1)) > 0
    lab, n = ndimage.label(~cut)
    edge = np.unique(np.r_[lab[0], lab[-1], lab[:, 0], lab[:, -1]])
    closed = ~cut & ~np.isin(lab, edge) & (r > radius + 1)
    out["handle_hole_mm2"] = float(closed.sum() * 0.25)
    return out, (centre, top, handle)


def on_grid(field, axes, to_axes):
    pts = np.stack(np.meshgrid(*to_axes, indexing="ij"), -1)
    return sample(field, axes, pts)


def halves(method):
    """A against B."""
    fa, axa, va, ta = load("A", method)
    fb, axb, vb, tb = load("B", method)
    ha, hb = load("A", "hull"), load("B", "hull")
    A, B = fa > 0, on_grid(fb, axb, axa) > 0
    HA, HB = ha[0] > 0, on_grid(hb[0], hb[1], axa) > 0
    ra, rb = HA & ~A, HB & ~B
    out = dict(solid_overlap=float((A & B).sum() / max((A | B).sum(), 1)), removed_A_cm3=float(ra.sum() / 1000),
               removed_B_cm3=float(rb.sum() / 1000), removed_overlap=float((ra & rb).sum() / max((ra | rb).sum(), 1)))
    scene = lambda v, t: (lambda s: (s.add_triangles(np.float32(v), np.uint32(t)), s)[1])(o3d.t.geometry.RaycastingScene(nthreads=2))
    dist = lambda s, p: s.compute_distance(o3d.core.Tensor(np.float32(p)), nthreads=2).numpy()
    d, old = [], []
    for (v, other, hull) in ((va, (vb, tb), ha), (vb, (va, ta), hb)):
        d.append(dist(scene(*other), v))
        old.append(dist(scene(hull[2], hull[3]), v) < 2.0)
    d, old = np.concatenate(d), np.concatenate(old)
    for key, m in (("all", np.ones(len(d), bool)), ("old_skin", old), ("new_skin", ~old)):
        out[f"{key}_share"] = float(m.mean())
        out[f"{key}_median"], out[f"{key}_95"] = (float(np.median(d[m])), float(np.percentile(d[m], 95))) if m.any() else (np.nan, np.nan)
    return out


def picture(method, file):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    fig, ax = plt.subplots(2, 5, figsize=(16, 6.6), dpi=60)
    for row, half in enumerate("AB"):
        hf, haxes, _, _ = load(half, "hull")
        centre, top, handle, radius = frame_of(hf, haxes)
        field, axes, _, _ = load(half, method)
        s, h = np.meshgrid(np.arange(-70, 70.1, 0.5), np.arange(0, top + 6, 0.5))
        cuts = [(f"{half}: upright cut through the handle", handle), (f"{half}: upright cut across it", handle + np.pi / 2)]
        for k, (title, a) in enumerate(cuts):
            pts = np.stack([centre[0] + s * np.cos(a), centre[1] + s * np.sin(a), -h], -1)
            ax[row, k].contourf(s, h, sample(field, axes, pts), [0, 99], colors=["0.35"])
            ax[row, k].contour(s, h, sample(hf, haxes, pts), [0], colors="r", linewidths=1)
            ax[row, k].set_title(title, fontsize=9)
        x, y = np.meshgrid(np.arange(-70, 70.1, 0.5), np.arange(-60, 60.1, 0.5))
        for k, frac in enumerate((0.2, 0.5, 0.8)):
            pts = np.stack([centre[0] + x, centre[1] + y, np.full(x.shape, -frac * top)], -1)
            ax[row, 2 + k].contourf(x, y, sample(field, axes, pts), [0, 99], colors=["0.35"])
            ax[row, 2 + k].contour(x, y, sample(hf, haxes, pts), [0], colors="r", linewidths=1)
            ax[row, 2 + k].set_title(f"{half}: level cut {frac * top:.0f} mm above the page", fontsize=9)
        for a in ax[row]:
            a.set_aspect("equal")
            a.tick_params(labelsize=7)
    fig.suptitle(f"real mug, {method}: grey = result, red = outline model (hull, 8%) of the same half. mm.", fontsize=10)
    fig.tight_layout()
    fig.savefig(file)
    plt.close(fig)


if __name__ == "__main__":
    f = lambda v: "  -  " if v is None or not np.isfinite(v) else f"{v:.2f}"
    print("| method | half | volume cm3 | floor mm (top) | wall median (10% to 90%) mm | no wall | wall under 1 mm | outer skin inside hull: median / 95% mm, share over 2 mm | handle hole mm2 |")
    print("|---|---|---|---|---|---|---|---|---|")
    for method in sys.argv[1:]:
        for half in "AB":
            n, _ = numbers(half, method)
            print(f"| {method} | {half} | {n['volume']:.0f} | {n['floor']:.0f} ({n['top']:.0f}) | {f(n.get('wall_median'))} ({f(n.get('wall_10'))} to {f(n.get('wall_90'))}) | "
                  f"{f(n.get('wall_missing'))} | {f(n.get('wall_under_1mm'))} | {n['outside_median']:.2f} / {n['outside_95']:.2f}, {n['outside_over_2mm']:.3f} | {n['handle_hole_mm2']:.0f} |", flush=True)
    print()
    print("| method | solids A and B overlap | removed A / B cm3 | removed parts overlap | surface A to B mm, all: median / 95% | skin the hull had (share): median / 95% | new skin (share): median / 95% |")
    print("|---|---|---|---|---|---|---|")
    for method in sys.argv[1:]:
        h = halves(method)
        print(f"| {method} | {h['solid_overlap']:.3f} | {h['removed_A_cm3']:.0f} / {h['removed_B_cm3']:.0f} | {h['removed_overlap']:.3f} | {f(h['all_median'])} / {f(h['all_95'])} | "
              f"({h['old_skin_share']:.2f}) {f(h['old_skin_median'])} / {f(h['old_skin_95'])} | ({h['new_skin_share']:.2f}) {f(h['new_skin_median'])} / {f(h['new_skin_95'])} |", flush=True)
        if method != "hull":
            picture(method, mugc.HERE / "pictures" / f"sections_{method}{mugc.SUFFIX}.png")
