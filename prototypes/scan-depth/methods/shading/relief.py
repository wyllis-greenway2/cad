"""Fine relief from light and shade, pressed onto a coarse model.  usage: relief.py CASE [COARSE] [noisy|true] [key=value...]

COARSE: hull, hull_noisy_strict, hull_noisy (the bench's outline carves, made from TRUE outlines), or
        plain (relief_block and wavy_block only: the block without its relief, from the formula. An UPPER BOUND.)
Steps:
 1. the coarse mesh is split to about 0.5 mm corners; each corner gets the median brightness of all views that see it
 2. the lamp's direction comes from the shadow on the page (shadow.py)
 3. brightness is explained as  all-round light + lamp * max(n . L, 0)  fitted on the coarse normals
 4. two readings of what differs, each can be switched off:
    dark > 0:  darker than the tops of the neighbourhood reads as deeper (grooves, small shadows)
    gain > 0:  the leftover against the fit reads as a slope along the lamp's direction in the surface,
               n . L = n0 . L - slope; heights by least squares, one equation per triangle
 5. corners move along their normals by the height
Prints the bench's score and the distance to truth near the relief faces. See NOTES.md for what each reading is good for.
"""
import sys
import time

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import cg

import common as cm
import shadow

P = dict(split=1,        # times the coarse mesh is split in four
         wide_slope=10.0,  # mm: slope reading, the leftover's slow part over this size is dropped
         wide=4.0,       # mm: brightness is compared with its neighbourhood of about this size
         fine=1,         # smoothing rounds on the brightness itself
         pull=0.01,      # slope reading: pull of heights to zero
         smooth=0.0005,  # slope reading: weight of plain smoothness against the shading slopes
         limit=3.0,      # mm, heights are clipped to this
         min_tilt=0.25,  # below this sideways share of the lamp's direction the slope is not trusted
         dark=4.0,       # mm of sinking when all light is lost, against the neighbourhood
         quiet=0.2,      # share of light lost that still counts as nothing
         under=0.0,      # slope reading: 1 = shift the heights to lie under the coarse model (an outline model is an outer bound)
         gain=0.0)       # weight of the slope reading (off by default: it harms crisp relief, see NOTES.md)


def edges_of(tris):
    e = np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), 1)
    return np.unique(e, axis=0)


def smoother(n, e):
    """Matrix that replaces each corner's value by the mean of itself and its neighbours."""
    A = sparse.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n))
    A = A + A.T + sparse.identity(n)
    return sparse.diags(1 / np.asarray(A.sum(1)).ravel()) @ A


def smooth(S, v, rounds, ok=None):
    """Smooth v (values per corner) `rounds` times; corners where ok is False do not count."""
    if ok is None:
        for _ in range(rounds):
            v = S @ v
        return v
    w = ok.astype(float)
    v = np.where(ok, v, 0) if v.ndim == 1 else np.where(ok[:, None], v, 0)
    for _ in range(rounds):
        v, w = S @ v, S @ w
    return v / np.maximum(w, 1e-6) if v.ndim == 1 else v / np.maximum(w, 1e-6)[:, None]


def plain_block():
    """relief_block without its relief, as a 0.5 mm mesh. From the truth's formula: an upper bound only."""
    from skimage import measure
    import shapes
    axes = [shapes.lattice(shapes.CX - 46, shapes.CX + 46), shapes.lattice(shapes.CY - 36, shapes.CY + 36), shapes.lattice(-46, 2)]
    f = shapes.sample(lambda p: shapes.box(p, (-40, -30, 0), (40, 30, 40)), axes)
    v, t, _, _ = measure.marching_cubes(f, 0.0)
    return v * shapes.VOXEL + [a[0] for a in axes], t.astype(np.int64)


def explain(bright, n0, L):
    """Fit brightness = a0 + a1 * up + b * max(n0 . L, 0). Returns the fitted picture and b."""
    ok = np.isfinite(bright)
    use = ok.copy()
    for _ in range(5):
        A = np.c_[np.ones(len(n0)), -n0[:, 2], np.maximum(n0 @ L, 0)]
        sol = np.linalg.lstsq(A[use], bright[use], rcond=None)[0]
        res = np.abs(bright - A @ sol)
        use = ok & (res < np.nanpercentile(res[ok], 75))
    return A @ sol, sol


def heights(verts, tris, e, lt, s, trust, p):
    """Heights per corner whose slope along the lamp's direction matches `s`; least squares over triangles.

    In a triangle the slope of the height is a fixed mix of its three corner heights, so "slope along lt = s" is
    one plain equation per triangle. Nothing is assumed about the slope across the lamp's direction; a weak
    smoothness and a weak pull to zero settle what the shading does not say.
    """
    n = len(verts)
    a, b, c = (verts[tris[:, i]] for i in range(3))
    normal = np.cross(b - a, c - a)
    area2 = np.linalg.norm(normal, axis=1) + 1e-12  # twice the area
    normal = normal / area2[:, None]
    l = lt[tris].mean(1)
    want = s[tris].mean(1)
    w = trust[tris].min(1) * area2
    # slope of the height = sum over corners of h_i * (normal x opposite edge) / (2 area)
    coef = np.stack([np.einsum("ij,ij->i", np.cross(normal, opp), l) / area2 for opp in (c - b, a - c, b - a)], 1)
    rows = np.repeat(np.arange(len(tris)), 3)
    G = sparse.coo_matrix((coef.ravel(), (rows, tris.ravel())), (len(tris), n)).tocsr()
    rows = np.arange(len(e))
    D = sparse.coo_matrix((np.r_[-np.ones(len(e)), np.ones(len(e))], (np.r_[rows, rows], np.r_[e[:, 0], e[:, 1]])), (len(e), n)).tocsr()
    scale = float(np.median(area2))  # so that smooth and pull mean the same on a finer mesh
    A = G.T @ sparse.diags(w) @ G + p["smooth"] * (D.T @ D) + p["pull"] * scale * sparse.identity(n)
    h, _ = cg(A, G.T @ (w * want), maxiter=1500, rtol=1e-6)
    return np.clip(h, -p["limit"], p["limit"])


def slow(S, v, ok, reach):
    """The slow part of v: smoothed over about `reach` edges on the mesh, unseen corners left out."""
    return smooth(S, v, int(1.2 * reach ** 2) + 1, ok)


def observe(case, verts, tris, noisy, p=P, L=None, cache=None, log=print):
    """The slow step: fine mesh, smoothed normals, lamp direction and the median brightness of each corner."""
    if cache is not None and cache.exists():
        z = np.load(cache)
        return {k: z[k] for k in z.files}
    start = time.time()
    if L is None:
        xs, ys, lit = shadow.page_light(case, verts, tris, noisy)
        L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
    verts, tris = cm.finer(verts, tris, p["split"]) if p["split"] else (np.float64(verts), np.int64(tris))
    normals, tris = cm.normals_of(verts, tris)
    e = edges_of(tris)
    n0 = smooth(smoother(len(verts), e), normals, 6)
    n0 /= np.linalg.norm(n0, axis=1, keepdims=True)
    light, _ = cm.gather(case, verts, n0, cm.scene_of(verts, tris), noisy)
    bright, seen = cm.middle(light)
    with np.errstate(all="ignore"):
        spread = np.nanpercentile(light, 75, 0) - np.nanpercentile(light, 25, 0)
    obs = dict(verts=verts, tris=tris, n0=n0, L=L, bright=np.nan_to_num(bright), seen=seen, spread=np.nan_to_num(spread))
    log(f"  observe: {len(verts)} corners, light {np.round(L, 3)}, {time.time() - start:.0f} s", flush=True)
    if cache is not None:
        np.savez(cache, **obs)
    return obs


def solve(obs, p=P, log=print):
    """Heights along the normals from the brightness. Returns the moved corners and a dict of the steps between."""
    verts, tris, n0, L = obs["verts"], obs["tris"], obs["n0"], obs["L"]
    e = edges_of(tris)
    S = smoother(len(verts), e)
    length = np.linalg.norm(verts[e[:, 1]] - verts[e[:, 0]], axis=1) + 1e-9
    edge = float(np.median(length))
    ok = obs["seen"] >= 3
    bright = smooth(S, np.where(ok, obs["bright"], 0), p["fine"], ok) if p["fine"] else obs["bright"]
    model, (a0, a1, b) = explain(np.where(ok, bright, np.nan), n0, L)
    around = slow(S, bright, ok, p["wide"] / edge)  # the brightness of the neighbourhood
    face = n0 @ L
    lt = L - face[:, None] * n0
    tilt = np.linalg.norm(lt, axis=1)
    lt = lt / np.maximum(tilt, 1e-6)[:, None]
    h = np.zeros(len(verts))
    resid = np.where(ok, bright - model, 0)  # against the coarse model's own shading, slow part taken out
    left = np.where(ok, (resid - slow(S, resid, ok, p["wide_slope"] / edge)) / b, 0)
    top = around
    for _ in range(2):  # level with the tops: the neighbourhood's brightness without its own dark lines
        top = slow(S, np.maximum(bright, top), ok, p["wide"] / edge)
    dim = np.where(ok, np.clip((top - bright) / np.maximum(top, 1e-3), 0, 1), 0)  # share of light lost
    dim = np.maximum(dim - p["quiet"], 0) / (1 - p["quiet"])  # what is faint is taken to nothing
    if p["gain"]:  # gentle shade as slope along the lamp's direction
        s = -np.clip(left, -face.clip(0), 1 - face.clip(0)) / np.maximum(tilt, p["min_tilt"])
        trust = (ok & (face > 0.1)) * np.clip(tilt / p["min_tilt"], 0, 1)
        if p["dark"]:  # dark lines (small shadows, grooves) are the dark rule's; the slope reading keeps off them
            trust = trust * (smooth(S, (dim > 0).astype(float), 3) < 0.02)
        up = p["gain"] * heights(verts, tris, e, lt, s, trust, p)
        if p["under"]:  # the outline model is an outer bound: shift the bumps so that their tops touch it
            level = up
            for _ in range(3):
                level = slow(S, np.maximum(up, level), ok, 0.5 * p["wide_slope"] / edge)
            up = np.minimum(up - level, 0)
        h += up
    if p["dark"]:  # darker than the neighbourhood reads as deeper (the Impression tool's rule)
        h -= p["dark"] * dim
    h = np.clip(np.where(ok, h, 0), -p["limit"], p["limit"])
    moved = verts + h[:, None] * n0
    log(f"  solve: all-round {a0:.3f} {a1:+.3f} up, lamp {b:.3f}, heights {np.percentile(h, 1):+.2f}..{np.percentile(h, 99):+.2f} mm", flush=True)
    return moved, dict(h=h, bright=bright, model=model, left=left, dim=dim, ok=ok, fit=(a0, a1, b))


def refine(case, verts, tris, noisy, L=None, p=P, log=print, cache=None):
    """Returns the fine mesh (verts, tris), the moved verts, and a dict of what was measured on the way."""
    obs = observe(case, verts, tris, noisy, p, L, cache, log)
    moved, info = solve(obs, p, log)
    return obs["verts"], obs["tris"], moved, dict(info, **obs)


def near_relief(case, verts, tris, label, log=print):
    """Distance to truth on the two relief faces of relief_block (top, and the face at y = 118): both ways."""
    import open3d as o3d
    from score import on_surface
    t = case.truth
    rng = np.random.default_rng(1)
    out = {}
    for side, pick in (("top", lambda q: (q[:, 2] < -37) & (abs(q[:, 0] - 105) < 36) & (abs(q[:, 1] - 148) < 26)),
                       ("side", lambda q: (q[:, 1] < 121) & (abs(q[:, 0] - 105) < 36) & (q[:, 2] < -3) & (q[:, 2] > -37))):
        a = on_surface(t["verts"], t["tris"], 200000, rng)
        a = a[pick(a)]
        b = on_surface(verts, tris, 200000, rng)
        b = b[pick(b)]
        miss = cm.scene_of(verts, tris).compute_distance(o3d.core.Tensor(a), nthreads=2).numpy()
        off = cm.truth_distance(case, b)
        out[side] = [float(np.mean(miss)), float(np.percentile(miss, 95)), float(np.mean(off)), float(np.percentile(off, 95))]
        log(f"  {label:10s} {side:4s} face: truth to result mean {out[side][0]:.2f} p95 {out[side][1]:.2f} | "
            f"result to truth mean {out[side][2]:.2f} p95 {out[side][3]:.2f} mm", flush=True)
    return out


def main(name, coarse="hull", cams="true", **over):
    from score import row, score
    p = dict(P, **{k: float(v) if k not in ("split", "fine") else int(v) for k, v in over.items()})
    if coarse == "plain":
        p["split"] = 0
    case = cm.load_case(name)
    noisy = cams == "noisy"
    verts, tris = plain_block() if coarse == "plain" else cm.hull(case, coarse)[:2]
    fv, ft, moved, info = refine(case, verts, tris, noisy, p=p, cache=cm.OUT / f"obs_{name}_{coarse}_{cams}_{p['split']}.npz")
    print(f"{name} coarse={coarse} cameras={cams}")
    for label, v in (("coarse", fv), ("shading", moved)):
        print(f"  {label:10s} | {row(score(case, v, ft))}")
        if case.meta["shape"] == "relief_block":
            near_relief(case, v, ft, label)
    return fv, ft, moved, info


if __name__ == "__main__":
    args = [a for a in sys.argv[1:] if "=" not in a]
    main(*args, **dict(a.split("=") for a in sys.argv[1:] if "=" in a))
