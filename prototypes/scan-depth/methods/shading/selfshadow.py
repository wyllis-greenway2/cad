"""Carving with the object's own shadows (after Savarese and others, "shadow carving").

usage: selfshadow.py CASE [run=hull_noisy_strict] [cams=noisy] [key=value...]

The outline model is an outer bound: the true object lies inside it. Take a pixel that is DARK (no lamp light
reaches what it shows). Walk along its line of sight through the model. A cell that the lamp can reach, judged on
the model itself, cannot be the surface that pixel shows: it would be lit. So it is empty. Keep removing cells
along the line until one that the model itself shadows. Removing cells lets the lamp reach more cells, so repeat.
This digs hollows down to the surface swept by the lamp's rays past the rim: everything above it is proven empty
(if "dark" was right).

Needs: the lamp's direction (from the shadow on the page, shadow.py) and a brightness below which a pixel counts
as unlit (from the model's faces that look away from the lamp).
Guards: where a line of sight enters the model, the model's skin must face the lamp (n . L > 0.3, so faces lit at
a glancing angle or looking away are left alone); further in, only the lamp's ray from the cell decides;
a line of sight that would be carved right through is left alone; a cell needs 2 views to be removed, and more
views than see it as the first thing on the line of a clearly lit pixel; cells within 3 mm of the model's skin
that does not face the lamp are never removed; only pixels 2 px inside the model's outline count.
"""
import json
import sys
import time

import cv2
import numpy as np
import open3d as o3d
from scipy import ndimage
from skimage import measure

import common as cm
import relief
import shadow

P = dict(facing=0.3,    # a line of sight may start carving only where the model's skin has n . L above this
         shell=3.0,     # mm: cells this close to skin that does not face the lamp are never removed
         near=1.5,      # mm: the model's own skin within this distance of a cell does not count as shade
         margin=0.15,   # a pixel is dark below  unlit level + margin * lamp strength
         views=2,       # views that must agree before a cell goes
         veto=0.0,      # >0: they must also outnumber, by this factor, the views that see the cell first and lit
         step=2,        # use every step-th frame
         rounds=80,
         blur=1.5,      # px, frames are blurred by this before they are judged
         inset=2)       # px inside the model's outline


def mesh_of_cells(occ, axes):
    """Surface of a block model (cells True/False), world mm."""
    v, t, _, _ = measure.marching_cubes(np.pad(occ, 1).astype(np.float32), 0.5)
    return (v - 1) * (axes[0][1] - axes[0][0]) + [a[0] for a in axes], t.astype(np.int64)


def lamp_reaches(occ, dirs, near):
    """Per cell of the model: True when every lamp ray from it is free, but for the model's skin close by.

    For each ray direction the block model is turned so that the direction runs along one axis; "anything between
    me and the lamp" is then a running OR along that axis. `near` is in cells.
    """
    idx = np.argwhere(occ)
    centre = (np.array(occ.shape) - 1) / 2
    m = int(np.ceil(np.linalg.norm(occ.shape))) + 2
    mid = np.full(3, (m - 1) / 2)
    free = np.ones(len(idx), bool)
    solid = occ.astype(np.float32)
    for d in dirs:
        a = np.cross(d, [0, 0, 1.0])
        a /= np.linalg.norm(a)
        Q = np.stack([a, np.cross(d, a), d])  # rows: the turned grid's axes; the last one points at the lamp
        turned = ndimage.affine_transform(solid, Q.T, offset=centre - Q.T @ mid, output_shape=(m, m, m), order=1) > 0.3
        behind = np.flip(np.logical_or.accumulate(np.flip(turned, 2), 2), 2)  # this cell or any nearer the lamp
        at = np.round((idx[free] - centre) @ Q.T + mid).astype(int)
        at[:, 2] = np.minimum(at[:, 2] + int(np.ceil(near)), m - 1)
        free[free] = ~behind[at[:, 0], at[:, 1], at[:, 2]]
    lit = np.zeros(occ.shape, bool)
    lit[tuple(idx[free].T)] = True
    return lit


def dark_level(case, verts, tris, L, noisy, margin):
    """Brightness below which a pixel counts as unlit: the model's faces that look away from the lamp, plus a margin."""
    normals, tris = cm.normals_of(verts, tris)
    S = relief.smoother(len(verts), relief.edges_of(tris))
    n0 = relief.smooth(S, normals, 4)
    n0 /= np.linalg.norm(n0, axis=1, keepdims=True)
    light, _ = cm.gather(case, verts, n0, cm.scene_of(verts, tris), noisy, range(0, case.n, 3), blur=1.5)
    bright, seen = cm.middle(light)
    ok = seen >= 3
    _, (a0, a1, b) = relief.explain(np.where(ok, bright, np.nan), n0, L)
    away = ok & (n0 @ L < -0.2) & (n0[:, 2] > -0.5)  # side faces that look away from the lamp
    unlit = float(np.median(bright[away])) if away.sum() > 50 else float(a0)
    return unlit + margin * b, unlit, b


def sight_lines(case, occ, axes, i, dark, noisy, inset, stride=1):
    """Cells of the model along the lines of sight of view i's pixels marked in `dark`, in order from the camera.

    Returns cell (flat index into occ), pos (order along its line) and first (where each line starts in those lists).
    """
    step_mm = float(axes[0][1] - axes[0][0])
    origin = np.array([a[0] for a in axes])
    v, t = mesh_of_cells(occ, axes)
    xy, _ = case.project(v, i, noisy)
    lo = np.clip(np.floor(xy.min(0)).astype(int) - 2, 0, [case.width - 1, case.height - 1])
    hi = np.clip(np.ceil(xy.max(0)).astype(int) + 3, 1, [case.width, case.height])
    gx, gy = np.meshgrid(np.arange(lo[0], hi[0]), np.arange(lo[1], hi[1]))
    C, d = case.rays(i, np.stack([gx, gy], -1).reshape(-1, 2), noisy)
    d = d / np.linalg.norm(d, axis=1, keepdims=True)
    rays = np.concatenate([np.broadcast_to(C, d.shape), d], 1).astype(np.float32)
    far = cm.scene_of(v, t).cast_rays(o3d.core.Tensor(rays), nthreads=cm.THREADS)["t_hit"].numpy().reshape(gx.shape)
    use = np.isfinite(far)
    if inset >= 1:
        use = ndimage.binary_erosion(use, iterations=int(inset))
    use &= dark[lo[1]:hi[1], lo[0]:hi[0]]
    if stride > 1:
        use &= (gx % stride == 0) & (gy % stride == 0)
    if not use.any():
        return None
    d, far = d.reshape(gx.shape + (3,))[use], far[use]
    reach = np.arange(0.5, 1.8 * max(np.ptp(a) for a in axes), step_mm)
    cells, poss, firsts, count = [], [], [], 0
    for k in range(0, len(d), 4000):  # in parts, to save memory
        pts = C + (far[k:k + 4000, None] + reach[None, :])[..., None] * d[k:k + 4000, None, :]
        idx = np.round((pts - origin) / step_mm).astype(int)
        good = ((idx >= 0) & (idx < occ.shape)).all(-1)
        idx = np.where(good[..., None], idx, 0)
        good &= occ[idx[..., 0], idx[..., 1], idx[..., 2]]
        flat = np.ravel_multi_index((idx[..., 0], idx[..., 1], idx[..., 2]), occ.shape)
        n = good.sum(1)
        keep = n > 0
        cells.append(flat[good].astype(np.int32))
        poss.append(np.broadcast_to(np.arange(len(reach), dtype=np.int16), good.shape)[good])
        firsts.append(count + np.r_[0, np.cumsum(n[keep])[:-1]])
        count += int(n.sum())
    return np.concatenate(cells), np.concatenate(poss), np.concatenate(firsts).astype(np.int64)


def carve(case, field, axes, L, noisy, p=P, log=print):
    """Returns the cells left (bool grid), the cells removed, and the dark level used."""
    start = time.time()
    occ = field > 0
    first = occ.copy()
    step_mm = float(axes[0][1] - axes[0][0])
    v, t = mesh_of_cells(occ, axes)
    level, unlit, lamp = dark_level(case, v, t, L, noisy, p["margin"])
    lines, bright_lines = [], []
    for i in range(0, case.n, int(p["step"])):
        im = cm.linear_frame(case, i, p["blur"]).mean(2)
        got = sight_lines(case, occ, axes, i, im < level, noisy, p["inset"])
        if got is not None:
            lines.append(got)
        if p["veto"] > 0:  # pixels clearly lit, every second one each way
            got = sight_lines(case, occ, axes, i, im > unlit + 2 * p["margin"] * lamp, noisy, 0, 2)
            if got is not None:
                bright_lines.append(got)
    log(f"  dark below {level:.3f} (unlit faces {unlit:.3f}, lamp {lamp:.3f}); {len(lines)} views have dark pixels, {sum(len(c) for c, _, _ in lines) / 1e6:.1f} million samples, {time.time() - start:.0f} s", flush=True)
    flat = occ.reshape(-1)  # a view of occ: changes show in both
    # Outlines are good at the model's sides. Cells within `shell` mm of skin that does not face the lamp are
    # kept whatever the shadows say: without this a wall that the outline carve cut a little too low is eaten
    # from its top down (the pixel shows the wall's dark side, the model's top there is lit, and so on down).
    soft = ndimage.gaussian_filter(occ.astype(np.float32), 1.5)
    slope = np.stack(np.gradient(soft), -1)
    size = np.linalg.norm(slope, axis=-1)
    away_skin = occ & ~ndimage.binary_erosion(occ) & (-(slope @ L) / (size + 1e-6) < p["facing"])
    safe = (ndimage.distance_transform_edt(~away_skin) * step_mm <= p["shell"]).reshape(-1) if p["shell"] > 0 else np.zeros(flat.shape, bool)
    total = 0
    for turn in range(int(p["rounds"])):
        lit = lamp_reaches(occ, [L], p["near"] / step_mm).reshape(-1)  # the lamp's ray from the cell is free
        # the model's skin faces the lamp there (its normal from the slope of the blurred block model):
        soft = ndimage.gaussian_filter(occ.astype(np.float32), 1.5)
        slope = np.stack(np.gradient(soft), -1)
        facing = -(slope @ L) / (np.linalg.norm(slope, axis=-1) + 1e-6)
        wide = lit & (facing.reshape(-1) > p["facing"])
        votes = np.zeros(flat.shape, np.uint8)
        for cell, pos, firsts in lines:
            o = flat[cell]
            size = np.diff(np.r_[firsts, len(cell)])
            stop = o & ~lit[cell]  # a cell the model itself shades: the line of sight may end here
            first_stop = np.repeat(np.minimum.reduceat(np.where(stop, pos, 32000), firsts), size)
            # the first cell still there on the line (the model's skin) must face the lamp: this keeps faces that
            # the lamp only grazes, and faces that look away from it next to a lit edge, from being eaten
            first_cell = np.repeat(np.minimum.reduceat(np.where(o, pos, 32000), firsts), size)
            skin_ok = np.repeat(np.logical_or.reduceat(o & (pos == first_cell) & wide[cell], firsts), size)
            go = o & (pos < first_stop) & (first_stop < 32000) & skin_ok  # lines that would go right through are left alone
            mine = np.zeros(flat.shape, bool)
            mine[cell[go]] = True
            votes += mine
        # A cell that is the first thing on the line of a clearly lit pixel may be the lit surface that pixel
        # shows. It goes only if more views want it gone than see it like that. Without this, one wrongly removed
        # cell on a wall lets the lamp in (on the model), and the dark pixels beside it dig a tunnel.
        seen_lit = np.zeros(flat.shape, np.uint8)
        for cell, pos, firsts in bright_lines:
            o = flat[cell]
            first_cell = np.minimum.reduceat(np.where(o, pos, 32000), firsts)
            size = np.diff(np.r_[firsts, len(cell)])
            mine = np.zeros(flat.shape, bool)
            mine[cell[o & (pos == np.repeat(first_cell, size))]] = True
            seen_lit += mine
        gone = (votes >= p["views"]) & (votes > p["veto"] * seen_lit) & ~safe
        flat[gone] = False
        total += int(gone.sum())
        if turn % 5 == 0 or gone.sum() < 30:
            log(f"  round {turn}: {total} cells removed so far, {time.time() - start:.0f} s", flush=True)
        if gone.sum() < 30:
            break
    return occ, first & ~occ, dict(level=level, unlit=unlit, lamp=lamp)


def surface(field, axes, removed):
    """The outline model's field with the removed cells taken out (their edge smoothed a little), as a mesh."""
    import baseline
    if not removed.any():
        return baseline.mesh_of(field, axes)
    keep = ndimage.binary_opening(removed, iterations=1)  # single cells and hairs are not trusted
    away = ndimage.distance_transform_edt(~keep) - ndimage.distance_transform_edt(keep)  # mm to the removed part
    away = ndimage.gaussian_filter(away, 0.7)
    return baseline.mesh_of(np.minimum(field, away).astype(np.float32), axes)


def run(name, run="hull_noisy_strict", cams="noisy", log=print, **over):
    from score import row, score
    p = dict(P, **{k: float(v) for k, v in over.items()})
    case = cm.load_case(name)
    noisy = cams == "noisy"
    verts, tris, field, axes = cm.hull(case, run)
    xs, ys, lit = shadow.page_light(case, verts, tris, noisy)
    L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
    occ, removed, info = carve(case, field, axes, L, noisy, p, log)
    v, t = surface(field, axes, removed)
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    solid = cm.truth_inside(case, pts).reshape(field.shape)
    wrong = (field > 0) & ~solid
    s = score(case, v, t)
    base = json.loads((case.dir / "baseline.json").read_text())[run]
    log(f"{name} on {run}, {cams} cameras: removed {removed.sum() / 1000:.1f} cm3; of it {100 * (removed & solid).sum() / max(removed.sum(), 1):.1f}% "
        f"was true solid; {100 * (removed & wrong).sum() / max(wrong.sum(), 1):.1f}% of the wrong volume went")
    log(f"  outline | {row(base)}")
    log(f"  shadow  | {row(s)}", flush=True)
    return v, t, dict(score=s, baseline=base, removed_cm3=float(removed.sum() / 1000), L=L.tolist(),
                      removed_true_solid=float((removed & solid).sum() / max(removed.sum(), 1)),
                      wrong_removed=float((removed & wrong).sum() / max(wrong.sum(), 1)), **info)


if __name__ == "__main__":
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    coarse, cams = opts.pop("run", "hull_noisy_strict"), opts.pop("cams", "noisy")
    for name in [a for a in sys.argv[1:] if "=" not in a]:
        v, t, res = run(name, coarse, cams, **opts)
        np.savez_compressed(cm.OUT / f"selfshadow_{name}.npz", verts=v.astype(np.float32), tris=t.astype(np.int32))
