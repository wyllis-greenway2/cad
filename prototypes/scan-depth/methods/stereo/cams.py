"""Small per-view camera corrections, so that noisy page cameras agree with each other.

The page finder's error is mostly a shift of the whole picture per frame (BENCH.md). A shift of (sx, sy) pixels
is undone by turning the camera by sx / f and sy / f about its own middle. Two ways to find the shifts:
  outline_shifts  from the cutouts: where the hull's picture in a view sits against that view's own cutout.
  photo_shifts    from texture: neighbours warped through the model should land on the view; they land a bit off.
Neither reads the true cameras.
"""
import numpy as np

from common import cv2, o3d  # first: it puts bench/ on the path
import baseline  # noqa: E402
from sweep import neighbours


def at(im, px, how=cv2.INTER_LINEAR):
    """im at pixel positions px [m,2] (float32). OpenCV's remap wants maps under 32768 long, so in rows of 1024."""
    n = len(px)
    pad = (-n) % 1024
    x, y = (np.pad(px[:, k], (0, pad)).reshape(-1, 1024) for k in (0, 1))
    return cv2.remap(im, x, y, how).ravel()[:n]


def turned(scan, shifts):
    """New R, t: each camera turned about its own middle so that its picture moves by shifts[i] pixels."""
    R, t = scan.R.copy(), scan.t.copy()
    for i, (sx, sy) in enumerate(shifts):
        c = scan.centre(i)
        R[i] = cv2.Rodrigues(np.float64([-sy / scan.K[1, 1], sx / scan.K[0, 0], 0]))[0] @ scan.R[i]
        t[i] = -R[i] @ c
    return R, t


class _Proxy:
    """What baseline.outline_field needs of a case, with this scan's cameras."""

    def __init__(self, scan):
        c = scan.case
        self.n, self.width, self.height, self.K, self.dist, self.masks = c.n, c.width, c.height, c.K, c.dist, c.masks
        self.R, self.t = scan.R, scan.t

    def cam(self, i, noisy=False):
        return self.R[i], self.t[i]


def carve_hull(scan, quantile, step=1):
    """The outline hull for this scan's cameras (TRUE outlines, as the baseline), on every step-th grid point."""
    axes = [a[::step] for a in scan.hull0["axes"]]
    field = baseline.outline_field(_Proxy(scan), axes, False, quantile)
    verts, tris = baseline.mesh_of(field, axes)
    return dict(verts=verts, tris=tris, field=field, axes=axes)


def outline_shifts(scan, limit=4.0):
    """Per view, the shift (pixels) that puts the hull's outline on the cutout's outline."""
    out = np.zeros((scan.n, 2))
    for i in range(scan.n):
        near, _ = scan.hull_range(i)
        sil = np.isfinite(near).astype(np.uint8)
        edge = (sil - cv2.erode(sil, np.ones((3, 3), np.uint8))) > 0
        m = cv2.undistort(scan.case.masks[i].astype(np.uint8) * 255, scan.case.K, scan.case.dist) > 127
        m = m.astype(np.uint8)
        sd = cv2.distanceTransform(m, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)
        sd = cv2.GaussianBlur(sd, (0, 0), 1.0)
        gy, gx = np.gradient(sd)
        r, J = np.clip(sd[edge], -limit, limit), np.c_[gx[edge], gy[edge]]
        out[i] = -np.linalg.lstsq(J.T @ J + 1e-6 * np.eye(2), J.T @ r, rcond=None)[0]
    return out


def photo_shifts(scan, model, k=4, rounds=3):
    """Per view shift from texture. model: the current mesh's depth in every view (refine.model_depths)."""
    K = scan.K
    high = lambda a: a - cv2.blur(a, (15, 15))  # take out slow shading differences
    rows, rhs, weight = [], [], []
    for i in range(scan.n):
        D = model[i]
        ys, xs = np.nonzero(np.isfinite(D))
        d = D[ys, xs]
        ray = np.c_[(xs - K[0, 2]) / K[0, 0], (ys - K[1, 2]) / K[1, 1], np.ones(len(xs))]
        mine = high(scan.gray[i])[ys, xs]
        for j in neighbours(scan, i, k):
            rel = scan.R[j] @ scan.R[i].T
            p = (ray * d[:, None]) @ rel.T + (scan.t[j] - rel @ scan.t[i])
            px = ((p[:, :2] / p[:, 2:3]) * [K[0, 0], K[1, 1]] + K[:2, 2]).astype(np.float32)
            there = at(np.nan_to_num(model[j], nan=1e6), px, cv2.INTER_NEAREST)
            seen = np.abs(there - p[:, 2]) < 2.0
            if seen.sum() < 500:
                continue
            hj = high(scan.gray[j])
            gyj, gxj = np.gradient(hj)
            o = np.zeros(2, np.float32)  # o: the neighbour's content sits at x + o where the model says x
            for _ in range(rounds):
                q = px[seen] + o
                val, gx, gy = (at(a, q) for a in (hj, gxj, gyj))
                J = np.c_[gx, gy]
                o = o - np.linalg.solve(J.T @ J + 1e-3 * np.eye(2), J.T @ (val - mine[seen])).astype(np.float32)
            if np.abs(o).max() < 4:
                # o = (neighbour's shift) - (this view's shift), taking the warp between the two as a plain move
                row = np.zeros(scan.n)
                row[j], row[i] = 1, -1
                rows.append(row), rhs.append(o), weight.append(np.sqrt(seen.sum()))
    A, b, w = np.array(rows), np.array(rhs), np.array(weight)[:, None]
    A = np.r_[A * w, 0.05 * w.mean() * np.eye(scan.n)]  # weak pull to zero: the shifts have no common part
    b = np.r_[b * w, np.zeros((scan.n, 2))]
    return np.linalg.lstsq(A, b, rcond=None)[0]


def camera_error(scan):
    """MEASURING ONLY (reads the truth): how far truth corners land from where the true cameras put them, pixels."""
    c = scan.case
    v = np.float64(c.truth["verts"][::50])
    out = []
    for i in range(scan.n):
        a, _ = scan.project(v, i)
        p = v @ c.R[i].T + c.t[i]
        b = (p[:, :2] / p[:, 2:3]) * [scan.K[0, 0], scan.K[1, 1]] + scan.K[:2, 2]
        out.append(np.linalg.norm(a - b, axis=1))
    out = np.concatenate(out)
    return float(np.median(out)), float(np.percentile(out, 95))


BLUR = float(__import__('os').environ.get('BLUR', 1.5))


# ---- a fuller correction from texture: a turn and a sideways move per camera, all cameras solved together ----

def moved(R0, t0, K, theta):
    """Cameras after the correction theta [n,4]: picture shift (ax, ay) pixels by a turn, and the camera's middle
    moved sideways by (dx, dy) mm along its own x and y. A point at depth Z then moves by a - f * d / Z pixels."""
    R, t = R0.copy(), t0.copy()
    for i, (ax, ay, dx, dy) in enumerate(theta):
        c = -R0[i].T @ t0[i] + R0[i].T @ [dx, dy, 0]
        R[i] = cv2.Rodrigues(np.float64([-ay / K[1, 1], ax / K[0, 0], 0]))[0] @ R0[i]
        t[i] = -R[i] @ c
    return R, t


def photo_adjust(scan, verts, tris, rounds=3, k=4, page_px=0.5, move_mm=5.0, log=print, measure=None):
    """Corrects scan.R, scan.t in place. verts, tris: a first model made with the uncorrected cameras.

    Every pixel of a view, carried through the model into a neighbour, should find the same grey there. What is
    left over, times the neighbour's grey slope, says how the two cameras' corrections differ. The page finder
    holds each camera to the page: five marks on the page may each shift only about page_px, and the sideways move
    stays within about move_mm. Without that hold the corrections wander off together (section 7 of NOTES.md).
    """
    from refine import model_depths
    K, n = scan.K, scan.n
    f = K[0, 0]
    R0, t0 = scan.R.copy(), scan.t.copy()
    theta = np.zeros((n, 4))
    # a little blur first: with sharp speckle and noise the grey slopes are too steep and every step comes out short
    high = lambda a: cv2.GaussianBlur(a, (0, 0), BLUR) - cv2.blur(a, (25, 25))
    hi = [high(g) for g in scan.gray]
    marks = np.float64([[25, 40, 0], [185, 40, 0], [25, 257, 0], [185, 257, 0], [105, 148, 0]])  # on the page
    page_z = marks @ R0[:, 2].T + t0[:, 2]  # [marks, n]: their depth in each camera
    for r in range(rounds):
        scan.R, scan.t = moved(R0, t0, K, theta)
        model = model_depths(scan, verts, tris)
        A, b, res = np.zeros((4 * n, 4 * n)), np.zeros(4 * n), []
        for i in range(n):
            ys, xs = np.nonzero(np.isfinite(model[i]))
            ys, xs = ys[::3], xs[::3]
            d = model[i][ys, xs].astype(np.float64)
            ray = np.c_[(xs - K[0, 2]) / f, (ys - K[1, 2]) / K[1, 1], np.ones(len(xs))]
            mine = hi[i][ys, xs]
            for j in neighbours(scan, i, k):
                rel = scan.R[j] @ scan.R[i].T
                p = (ray * d[:, None]) @ rel.T + (scan.t[j] - rel @ scan.t[i])
                px = ((p[:, :2] / p[:, 2:3]) * [f, K[1, 1]] + K[:2, 2]).astype(np.float32)
                seen = np.abs(at(np.nan_to_num(model[j], nan=1e6), px, cv2.INTER_NEAREST) - p[:, 2]) < 2.0
                if seen.sum() < 200:
                    continue
                gy, gx = np.gradient(hi[j])
                q = px[seen]
                g = np.c_[at(gx, q), at(gy, q)].astype(np.float64)
                left = (at(hi[j], q) - mine[seen]).astype(np.float64)
                w = 1 / (1 + (left / 8.0) ** 2)  # large differences (highlights, wrong model) count less
                J = np.c_[g, -g * (f / p[seen, 2:3]), -g, g * (f / d[seen, None])] * w[:, None]
                at_ = np.r_[4 * j:4 * j + 4, 4 * i:4 * i + 4]
                A[np.ix_(at_, at_)] += J.T @ J
                b[at_] += J.T @ (-left * w)
                res.append(left)
        noise = 1.4826 * np.median(np.abs(np.concatenate(res)))
        scale = 1 / (noise ** 2 * 25)  # neighbouring pixels are not independent: count a window as one
        A, b = A * scale, b * scale
        for i in range(n):  # the page's hold, on the whole correction so far plus this step
            for axis in (0, 1):
                for z in page_z[:, i]:  # a mark on the page may not move more than about page_px
                    row = np.zeros(4 * n)
                    row[4 * i + axis], row[4 * i + 2 + axis] = 1, -f / z
                    now = theta[i, axis] - f / z * theta[i, 2 + axis]
                    A += np.outer(row, row) / page_px ** 2
                    b += row * (-now) / page_px ** 2
                A[4 * i + 2 + axis, 4 * i + 2 + axis] += 1 / move_mm ** 2
                b[4 * i + 2 + axis] += -theta[i, 2 + axis] / move_mm ** 2
        step = np.linalg.solve(A, b).reshape(n, 4)
        theta += step
        scan.R, scan.t = moved(R0, t0, K, theta)
        log(f"  round {r}: grey difference {noise:.2f}, mean step {np.abs(step[:, :2]).mean():.2f} px and "
            f"{np.abs(step[:, 2:]).mean():.2f} mm" + (f", camera error now %.2f %.2f" % measure(scan) if measure else ""),
            flush=True)
    return theta
