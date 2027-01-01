"""Track "mono": single-picture depth (Depth Anything V2 Small) tied to known geometry, then fused into the hull.

Shared pieces: the depth network, the crop round the object, the per-frame fit and the fusion.
Everything a fair run reads: frames, K, dist, and (when noisy=True) the noisy cameras. The hull files are carved
from TRUE outlines (see BENCH.md), so every number of this track has "true outlines" behind it.
"""
import os
import sys
from pathlib import Path

os.environ.setdefault("OMP_NUM_THREADS", "2")
import cv2
import numpy as np

cv2.setNumThreads(2)
HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
import open3d as o3d  # noqa: E402
from case import DATA, load_case  # noqa: E402

MODEL = str(HERE.parents[3] / "app/src/scan3d/model/depth-anything-v2-small.onnx")
N = 518  # the network's picture size
OUT = DATA / "mono"
_net = None


def net():
    """The depth model as a function of a [1,3,N,N] float32 picture. OpenVINO, 2 threads, no telemetry."""
    global _net
    if _net is None:
        sys.modules["openvino_telemetry"] = None  # it phones Google Analytics; made unimportable, it is skipped
        import openvino
        core = openvino.Core()
        m = core.read_model(MODEL)
        m.reshape([1, 3, N, N])
        run = core.compile_model(m, "CPU", {"INFERENCE_PRECISION_HINT": "f32", "INFERENCE_NUM_THREADS": 2})
        _net = lambda a: run(a)[0]
    return _net


def hull_file(noisy):
    return "hull_noisy_strict.npz" if noisy else "hull.npz"


def load_hull(case, noisy):
    return np.load(case.dir / hull_file(noisy))


def crop_box(case, i, hull_verts, noisy=True, margin=1.15):
    """Square (x0, y0, side) in frame pixels round the hull as camera i sees it."""
    xy, _ = case.project(hull_verts[:: max(1, len(hull_verts) // 4000)], i, noisy)
    lo, hi = xy.min(0), xy.max(0)
    side = float(max(hi - lo) * margin)
    mid = (lo + hi) / 2
    return float(mid[0] - side / 2), float(mid[1] - side / 2), side


def crop_pixels(box):
    """Frame pixel (whole numbers are pixel middles) of every middle of the N x N crop, [N,N,2]."""
    x0, y0, side = box
    g = (np.arange(N) + 0.5) * side / N - 0.5
    return np.stack(np.meshgrid(x0 + g, y0 + g), -1)


def crop_image(im, box, interp=cv2.INTER_CUBIC):
    p = crop_pixels(box).astype(np.float32)
    return cv2.remap(im, p[..., 0], p[..., 1], interp, borderMode=cv2.BORDER_REPLICATE)


def infer(im_crop_bgr):
    """Relative inverse depth [N,N] float32 of an N x N BGR crop."""
    a = cv2.cvtColor(im_crop_bgr, cv2.COLOR_BGR2RGB).astype(np.float32) / 255
    a = ((a - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225]).transpose(2, 0, 1)[None]
    return np.float32(net()(a.astype(np.float32))).reshape(N, N)


def depth_maps(case, margin=1.15, log=None):
    """inv [n,N,N] and boxes [n,3] for a case, cached. The crop comes from the NOISY cameras and hull for both
    kinds of run, so the network runs once per frame (the box only frames the picture)."""
    f = OUT / case.name / f"inv_m{margin:.2f}.npz"
    if f.exists():
        z = np.load(f)
        return z["inv"], z["boxes"]
    f.parent.mkdir(parents=True, exist_ok=True)
    verts = load_hull(case, True)["verts"]
    inv, boxes = [], []
    for i in range(case.n):
        box = crop_box(case, i, verts, True, margin)
        inv.append(infer(crop_image(case.frame(i), box)))
        boxes.append(box)
        if log and i % 12 == 0:
            log(f"  depth {case.name} {i}/{case.n}")
    np.savez(f, inv=np.float32(inv), boxes=np.float64(boxes))
    return np.float32(inv), np.float64(boxes)


def scene(verts, tris):
    s = o3d.t.geometry.RaycastingScene(nthreads=2)
    s.add_triangles(np.float32(verts), np.uint32(tris))
    return s


def view_geometry(case, i, box, hull_scene, noisy):
    """For the crop of frame i: page depth [N,N] (nan where no page), on_sheet [N,N], hull depth [N,N] (nan off it).
    Depths are mm along the camera's z axis, like depth_true."""
    pix = crop_pixels(box).reshape(-1, 2)
    c, d = case.rays(i, pix, noisy)
    with np.errstate(divide="ignore", invalid="ignore"):
        s = -c[2] / d[:, 2]
    s = np.where(s > 0, s, np.nan)
    q = c[:2] + d[:, :2] * s[:, None]
    inside = (pix[:, 0] >= 0) & (pix[:, 0] <= case.width - 1) & (pix[:, 1] >= 0) & (pix[:, 1] <= case.height - 1)
    sheet = inside & (q[:, 0] > 2) & (q[:, 0] < 208) & (q[:, 1] > 2) & (q[:, 1] < 295)
    ln = np.linalg.norm(d, axis=1)
    rays = np.c_[np.tile(c, (len(d), 1)), d / ln[:, None]].astype(np.float32)
    hit = hull_scene.cast_rays(o3d.core.Tensor(rays), nthreads=2)["t_hit"].numpy() / ln  # back to z depth
    hit[~np.isfinite(hit)] = np.nan
    return (s.reshape(N, N).astype(np.float32), (sheet & inside).reshape(N, N), hit.reshape(N, N).astype(np.float32),
            inside.reshape(N, N))


def robust_line(A, y, rounds=10, w0=None):
    """y ~ A @ coef, reweighted so that outliers stop counting."""
    w = np.ones(len(y)) if w0 is None else w0.copy()
    base = w.copy()
    for _ in range(rounds):
        coef = np.linalg.lstsq(A * w[:, None], y * w, rcond=None)[0]
        err = np.abs(A @ coef - y)
        w = base / (1 + (err / (1.5 * np.median(err[base > 0]) + 1e-9)) ** 4)
    return coef


SHARE = {"page": 1.0, "page+rim": 0.5, "page+hull": 0.5, "rim": 0.0, "hull": 0.0, "hull+page": 0.1, "hull+page3": 0.3}


def align(inv, page, sheet, hull, mode="hull", rim=6, warp=True, tol=3.0, quad=False, ref=None, ref_ok=None,
          a_fix=None):
    """Turn relative inverse depth into mm. Returns depth [N,N] (nan where it cannot be known) and the fit.

    Model: 1/z = a * inv + b, and with warp a and b each tilt across the picture (a plane in picture x, y), with
    quad a term in inv squared is added.
    Known geometry: the page (exact from the camera) and the hull's depth. The hull is never behind the true
    surface, and it is right near its outline in this view (the outline rays touch the object there), so
    hull pixels within `rim` crop pixels of the outline are used, and after a first fit also every hull pixel
    that the depth agrees with to `tol` mm (a hollow disagrees and drops out). SHARE[mode] is the page's say.
    ref, ref_ok: a better depth picture than the hull's (a fused model's) and where to use it; then all of it
    that agrees to `tol` is fitted.
    a_fix: the scale a per unit of the network's number, given and not fitted (see fuse.aligned_depths: a view that
    shows little but a flat lid of the hull can agree with the lid everywhere by taking a = 0).
    The fit returned is (a per unit of the network's number, then the other numbers as fitted).
    """
    obj = np.isfinite(hull)
    wide = cv2.dilate(obj.astype(np.uint8), np.ones((9, 9), np.uint8)) > 0
    pg = sheet & ~wide & np.isfinite(page)
    gy, gx = np.mgrid[0:N, 0:N] / N - 0.5
    scale = float(np.median(inv[obj])) if obj.any() else 1.0
    v = inv / scale  # near 1, so the columns are of a size

    a0 = None if a_fix is None else a_fix * scale

    def design(m):
        cols = ([] if a0 is not None else [v[m]]) + [np.ones(m.sum())]
        if warp:
            cols += [v[m] * gx[m], v[m] * gy[m], gx[m], gy[m]]
        if quad:
            cols += [v[m] ** 2]
        return np.stack(cols, 1).astype(np.float64)

    def apply(coef):
        if a0 is not None:
            coef = np.r_[a0, coef]
        q = coef[0] * v + coef[1]
        if warp:
            q = q + coef[2] * v * gx + coef[3] * v * gy + coef[4] * gx + coef[5] * gy
        if quad:
            q = q + coef[-1] * v ** 2
        with np.errstate(divide="ignore", invalid="ignore"):
            return np.where(q > 1e-5, 1000 / q, np.nan).astype(np.float32)

    share = SHARE[mode]
    edge = obj & ~(cv2.erode(obj.astype(np.uint8), np.ones((2 * rim + 1, 2 * rim + 1), np.uint8)) > 0)
    inner = cv2.erode(obj.astype(np.uint8), np.ones((5, 5), np.uint8)) > 0  # the outline pixels mix page and object
    edge &= inner
    target = hull if ref is None else ref
    sel = edge if ref is None else (inner & ref_ok & np.isfinite(ref))
    if sel.sum() < 100 or (share > 0 and pg.sum() < 100):
        return np.full((N, N), np.nan, np.float32), None
    for it in range(4):
        A = np.concatenate([design(pg), design(sel)])
        y = np.concatenate([1000 / page[pg], 1000 / target[sel]]).astype(np.float64)
        if a0 is not None:
            y = y - a0 * np.concatenate([v[pg], v[sel]])
        w0 = np.concatenate([np.full(pg.sum(), share / max(pg.sum(), 1)), np.full(sel.sum(), (1 - share) / sel.sum())])
        coef = robust_line(A, y, w0=w0 / w0.max())
        z = apply(coef)
        agree = inner & (np.abs(z - target) < (tol if np.isscalar(tol) else tol[min(it, len(tol) - 1)])) & (True if ref is None else ref_ok)
        if mode in ("page", "page+rim", "rim") or agree.sum() < 200:
            break
        sel = (edge | agree) if ref is None else agree
    coef = np.r_[a0, coef] if a0 is not None else coef
    return z, np.r_[coef[0] / scale, coef[1:]]
