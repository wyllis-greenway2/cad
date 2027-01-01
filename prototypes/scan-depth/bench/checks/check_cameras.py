"""Cameras, masks, depth and frames against each other, with this folder's own projection and rays.
usage: check_cameras.py [CASE...]      (default: all default cases, 6 frames each)

A. own ray cast of the truth mesh through every pixel middle: mask must equal masks_true, depth must equal depth_true.
B. truth mesh corners projected by hand: their camera z must equal depth_true read (bilinear) at that spot. A shift
   of the picture against the cameras shows up as an error that follows the slope of the depth; the shift that
   explains the errors best is fitted and must be near 0 px.
C. frames: the brightness step in the frame must sit on the sheet's own outline (the paper's four edges projected
   by hand; best shift fitted, px): this is the tight test. The same against the mask's outline is rough: only
   the upper half of the outline is used, because at the foot the page is darkened by the object and the
   strongest step sits about half a pixel outside the outline (measured: lower half +0.3 to +0.6 px in y on
   clean frames, upper half within 0.2). checks/check_texture.py is the tight test on the object itself.
E. case.py's own project() and rays() against this folder's, in px and as an angle turned into px.
D. lens: C's sheet outline test with the lens as given, with no lens, and with the lens numbers negated.
"""
import sys

import cv2
import numpy as np
import open3d as o3d

from common import all_cases, bilinear, load_case, pixel_rays, project

SHIFTS = np.arange(-2, 2.01, 0.25)


def edge_points(mask):
    """Points half way between a mask pixel and a non-mask neighbour: where the true outline is, on average."""
    out = []
    for dy, dx in ((0, 1), (1, 0)):
        a, b = mask[:mask.shape[0] - dy, :mask.shape[1] - dx], mask[dy:, dx:]
        v, u = np.nonzero(a != b)
        out.append(np.c_[u + dx / 2, v + dy / 2])
    return np.concatenate(out)


def best_shift(grad, pts):
    """Shift (dx, dy) of pts that puts them on the strongest brightness steps; quarter pixel search, then a parabola."""
    s = np.array([[np.nanmean(bilinear(grad, pts + [dx, dy])) for dx in SHIFTS] for dy in SHIFTS])
    j, i = np.unravel_index(np.nanargmax(s), s.shape)
    def fine(a, k):
        if k == 0 or k == len(a) - 1:
            return 0.0
        return 0.5 * (a[k - 1] - a[k + 1]) / (a[k - 1] - 2 * a[k] + a[k + 1])
    return SHIFTS[i] + 0.25 * fine(s[j], i), SHIFTS[j] + 0.25 * fine(s[:, i], j)


def sheet_outline(step=1.0):
    a, b = np.arange(0, 210, step), np.arange(0, 297, step)
    z = lambda x, y: np.c_[x, y, np.zeros(len(x))]
    return np.concatenate([z(a, 0 * a), z(a, 0 * a + 297), z(0 * b, b), z(0 * b + 210, b)])


def check(name, frames=6):
    c = load_case(name)
    t = c.truth
    scene = o3d.t.geometry.RaycastingScene(nthreads=2)
    scene.add_triangles(t["verts"], t["tris"].astype(np.uint32))
    verts = t["verts"].astype(np.float64)
    res = dict(mask_diff=[], depth_max=[], z_med=[], z_p99=[], sx=[], sy=[], fx=[], fy=[], px=[], py=[], lens=[], e=[])
    for i in np.linspace(0, c.n - 1, frames).astype(int):
        R, t_ = c.R[i], c.t[i]
        # A
        centre, d = pixel_rays(R, t_, c.K, c.dist, c.width, c.height)
        rays = np.c_[np.broadcast_to(centre, d.shape), d].astype(np.float32)
        far = scene.cast_rays(o3d.core.Tensor(rays), nthreads=2)["t_hit"].numpy().reshape(c.height, c.width)
        mine = np.isfinite(far)
        mask, depth = c.masks[i], c.depth[i]
        res["mask_diff"].append(int((mine != mask).sum()))
        both = mine & mask
        res["depth_max"].append(float(np.abs(far[both] - depth[both]).max()))
        # B
        xy, z = project(verts, R, t_, c.K, c.dist)
        seen = bilinear(depth, xy)
        gy, gx = np.gradient(depth)
        ok = np.isfinite(seen) & (np.abs(seen - z) < 0.3)
        gxs, gys = bilinear(gx, xy), bilinear(gy, xy)
        ok &= np.isfinite(gxs) & np.isfinite(gys) & (np.hypot(gxs, gys) < 3)
        err = (seen - z)[ok]
        res["z_med"].append(float(np.median(np.abs(err))))
        res["z_p99"].append(float(np.percentile(np.abs(err), 99)))
        # depth read at xy is depth_true(xy + shift) if the picture is shifted: err = gx * sx + gy * sy
        sol = np.linalg.lstsq(np.c_[gxs[ok], gys[ok]], err, rcond=None)[0]
        res["sx"].append(sol[0]); res["sy"].append(sol[1])
        # C
        grey = cv2.cvtColor(c.frame(i), cv2.COLOR_BGR2GRAY).astype(np.float64)
        gy, gx = np.gradient(cv2.GaussianBlur(grey, (0, 0), 0.7))
        grad = np.hypot(gx, gy)
        edge = edge_points(mask)
        fx, fy = best_shift(grad, edge[edge[:, 1] < np.nonzero(mask)[0].mean()])  # upper half: see the note at the top
        res["fx"].append(fx); res["fy"].append(fy)
        # E
        mine_xy, mine_z = project(verts[::50], R, t_, c.K, c.dist)
        their_xy, their_z = c.project(verts[::50], i)
        _, their_d = c.rays(i)
        res["e"].append(max(np.abs(mine_xy - their_xy).max(), np.abs(mine_z - their_z).max(), np.abs(their_d - d).max() * c.K[0, 0]))
        sheet = sheet_outline()
        wide = cv2.dilate(mask.astype(np.uint8), np.ones((15, 15), np.uint8)) > 0

        def on_sheet(dist):
            p, zc = project(sheet, R, t_, c.K, dist)
            q = np.round(p).astype(int)
            keep = (zc > 0) & (q[:, 0] > 3) & (q[:, 1] > 3) & (q[:, 0] < c.width - 4) & (q[:, 1] < c.height - 4)
            keep[keep] = ~wide[q[keep, 1], q[keep, 0]]
            return p[keep]
        p = on_sheet(c.dist)
        if len(p) > 200:
            px, py = best_shift(grad, p)
            res["px"].append(px); res["py"].append(py)
            if np.any(c.dist != 0):
                res["lens"].append([np.nanmean(bilinear(grad, on_sheet(k * c.dist))) for k in (1, 0, -1)])
    m = lambda k: float(np.mean(res[k])) if res[k] else float("nan")
    w = lambda k: float(np.max(np.abs(res[k]))) if res[k] else float("nan")
    line = (f"{name:30} A mask pixels differing (sum) {sum(res['mask_diff'])}, depth max diff {max(res['depth_max']):.4f} mm |"
            f" B |z - depth| median {m('z_med'):.4f} p99 {m('z_p99'):.3f} mm, fitted shift x {m('sx'):+.3f} y {m('sy'):+.3f} px (worst {max(w('sx'), w('sy')):.3f}) |"
            f" C frame vs mask outline (upper half) x {m('fx'):+.2f} y {m('fy'):+.2f} px (worst {max(w('fx'), w('fy')):.2f});"
            f" frame vs sheet edge x {m('px'):+.2f} y {m('py'):+.2f} px (worst {max(w('px'), w('py')):.2f})")
    line += f" | E case.py against own projection and rays: worst {max(res['e']):.5f} px"
    if res["lens"]:
        a = np.mean(res["lens"], 0)
        line += f" | D step strength on the sheet edge: lens as given {a[0]:.1f}, no lens {a[1]:.1f}, negated {a[2]:.1f}"
    print(line, flush=True)
    c._cache.clear()


if __name__ == "__main__":
    for name in sys.argv[1:] or all_cases():
        check(name)
