"""score.py against meshes whose right score is known beforehand.  usage: check_score.py [quick]

Meshes are made here from the shape formulas on grids that differ from the truth's (other step, other offset).
"""
import sys

import numpy as np
import open3d as o3d
from skimage import measure

from common import load_case
import shapes
from score import score


def mesh(f, step, lo, hi, offset=0.13):
    axes = [np.arange(lo[k] + offset, hi[k], step) for k in range(3)]
    field = shapes.sample(f, axes)
    v, t, _, _ = measure.marching_cubes(field, 0.0)
    return v * step + [a[0] for a in axes], t


def show(label, s, expect):
    a, b = s["to_truth_mm"], s["from_truth_mm"]
    print(f"{label:46} overlap {s['volume_overlap']:.3f} cavity recall {s['cavity_recall']:.3f} false carve {s['false_carve']:.4f}"
          f" extra {s['extra']:.3f} | to truth {a['median']:.2f}/{a['p95']:.2f}/{a['p99']:.2f}"
          f" from truth {b['median']:.2f}/{b['p95']:.2f}/{b['p99']:.2f} | expect: {expect}", flush=True)


quick = "quick" in sys.argv
cup = load_case("cup__textured__clean")
t = cup.truth
V, T, N = t["verts"].astype(np.float64), t["tris"], t["normals"].astype(np.float64)
lo, hi = V.min(0) - 8, V.max(0) + 8
g = np.load(cup.dir / "scoregrid.npz")
solid, hollow = np.pi * 38 ** 2 * 90 / 1000, np.pi * 34 ** 2 * 84 / 1000
print(f"cup volume on the score grid {g['truth'].sum() / 1000:.2f} cm3, by formula {solid - hollow:.2f}; hull is a superset of truth:"
      f" {bool((g['hull'] | ~g['truth']).all())}; cavity volume {(g['hull'] & ~g['truth']).sum() / 1000:.1f} cm3 (the hollow alone is {hollow:.1f})")

show("cup truth", score(cup, V, T), "1, 1, 0, 0, all distances 0")
show("cup truth, triangles turned round", score(cup, V, T[:, ::-1]), "the same")
show("cup truth moved 1 mm along x", score(cup, V + [1, 0, 0], T), "distances: p99 about 1, median well under 1")
show("cup truth moved 1 mm up", score(cup, V + [0, 0, -1], T), "flat faces 1 mm off, walls 0")
show("cup truth grown 1 mm along its normals", score(cup, V + N, T), "distances about 1 everywhere")
show("cup truth grown 3 mm along its normals", score(cup, V + 3 * N, T), "distances about 3 (walls 4 mm: inside closes up at the floor corner)")
f = shapes.SHAPES["cup"]
show("solid cup (no hollow), 0.7 mm grid", score(cup, *mesh(lambda p: shapes.rod(p, (0, 0), 38, 0, 90), 0.7, lo, hi)),
     f"overlap {(solid - hollow) / solid:.3f}, cavity recall near 0, extra {hollow / (solid - hollow):.3f}")
drill = lambda p: shapes.cut(f(p), shapes.lying_rod(p, 0, 0, 45, 6, 30, 45))
show("cup with a 12 mm hole through its wall", score(cup, *mesh(drill, 0.4, lo, hi)),
     f"false carve about {np.pi * 36 * 4 / 1000 / (solid - hollow):.4f}, cavity recall 1")
deep = lambda p: shapes.cut(f(p), shapes.rod(p, (0, 0), 34, 3, 91))
show("cup with its floor 3 mm too thin", score(cup, *mesh(deep, 0.4, lo, hi)),
     f"false carve {np.pi * 34 ** 2 * 3 / 1000 / (solid - hollow):.4f}, from truth p99 3")
for step in (0.3, 0.4, 0.7, 1.0, 1.5) if not quick else (0.4, 1.0):
    show(f"cup formula meshed at {step} mm", score(cup, *mesh(f, step, lo, hi)), "overlap near 1 whatever the step")
m = o3d.geometry.TriangleMesh(o3d.utility.Vector3dVector(V), o3d.utility.Vector3iVector(T))
for share in (0.25, 0.05):
    small = m.simplify_quadric_decimation(int(len(T) * share))
    show(f"cup truth thinned to {share:.0%} of its triangles", score(cup, np.asarray(small.vertices), np.asarray(small.triangles)),
         "overlap near 1")
# two closed meshes overlapping: the same mesh twice, the second moved 10 mm
two_v, two_t = np.r_[V, V + [10, 0, 0]], np.r_[T, T + len(V)]
show("two cups overlapping (one mesh file)", score(cup, two_v, two_t), "known to score wrong (the shared part reads as empty), see BENCH.md")
BOX = np.array([[0, 1, 2], [0, 2, 3], [4, 6, 5], [4, 7, 6], [0, 4, 5], [0, 5, 1], [1, 5, 6], [1, 6, 2], [2, 6, 7], [2, 7, 3], [3, 7, 4], [3, 4, 0]])
for z0, note in ((1.0, "right"), (0.0, "its top ON the cup's underside: known to score wrong, see BENCH.md")):
    slab = np.float64([[x, y, z] for z in (z0, z0 + 5) for x, y in ((60, 100), (150, 100), (150, 190), (60, 190))])
    show(f"cup truth plus a 5 mm slab, {z0:.0f} mm under the page", score(cup, np.r_[V, slab], np.r_[T, BOX + len(V)]),
         f"extra {90 * 90 * 5 / 1000 / (solid - hollow):.3f}, false carve 0 ({note})")

if not quick:
    for name in ("lump__textured__clean", "pocket_box__textured__clean", "plate_hole__textured__clean"):
        c = load_case(name)
        t = c.truth
        V, T, N = t["verts"].astype(np.float64), t["tris"], t["normals"].astype(np.float64)
        f = shapes.SHAPES[c.meta["shape"]]
        lo, hi = V.min(0) - 8, V.max(0) + 8
        show(f"{c.meta['shape']} truth", score(c, V, T), "perfect")
        show(f"{c.meta['shape']} truth grown 1 mm", score(c, V + N, T), "distances about 1")
        for step in (0.4, 1.0):
            show(f"{c.meta['shape']} formula meshed at {step} mm", score(c, *mesh(f, step, lo, hi)), "overlap near 1")
        h = np.load(c.dir / "hull.npz")
        show(f"{c.meta['shape']} ideal outline hull (hull.npz)", score(c, h["verts"], h["tris"]), "cavity recall near 0, false carve near 0")
