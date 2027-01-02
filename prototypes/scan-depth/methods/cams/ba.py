"""Triangulation and bundle adjustment with the page cameras as a soft prior. numpy and scipy only.

Cameras are world to camera: p_cam = R @ p_world + t (OpenCV). Pixels are OpenCV's. The lens is the vector
(fx, fy, cx, cy, k1, k2, p1, p2).

The prior: each page camera is stood in for by what it says about the page itself. A grid of points on the sheet
(z = 0) is projected with the page camera; the refined camera must put them in the same pixels, to within
'sigma' px a point. That is the page finder's own evidence, so the cameras stay in the page's frame (place, turn,
scale, level) with no alignment step afterwards, and a camera is free to move only where the page says little.
"""
import numpy as np
import scipy.sparse as sp
from scipy.spatial.transform import Rotation


def add_at(n, index, values):
    """Sum values [o, ...] into n bins by index (np.add.at, but fast)."""
    flat = values.reshape(len(values), -1)
    out = np.stack([np.bincount(index, flat[:, k], minlength=n) for k in range(flat.shape[1])], 1)
    return out.reshape((n,) + values.shape[1:])


def lens_of(K, dist):
    return np.array([K[0, 0], K[1, 1], K[0, 2], K[1, 2], *np.asarray(dist, float)[:4]])


def project(R, t, X, lens):
    """One pixel per row: R [m,3,3], t [m,3], X [m,3]. Returns uv [m,2] and depth [m]."""
    p = np.einsum("mij,mj->mi", R, X) + t
    z = np.where(np.abs(p[:, 2]) < 1e-9, 1e-9, p[:, 2])
    x, y = p[:, 0] / z, p[:, 1] / z
    fx, fy, cx, cy, k1, k2, p1, p2 = lens
    r2 = x * x + y * y
    rad = 1 + k1 * r2 + k2 * r2 * r2
    xd = x * rad + 2 * p1 * x * y + p2 * (r2 + 2 * x * x)
    yd = y * rad + p1 * (r2 + 2 * y * y) + 2 * p2 * x * y
    return np.stack([fx * xd + cx, fy * yd + cy], 1), p[:, 2]


def tracks(kp, matches, min_len=3):
    """Join matched features into tracks. Returns cam [o], pt [o], uv [o,2]: one row per observation.
    A track that holds two features of one frame is thrown away."""
    offset = np.r_[0, np.cumsum([len(k) for k in kp])]
    a = np.concatenate([offset[i] + m[:, 0] for i, j, m in matches])
    b = np.concatenate([offset[j] + m[:, 1] for i, j, m in matches])
    n = offset[-1]
    _, label = sp.csgraph.connected_components(sp.coo_matrix((np.ones(len(a)), (a, b)), (n, n)), directed=False)
    node = np.unique(np.r_[a, b])
    frame = np.searchsorted(offset, node, side="right") - 1
    lab = label[node]
    size = np.bincount(lab, minlength=label.max() + 1)
    pairs = np.unique(np.stack([lab, frame], 1), axis=0)
    frames_in = np.bincount(pairs[:, 0], minlength=label.max() + 1)
    good = (frames_in >= min_len) & (frames_in == size)
    keep = good[lab]
    node, frame, lab = node[keep], frame[keep], lab[keep]
    _, pt = np.unique(lab, return_inverse=True)
    uv = np.concatenate(kp)[node]
    return frame, pt, uv


def rays(R, lens, cam, uv):
    """World direction (unit) of each observation's ray."""
    import cv2
    K = np.array([[lens[0], 0, lens[2]], [0, lens[1], lens[3]], [0, 0, 1]])
    xn = cv2.undistortPoints(np.float64(uv).reshape(-1, 1, 2), K, np.r_[lens[4:8], 0]).reshape(-1, 2)
    d = np.einsum("mji,mj->mi", R[cam], np.c_[xn, np.ones(len(xn))])
    return d / np.linalg.norm(d, axis=1, keepdims=True)


def triangulate(R, t, lens, cam, pt, uv, n_pts, w=None):
    """The point nearest to all rays of each track (least squares). Returns X [n_pts,3] (nan if not fixed)."""
    d = rays(R, lens, cam, uv)
    c = -np.einsum("mji,mj->mi", R[cam], t[cam])
    w = np.ones(len(cam)) if w is None else w
    P = (np.eye(3) - d[:, :, None] * d[:, None, :]) * w[:, None, None]
    A, b = add_at(n_pts, pt, P), add_at(n_pts, pt, np.einsum("mij,mj->mi", P, c))
    ok = np.linalg.cond(A) < 1e4  # rays nearly parallel, or fewer than two of them: no point
    X = np.full((n_pts, 3), np.nan)
    X[ok] = np.linalg.solve(A[ok], b[ok][:, :, None])[:, :, 0]
    return X


def robust_points(R, t, lens, cam, pt, uv, n_pts, limits=(12.0, 6.0), min_len=3, use=None):
    """Triangulate, drop observations that miss by more than a limit (px), again. Returns X and the kept rows.
    use [n_cams] bool: cameras that may take part in making the points (others are only checked against them)."""
    keep = np.ones(len(cam), bool) if use is None else use[cam]
    for limit in limits:
        X = triangulate(R, t, lens, cam, pt, uv, n_pts, keep.astype(float))
        xy, depth = project(R[cam], t[cam], X[pt], lens)
        err = np.linalg.norm(xy - uv, axis=1)
        keep = keep & np.isfinite(err) & (err < limit) & (depth > 0)
        keep &= np.bincount(pt[keep], minlength=n_pts)[pt] >= min_len
    X = triangulate(R, t, lens, cam, pt, uv, n_pts, keep.astype(float))
    return X, keep & np.isfinite(X[pt]).all(1)


def page_grid(step=20.0):
    x, y = np.meshgrid(np.arange(5.0, 210, step), np.arange(8.5, 297, step))
    return np.c_[x.ravel(), y.ravel(), np.zeros(x.size)]


def page_prior(R, t, lens, width, height, step=20.0):
    """Rows (cam, X, uv): the sheet's grid points each page camera has in its frame, and where it sees them."""
    G = page_grid(step)
    cam, X, uv = [], [], []
    for i in range(len(R)):
        xy, depth = project(np.repeat(R[i][None], len(G), 0), np.repeat(t[i][None], len(G), 0), G, lens)
        ok = (depth > 0) & (xy[:, 0] > 0) & (xy[:, 0] < width - 1) & (xy[:, 1] > 0) & (xy[:, 1] < height - 1)
        cam.append(np.full(ok.sum(), i)), X.append(G[ok]), uv.append(xy[ok])
    return np.concatenate(cam), np.concatenate(X), np.concatenate(uv)


def page_gap(R, t, R_page, t_page, lens, step=20.0):
    """How far two cameras disagree about the sheet: rms px over the sheet's grid, per frame."""
    G = page_grid(step)
    out = np.zeros(len(R))
    for i in range(len(R)):
        a = project(np.repeat(R[i][None], len(G), 0), np.repeat(t[i][None], len(G), 0), G, lens)[0]
        b = project(np.repeat(R_page[i][None], len(G), 0), np.repeat(t_page[i][None], len(G), 0), G, lens)[0]
        out[i] = np.sqrt(((a - b) ** 2).sum(1).mean())
    return out


def _lens(lens, free, d):
    """The lens after the free numbers moved by d. 'f' scales fx and fy together."""
    out = lens.copy()
    for name, v in zip(free, d):
        if name == "f":
            out[:2] = lens[:2] * (1 + v)
        else:
            out[{"k1": 4, "k2": 5, "cx": 2, "cy": 3}[name]] += v
    return out


def _moved(R, t, d):
    """Cameras after a small move d [n,6]: turn (rotation vector, applied on the camera side) and shift."""
    return Rotation.from_rotvec(d[:, :3]).as_matrix() @ R, t + d[:, 3:]


def adjust(R, t, X, lens, cam, pt, uv, prior=None, sigma=3.5, huber=2.0, prior_huber=6.0, free_lens=(),
           fixed=None, rounds=25, log=None):
    """Bundle adjustment by Levenberg-Marquardt on the reduced camera system.
    cam, pt, uv: feature rows (camera number, point number, pixel). prior: (cam, X, uv) rows of page_prior, each
    weighing 1 / sigma^2 of a feature. fixed [n] bool: cameras that must not move. free_lens: names from
    ('f', 'k1', 'k2', 'cx', 'cy') to solve for. Returns R, t, X, lens, and the feature residuals in px [o]."""
    n, m, L = len(R), len(X), len(free_lens)
    R, t, X, lens = R.copy(), t.copy(), X.copy(), lens.copy()
    pc, pX, puv = prior if prior is not None else (np.zeros(0, int), np.zeros((0, 3)), np.zeros((0, 2)))
    acam = np.r_[cam, pc]
    auv = np.r_[uv, puv]
    base = np.r_[np.ones(len(cam)), np.full(len(pc), 1 / sigma ** 2)]
    delta = np.r_[np.full(len(cam), huber), np.full(len(pc), prior_huber)]
    nf = len(cam)
    fixed = np.zeros(n, bool) if fixed is None else fixed

    def resid(R, t, X, lens):
        return project(R[acam], t[acam], np.r_[X[pt], pX], lens)[0] - auv

    def cost(r):
        a = np.linalg.norm(r, axis=1)
        return float((base * np.where(a < delta, 0.5 * a * a, delta * (a - 0.5 * delta))).sum())

    r = resid(R, t, X, lens)
    now, lam = cost(r), 1e-3
    for it in range(rounds):
        a = np.linalg.norm(r, axis=1)
        w = base * np.where(a < delta, 1.0, delta / np.maximum(a, 1e-12))
        Jc = np.zeros((len(acam), 2, 6 + L))  # by central differences; the problem is small
        for k in range(6):
            d = np.zeros((n, 6))
            h = 1e-6 if k < 3 else 1e-4
            d[:, k] = h
            Jc[:, :, k] = (resid(*_moved(R, t, d), X, lens) - resid(*_moved(R, t, -d), X, lens)) / (2 * h)
        for k in range(L):
            d = np.zeros(L)
            d[k] = 1e-6
            Jc[:, :, 6 + k] = (resid(R, t, X, _lens(lens, free_lens, d)) - resid(R, t, X, _lens(lens, free_lens, -d))) / 2e-6
        Jp = np.zeros((nf, 2, 3))
        for k in range(3):
            d = np.zeros(3)
            d[k] = 1e-4
            Jp[:, :, k] = (resid(R, t, X + d, lens)[:nf] - resid(R, t, X - d, lens)[:nf]) / 2e-4
        Jc[fixed[acam], :, :6] = 0
        wj = w[:, None, None]
        Hcc = add_at(n, acam, np.einsum("oki,okj->oij", Jc[:, :, :6] * wj, Jc[:, :, :6]))
        gc = add_at(n, acam, np.einsum("oki,ok->oi", Jc[:, :, :6] * wj, r))
        Hpp = add_at(m, pt, np.einsum("oki,okj->oij", Jp * wj[:nf], Jp))
        gp = add_at(m, pt, np.einsum("oki,ok->oi", Jp * wj[:nf], r[:nf]))
        Hcp = np.einsum("oki,okj->oij", Jc[:nf] * wj[:nf], Jp)  # [o, 6+L, 3]
        size = 6 * n + L
        H = np.zeros((size, size))
        for i in range(n):
            H[6 * i:6 * i + 6, 6 * i:6 * i + 6] = Hcc[i]
        g = np.r_[gc.ravel(), np.zeros(L)]
        if L:
            Jl = Jc[:, :, 6:]
            H[6 * n:, 6 * n:] = np.einsum("oki,okj->ij", Jl * wj, Jl)
            g[6 * n:] = np.einsum("oki,ok->i", Jl * wj, r)
            cross = add_at(n, acam, np.einsum("oki,okj->oij", Jc[:, :, :6] * wj, Jl))
            H[:6 * n, 6 * n:] = cross.reshape(6 * n, L)
            H[6 * n:, :6 * n] = cross.reshape(6 * n, L).T
        rows = (6 * cam[:, None, None] + np.arange(6)[None, :, None] + np.zeros((1, 1, 3), int))
        cols = (3 * pt[:, None, None] + np.zeros((1, 6, 1), int) + np.arange(3)[None, None, :])
        W = sp.coo_matrix((Hcp[:, :6].ravel(), (rows.ravel(), cols.ravel())), (size, 3 * m)).tocsr()
        if L:
            lr = 6 * n + np.arange(L)[None, :, None] + np.zeros((nf, 1, 3), int)
            lc = 3 * pt[:, None, None] + np.zeros((1, L, 1), int) + np.arange(3)[None, None, :]
            W = W + sp.coo_matrix((Hcp[:, 6:].ravel(), (lr.ravel(), lc.ravel())), (size, 3 * m)).tocsr()
        done = False
        for _ in range(8):
            Hd = Hpp + lam * (Hpp * np.eye(3)) + 1e-9 * np.eye(3)
            inv = np.linalg.inv(Hd)
            i3 = 3 * np.arange(m)[:, None, None]
            Hi = sp.coo_matrix((inv.ravel(), ((i3 + np.arange(3)[None, :, None] + np.zeros((1, 1, 3), int)).ravel(),
                                              (i3 + np.zeros((1, 3, 1), int) + np.arange(3)[None, None, :]).ravel())),
                               (3 * m, 3 * m)).tocsr()
            WH = W @ Hi
            S = H - (WH @ W.T).toarray()
            S[np.diag_indices(size)] += lam * np.diag(H) + 1e-9
            dc = np.linalg.solve(S, -(g - WH @ gp.ravel()))
            dp = -(np.einsum("mij,mj->mi", inv, gp + (W.T @ dc).reshape(m, 3)))
            R2, t2 = _moved(R, t, dc[:6 * n].reshape(n, 6))
            lens2 = _lens(lens, free_lens, dc[6 * n:]) if L else lens
            r2 = resid(R2, t2, X + dp, lens2)
            new = cost(r2)
            if new < now:
                gain = (now - new) / now
                R, t, X, lens, r, now, lam = R2, t2, X + dp, lens2, r2, new, max(lam / 5, 1e-7)
                done = gain < 1e-4
                break
            lam *= 8
        else:
            break
        if log:
            log(f"    round {it}: cost {now:.1f}, feature rms {np.sqrt((r[:nf] ** 2).sum(1).mean()):.3f} px")
        if done:
            break
    return R, t, X, lens, np.linalg.norm(r[:nf], axis=1)


def umeyama(src, dst, w):
    """s, R, T with dst ~ s * R @ src + T, weighted least squares."""
    w = w / w.sum()
    ms, md = w @ src, w @ dst
    a, b = src - ms, dst - md
    U, S, Vt = np.linalg.svd((b * w[:, None]).T @ a)
    D = np.diag([1, 1, np.sign(np.linalg.det(U @ Vt))])
    Rg = U @ D @ Vt
    s = (S * np.diag(D)).sum() / (w @ (a ** 2).sum(1))
    return s, Rg, md - s * Rg @ ms


def align_to_page(R, t, X, R_page, t_page, limit=3.0, rounds=10):
    """The other way to keep the page's frame: a robust similarity that lays the adjusted camera positions on the
    page cameras' (Huber weights, 'limit' times the median miss). Returns R, t, X in the page's frame."""
    a = -np.einsum("nji,nj->ni", R, t)
    b = -np.einsum("nji,nj->ni", R_page, t_page)
    w = np.ones(len(a))
    for _ in range(rounds):
        s, Rg, T = umeyama(a, b, w)
        miss = np.linalg.norm(s * a @ Rg.T + T - b, axis=1)
        w = np.minimum(1.0, limit * np.median(miss) / np.maximum(miss, 1e-9))
    R2 = R @ Rg.T
    return R2, s * t - R2 @ T, s * X @ Rg.T + T
