"""The object's shadow on the page: a map of how lit the paper is, the lamp's direction from it, and shadow carving.

usage: shadow.py [CASE...]      prints the light found and what carving with the shadow removes

page_light: every view is laid flat on the page (0.5 mm cells), cells hidden by the coarse model are left out, the
median over views is taken. The paper's own level is the brightest value within 3 mm (print is thin and dark),
divided by the level far from the object: 1 = fully lit, about 0.35 = full shadow in the bench's renders.
"""
import sys

import cv2
import numpy as np
import open3d as o3d
from scipy import ndimage

import common as cm

STEP = 0.5  # mm a cell
REACH = 110  # mm of page looked at round the model


def page_light(case, verts, tris, noisy, frames=None):
    """xs, ys, lit [len(ys), len(xs)] (nan where no view saw the paper), for the page round the model."""
    lo, hi = verts.min(0), verts.max(0)
    xs = np.arange(max(lo[0] - REACH, 2), min(hi[0] + REACH, 208), STEP)
    ys = np.arange(max(lo[1] - REACH, 2), min(hi[1] + REACH, 295), STEP)
    gx, gy = np.meshgrid(xs, ys)
    pts = np.c_[gx.ravel(), gy.ravel(), np.zeros(gx.size)]
    scene = cm.scene_of(verts, tris)
    frames = range(0, case.n, 2) if frames is None else frames
    stack = np.full((len(frames), len(pts)), np.nan, np.float32)
    for k, i in enumerate(frames):
        C = case.centre(i, noisy)
        to = pts - C
        far = np.linalg.norm(to, axis=1)
        # the model, a little fatter (rays that pass within about 1.5 mm count as hidden)
        rays = np.concatenate([np.broadcast_to(C, to.shape), to / far[:, None]], 1).astype(np.float32)
        hit = scene.cast_rays(o3d.core.Tensor(rays), nthreads=cm.THREADS)["t_hit"].numpy()
        xy, _ = case.project(pts, i, noisy)
        ok = ~np.isfinite(hit) & (xy[:, 0] > 1) & (xy[:, 0] < case.width - 2) & (xy[:, 1] > 1) & (xy[:, 1] < case.height - 2)
        ok = ndimage.binary_erosion(ok.reshape(gx.shape), iterations=4).ravel()
        stack[k, ok] = cm.sample(cm.linear_frame(case, i), xy).mean(1)[ok]
    seen = np.isfinite(stack).sum(0)
    with np.errstate(all="ignore"):
        flat = np.nanmedian(stack, 0).reshape(gx.shape)
    flat[seen.reshape(gx.shape) < 3] = np.nan
    hole = ~np.isfinite(flat)
    paper = ndimage.maximum_filter(np.where(hole, 0, flat), size=int(3 / STEP) | 1)
    paper = cv2.GaussianBlur(paper, (0, 0), 1.5)
    far = ndimage.distance_transform_edt(hole == 0) if hole.any() else np.ones_like(paper)
    white = np.nanpercentile(np.where(hole, np.nan, paper), 90)
    lit = np.clip(paper / white, 0, 1.2)
    lit[ndimage.binary_dilation(hole, iterations=3)] = np.nan
    return xs, ys, lit.astype(np.float32)


def drop(points, L):
    """Where the lamp's ray through each point meets the page (x, y)."""
    return points[:, :2] - L[:2] * (points[:, 2] / L[2])[:, None]


def shadow_of(points, L, xs, ys, grow=2):
    """Cells of the page map the points' shadows cover (points are about 1 mm apart, so close the gaps)."""
    q = drop(points, L)
    i = np.round((q[:, 0] - xs[0]) / STEP).astype(int)
    j = np.round((q[:, 1] - ys[0]) / STEP).astype(int)
    ok = (i >= 0) & (i < len(xs)) & (j >= 0) & (j < len(ys))
    m = np.zeros((len(ys), len(xs)), np.uint8)
    m[j[ok], i[ok]] = 1
    return cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((2 * grow + 1,) * 2, np.uint8)) > 0


def light_from_shadow(verts, xs, ys, lit):
    """The lamp's direction (unit, towards the lamp) whose shadow of the model best covers the dark paper.

    Search over compass direction and height; the score is overlap / union on the paper that was seen.
    """
    seen = np.isfinite(lit)
    dark = seen & (lit < 0.68)
    best = (-1, None)
    grid = [(az, el) for az in np.arange(0, 360, 10) for el in np.arange(25, 86, 10)]
    for width in (10, 3, 1):
        if best[1] is not None:
            az0, el0 = best[1]
            grid = [(az0 + a, el0 + e) for a in np.arange(-width * 2, width * 2.1, width) for e in np.arange(-width * 2, width * 2.1, width)]
        for az, el in grid:
            el = float(np.clip(el, 10, 88))
            a, e = np.radians(az), np.radians(el)
            L = np.float64([np.cos(a) * np.cos(e), np.sin(a) * np.cos(e), -np.sin(e)])
            mine = shadow_of(verts, L, xs, ys) & seen
            iou = (mine & dark).sum() / max((mine | dark).sum(), 1)
            if iou > best[0]:
                best = (iou, (az, el), L)
    return best[2], best[0]


def carve_with_shadow(field, axes, L, xs, ys, lit, need=0.93):
    """Cells of the coarse model's field whose shadow would fall on fully lit paper: they must be empty.

    Fully lit means every ray from that paper point to the lamp's disc is free, so the middle ray is.
    Returns a bool grid like field: True = inside the model before, proven empty by the shadow.
    """
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    inside = field.ravel() > 0
    q = drop(pts[inside], L)
    i = (q[:, 0] - xs[0]) / STEP
    j = (q[:, 1] - ys[0]) / STEP
    safe = np.where(np.isfinite(lit), lit, 0)  # unseen paper proves nothing
    safe = ndimage.minimum_filter(safe, size=5)  # and a lit cell must have lit neighbours (1 mm)
    got = ndimage.map_coordinates(safe, [j, i], order=1, mode="constant", cval=0)
    out = np.zeros(inside.shape, bool)
    out[inside] = got > need
    return out.reshape(field.shape)


def run(name, run="hull_noisy_strict", noisy=True, log=print):
    case = cm.load_case(name)
    verts, tris, field, axes = cm.hull(case, run)
    xs, ys, lit = page_light(case, verts, tris, noisy)
    L, iou = light_from_shadow(verts, xs, ys, lit)
    true = np.float64(case.meta["light_towards"])
    off = np.degrees(np.arccos(np.clip(L @ true, -1, 1)))
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    solid = cm.truth_inside(case, pts).reshape(field.shape)
    wrong = (field > 0) & ~solid  # what the outline model adds
    res = {}
    for label, light in (("found light", L), ("true light", true)):
        cut = carve_with_shadow(field, axes, light, xs, ys, lit)
        res[label] = (cut & wrong).sum() / max(wrong.sum(), 1), (cut & solid).sum() / max(solid.sum(), 1)
    log(f"{name:30s} {run:18s} light off {off:4.1f} deg (match {iou:.2f}) | wrong volume {wrong.sum() / 1000:6.1f} cm3 | "
        + " | ".join(f"{k}: removes {100 * a:5.2f}% of it, cuts {100 * b:5.2f}% of the true solid" for k, (a, b) in res.items()), flush=True)
    return dict(case=name, run=run, L=L.tolist(), light_off_deg=off, xs=xs, ys=ys, lit=lit, res=res)


if __name__ == "__main__":
    names = sys.argv[1:] or [f"{s}__{l}" for s in cm.SHAPES for l in ("plain__phone", "textured__clean")]
    for name in names:
        r = run(name)
        if len(names) <= 2:
            cv2.imwrite(str(cm.OUT / f"lit_{name}.png"), np.uint8(np.clip(np.nan_to_num(r["lit"]) * 200, 0, 255)))
