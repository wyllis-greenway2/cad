"""Score a result mesh against a case's truth.  usage: score.py CASE MESH [OUT.json]

CASE is a case name or folder, MESH an .npz with verts and tris, or .stl/.ply, in world coordinates (page mm,
up is -z). Prints JSON and returns it from score(). All numbers: see ../BENCH.md.

- volume_overlap: shared volume over joined volume (1 is perfect), on the case's 1 mm score grid.
- cavity_recall: of the volume the true outlines cannot remove (inside the ideal outline hull, empty in truth),
  the share the result leaves empty. The plain outline carve scores near 0, a perfect result 1.
- false_carve: share of the truth's solid volume the result removed (0 is perfect).
- extra: volume the result adds, as a share of the truth's volume (0 is perfect).
- to_truth_mm: from points on the result's surface to the truth's surface (how wrong the result's surface is).
- from_truth_mm: from points on the truth's surface to the result's (what the result misses).
Inside is decided by counting ray crossings, so the result must be ONE closed surface: "closed" in the output
says whether every edge has two triangles. The four volume numbers are wrong for a mesh with holes (an 8 mm hole
moved overlap by 0.05 in checks/check_score.py) and for pieces that overlap or touch face to face (where two
pieces overlap the count is even, so the overlap reads as empty). The two distance numbers do not mind.
"""
import json
import sys

import numpy as np
import open3d as o3d

from case import load_case, load_mesh

THREADS = 2
SAMPLES = 60000


def scene(verts, tris):
    s = o3d.t.geometry.RaycastingScene(nthreads=THREADS)
    s.add_triangles(np.float32(verts), np.uint32(tris))
    return s


def on_surface(verts, tris, n, rng):
    a, b, c = (np.float64(verts)[tris[:, i]] for i in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    i = rng.choice(len(tris), n, p=area / area.sum())
    r, s = np.sqrt(rng.random(n))[:, None], rng.random(n)[:, None]
    return ((1 - r) * a[i] + r * (1 - s) * b[i] + r * s * c[i]).astype(np.float32)


def spread(d):
    return dict(median=round(float(np.median(d)), 3), p95=round(float(np.percentile(d, 95)), 3),
                p99=round(float(np.percentile(d, 99)), 3))


def closed(tris):
    """True when every edge is shared by exactly two triangles (no holes, no fins)."""
    e = np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), axis=1).astype(np.int64)
    _, count = np.unique(e[:, 0] * (int(e.max()) + 1) + e[:, 1], return_counts=True)
    return bool((count == 2).all())


def score(case, verts, tris):
    """case: a Case, a name or a folder. Returns a dict of plain numbers."""
    case = load_case(case) if isinstance(case, str) else case
    verts, tris = np.float64(verts), np.int64(tris)
    g = np.load(case.dir / "scoregrid.npz")
    truth, hull = g["truth"], g["hull"]
    axes, pad = [], []
    for k, a in enumerate((g["x"], g["y"], g["z"])):  # grow the grid (1 mm steps) to hold the whole result
        before = int(np.clip(np.ceil(a[0] - verts[:, k].min()), 0, 300))
        after = int(np.clip(np.ceil(verts[:, k].max() - a[-1]), 0, 300))
        axes.append(np.r_[a[0] - np.arange(before, 0, -1), a, a[-1] + np.arange(1, after + 1)])
        pad.append((before, after))
    truth, hull = np.pad(truth, pad), np.pad(hull, pad)
    mine = scene(verts, tris)
    got = np.empty(truth.shape, bool)
    for i, x in enumerate(axes[0]):  # slab by slab to save memory
        yy, zz = np.meshgrid(axes[1], axes[2], indexing="ij")
        pts = np.stack([np.full(yy.shape, x), yy, zz], -1).astype(np.float32)
        got[i] = mine.compute_occupancy(o3d.core.Tensor(pts), nthreads=THREADS, nsamples=3).numpy() > 0.5
    cavity = hull & ~truth
    t = case.truth
    theirs = scene(t["verts"], t["tris"])
    rng = np.random.default_rng(0)
    gap = lambda s, p: s.compute_distance(o3d.core.Tensor(p), nthreads=THREADS).numpy()
    return dict(
        case=case.name,
        volume_overlap=round(float((got & truth).sum() / max((got | truth).sum(), 1)), 4),
        cavity_recall=round(float((cavity & ~got).sum() / max(cavity.sum(), 1)), 4),
        false_carve=round(float((truth & ~got).sum() / truth.sum()), 4),
        extra=round(float((got & ~truth).sum() / truth.sum()), 4),
        to_truth_mm=spread(gap(theirs, on_surface(verts, tris, SAMPLES, rng))),
        from_truth_mm=spread(gap(mine, on_surface(t["verts"], t["tris"], SAMPLES, rng))),
        truth_volume_cm3=round(float(truth.sum()) / 1000, 2), result_volume_cm3=round(float(got.sum()) / 1000, 2),
        cavity_volume_cm3=round(float(cavity.sum()) / 1000, 2), closed=closed(tris))


def row(s):
    """One line of a results table."""
    a, b = s["to_truth_mm"], s["from_truth_mm"]
    return (f"{s['volume_overlap']:.3f} | {s['cavity_recall']:.2f} | {s['false_carve']:.3f} | {s['extra']:.3f} | "
            f"{a['median']:.2f} / {a['p95']:.2f} / {a['p99']:.2f} | {b['median']:.2f} / {b['p95']:.2f} / {b['p99']:.2f}")


if __name__ == "__main__":
    result = score(sys.argv[1], *load_mesh(sys.argv[2]))
    print(json.dumps(result, indent=1))
    if len(sys.argv) > 3:
        open(sys.argv[3], "w").write(json.dumps(result, indent=1))
