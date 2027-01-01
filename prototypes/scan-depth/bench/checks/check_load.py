"""Every default case loads through case.py and its files have the shapes and types BENCH.md promises.
usage: check_load.py"""
import numpy as np

from common import all_cases, load_case

SHAPES = "block cylinder cup mug bowl bracket plate_hole pocket_box relief_block lump".split()
want = sorted(f"{s}__{lc}" for s in SHAPES for lc in ("textured__clean", "plain__phone"))
have = all_cases()
print("default set complete:", set(want) <= set(have), "missing:", sorted(set(want) - set(have)))
bad = 0
for name in want:
    c = load_case(name)
    notes = []
    n = c.n
    if n != 72 or c.meta["frames"] != 72: notes.append(f"n={n}")
    if len(list((c.dir / "frames").glob("*.jpg"))) != n: notes.append("frame count")
    for i in (0, n - 1):
        im = c.frame(i)
        if im is None or im.shape != (1280, 720, 3): notes.append(f"frame {i} shape")
    if c.K.shape != (3, 3) or c.dist.shape != (5,) or c.R.shape != (n, 3, 3) or c.t.shape != (n, 3): notes.append("cams shape")
    if c.R_noisy.shape != (n, 3, 3) or c.t_noisy.shape != (n, 3): notes.append("noisy shape")
    for R in (c.R, c.R_noisy):
        if not np.allclose(np.linalg.det(R), 1, atol=1e-6) or not np.allclose(R @ R.transpose(0, 2, 1), np.eye(3), atol=1e-6):
            notes.append("R not a rotation")
    if "clean" in name and np.any(c.dist != 0): notes.append("clean has lens")
    if "phone" in name and not np.allclose(c.dist, [0.06, -0.12, 0, 0, 0]): notes.append("phone lens")
    m, d = c.masks, c.depth
    if m.shape != (n, 1280, 720) or m.dtype != bool: notes.append("masks")
    if d.shape != (n, 1280, 720) or d.dtype != np.float32: notes.append("depth")
    if not np.array_equal(np.isfinite(d), m): notes.append("depth finite != mask")
    edge = m[:, 0].any() or m[:, -1].any() or m[:, :, 0].any() or m[:, :, -1].any()
    if edge: notes.append("object touches the frame edge")
    area = m.reshape(n, -1).sum(1)
    t = c.truth
    if t["sdf"].shape != (len(t["x"]), len(t["y"]), len(t["z"])): notes.append("sdf shape")
    if t["tris"].max() >= len(t["verts"]) or len(t["normals"]) != len(t["verts"]): notes.append("mesh")
    heights = -np.array([c.centre(i)[2] for i in range(n)])
    for f in ("scoregrid.npz", "hull.npz", "hull_noisy.npz", "hull_noisy_strict.npz", "baseline.json"):
        if not (c.dir / f).exists(): notes.append("no " + f)
    if "phone" in name and not ((c.dir / "empty.mp4").exists() and (c.dir / "object.mp4").exists()): notes.append("no mp4")
    bad += bool(notes)
    print(f"{name:32} frames {n} mask px {area.min()}..{area.max()} depth {np.nanmin(d):.0f}..{np.nanmax(d):.0f} mm"
          f" camera height {heights.min():.0f}..{heights.max():.0f} mm  {'PROBLEMS: ' + ', '.join(notes) if notes else 'ok'}", flush=True)
    c._cache.clear()
print("cases with problems:", bad)
