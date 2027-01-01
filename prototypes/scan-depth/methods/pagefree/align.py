"""Put a reconstruction into the bench's world, and measure how far its cameras are from the true ones.

Two ways:
- similarity(): scale, turn and shift that best lay the found camera positions on the TRUE ones. Uses truth.
  It is the fairest measure of the cameras themselves, and a ceiling for the carve.
- table_frame(): what a scan without a page can do by itself: the table plane from the reconstructed points,
  up = the side the cameras are on. Scale is not in the frames; one typed size has to give it.
"""
import numpy as np


def umeyama(src, dst, with_scale=True):
    """s, R, T with dst ~ s * R @ src + T (least squares)."""
    ms, md = src.mean(0), dst.mean(0)
    a, b = src - ms, dst - md
    U, S, Vt = np.linalg.svd(b.T @ a / len(src))
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    R = U @ D @ Vt
    s = (S * np.diag(D)).sum() / (a ** 2).sum() * len(src) if with_scale else 1.0
    return s, R, md - s * R @ ms


def centres(R, t):
    return -np.einsum("nji,nj->ni", R, t)


def apply(R, t, s, Rg, T):
    """Cameras (world to camera) after the world is moved by x' = s * Rg @ x + T. Camera unit becomes the new one."""
    R2 = R @ Rg.T
    return R2, s * t - np.einsum("nij,j->ni", R2, T)


def similarity(R, t, R_true, t_true):
    s, Rg, T = umeyama(centres(R, t), centres(R_true, t_true))
    return (*apply(R, t, s, Rg, T), s)


def errors(R, t, R_true, t_true):
    """Position error mm and turn error degrees per frame."""
    pos = np.linalg.norm(centres(R, t) - centres(R_true, t_true), axis=1)
    cos = (np.einsum("nij,nij->n", R, R_true) - 1) / 2
    return pos, np.degrees(np.arccos(np.clip(cos, -1, 1)))


def plane(points, cams, thresh, rounds=3000, seed=0):
    """The table: the plane with most points on it that has (nearly) every point and every camera on one side.
    Unit normal n (towards the cameras) and d with n @ p = d, and who lies on it. None if there is no such plane.
    Without the one-side rule a block's top or side wins when the table has little to see. 8% of points may
    lie under it: far, badly placed points do (3.8% were more than 3 mm under the true page on the first case)."""
    rng = np.random.default_rng(seed)
    best, count = None, 0
    for _ in range(rounds):
        a, b, c = points[rng.choice(len(points), 3, replace=False)]
        n = np.cross(b - a, c - a)
        if np.linalg.norm(n) < 1e-12:
            continue
        n = n / np.linalg.norm(n)
        if np.median(cams @ n - a @ n) < 0:
            n = -n
        h = points @ n - a @ n
        if (h < -3 * thresh).mean() > 0.08 or (cams @ n - a @ n).min() < 0:
            continue
        if (np.abs(h) < thresh).sum() > count:
            best, count = (n, a @ n), (np.abs(h) < thresh).sum()
    if best is None:
        return None
    n, d = best
    p = points[np.abs(points @ n - d) < thresh]
    mid = p.mean(0)
    n2 = np.linalg.svd(p - mid)[2][2]
    n2 = n2 if n2 @ n > 0 else -n2
    return n2, float(n2 @ mid), np.abs(points @ n2 - n2 @ mid) < thresh


def table_frame(R, t, points, thresh):
    """World move (Rg, T, scale 1) that puts the found table plane at z = 0 with the cameras at -z (up is -z).
    Turn round the up axis and place on the table stay free. Returns Rg, T, number of points on the plane."""
    found = plane(points, centres(R, t), thresh)
    if found is None:
        return None
    n, d, inl = found
    n, d = -n, -d  # cameras at negative z
    x = np.cross([0.0, 1, 0], n) if abs(n[1]) < 0.9 else np.cross([1.0, 0, 0], n)
    x /= np.linalg.norm(x)
    Rg = np.array([x, np.cross(n, x), n])
    return Rg, np.array([0, 0, -d]), int(inl.sum())


def in_plane(R, t, R_true, t_true, with_scale):
    """Turn round z, shift along x and y (and scale if asked) that best lay camera positions on the true ones.
    z and tilt are left as they are. The part of the frame no scan can know: where the page's corner would be."""
    a, b = centres(R, t), centres(R_true, t_true)
    s = 1.0
    if with_scale:  # about the table plane z = 0, so the plane stays
        s = np.sqrt(((b - b.mean(0)) ** 2).sum() / ((a - a.mean(0)) ** 2).sum())
    a2 = s * a
    ma, mb = a2[:, :2].mean(0), b[:, :2].mean(0)
    U, _, Vt = np.linalg.svd((b[:, :2] - mb).T @ (a2[:, :2] - ma))
    R2 = U @ np.diag([1, np.sign(np.linalg.det(U @ Vt))]) @ Vt
    Rg = np.eye(3)
    Rg[:2, :2] = R2
    T = np.r_[mb - R2 @ ma, 0]
    return s, Rg, T
