"""Shape from shading on the whole outline model: does one even colour under one lamp pull caps flat?

usage: flatten.py CASE [run=hull_noisy_strict] [cams=noisy] [rounds=10] [only_up=1] [out=FILE.npz]

The outline model keeps a roof over every flat top (its low cameras cannot see the top is flat). The roof's faces
slope towards and away from the lamp, so the model predicts bright and dark faces; the frames show one even
brightness. This tries to use that.
Assumes: ONE colour all over (no texture), one far lamp, and that the outline model is an outer bound.
Each round:
  1. brightness per corner of the current surface (median over views), fit  all-round + lamp * max(n . L, 0)
  2. the n . L each corner should have, from its brightness; the gap to what its normal gives is a slope the
     surface must gain along the lamp's direction in the surface:  (slope of the move) . (L - (n . L) n) = -gap
  3. least squares for the move (one equation per triangle), kept small and smooth, and never outside the
     outline model: moves are along the outline model's normals and the total may only go inwards.
"""
import sys
import time

import numpy as np
from scipy import sparse
from scipy.sparse.linalg import cg

import common as cm
import relief
import shadow

P = dict(rounds=10, damp=0.01, smooth=0.02, pull=0.002, wall=30.0, step=3, max_move=6.0,
         only_up=1)  # 1: only corners whose outline normal points up within about 35 degrees may move (roofs)


def slope_matrix(verts, tris, lt):
    """G with (G h)[triangle] = slope of h over the triangle along lt (mean of its corners; not unit length)."""
    a, b, c = (verts[tris[:, i]] for i in range(3))
    normal = np.cross(b - a, c - a)
    area2 = np.linalg.norm(normal, axis=1) + 1e-12
    normal = normal / area2[:, None]
    l = lt[tris].mean(1)
    coef = np.stack([np.einsum("ij,ij->i", np.cross(normal, opp), l) / area2 for opp in (c - b, a - c, b - a)], 1)
    rows = np.repeat(np.arange(len(tris)), 3)
    return sparse.coo_matrix((coef.ravel(), (rows, tris.ravel())), (len(tris), len(verts))).tocsr(), area2


def flatten(case, verts, tris, L, noisy, p=P, log=print):
    start = time.time()
    x0 = np.float64(verts)
    nh, tris = cm.normals_of(x0, tris)
    e = relief.edges_of(tris)
    S = relief.smoother(len(x0), e)
    nh = relief.smooth(S, nh, 3)
    nh /= np.linalg.norm(nh, axis=1, keepdims=True)
    rows = np.arange(len(e))
    D = sparse.coo_matrix((np.r_[-np.ones(len(e)), np.ones(len(e))], (np.r_[rows, rows], np.r_[e[:, 0], e[:, 1]])), (len(e), len(x0))).tocsr()
    Lap = D.T @ D
    H = np.zeros(len(x0))
    frames = range(0, case.n, int(p["step"]))
    for turn in range(int(p["rounds"])):
        x = x0 + H[:, None] * nh
        n, _ = cm.normals_of(x, tris)
        n = relief.smooth(S, n, 2)
        n /= np.linalg.norm(n, axis=1, keepdims=True)
        light, _ = cm.gather(case, x, n, cm.scene_of(x, tris), noisy, frames, blur=1.0)
        bright, seen = cm.middle(light)
        ok = seen >= 3
        bright = relief.smooth(S, np.where(ok, bright, 0), 1, ok)
        _, (a0, a1, b) = relief.explain(np.where(ok, bright, np.nan), n, L)
        face = n @ L
        should = np.clip((bright - a0 - a1 * -n[:, 2]) / b, 0, 1)  # the n . L the brightness asks for
        gap = np.where(ok, should - face.clip(0), 0)
        lt = L - face[:, None] * n
        G, area2 = slope_matrix(x, tris, lt)
        trust = (ok & ((face > 0.05) | (should > 0.1))).astype(float)
        w = trust[tris].min(1) * area2
        want = -gap[tris].mean(1)
        scale = float(np.median(area2))
        base = G.T @ sparse.diags(w) @ G + p["smooth"] * Lap + (p["damp"] + p["pull"]) * scale * sparse.identity(len(x0))
        rhs = G.T @ (w * want) - p["pull"] * scale * H
        out = np.zeros(len(x0), bool)
        for _ in range(3):  # corners that would leave the outline model are held at it, then solved again
            A = base + sparse.diags(out * p["wall"] * scale)
            dh, _ = cg(A, rhs - out * p["wall"] * scale * H, maxiter=600, rtol=1e-5)
            out = (H + dh) > 0
        dh = np.clip(dh, -p["max_move"], p["max_move"])
        if p["only_up"]:
            dh = np.where(nh[:, 2] < -0.82, dh, 0)
        H = np.minimum(H + dh, 0)
        log(f"  round {turn}: fit all-round {a0:.3f} {a1:+.3f} up, lamp {b:.3f}; gap rms {np.sqrt((gap[ok] ** 2).mean()):.3f}; "
            f"moved mean {-H.mean():.2f} max {-H.min():.1f} mm; {time.time() - start:.0f} s", flush=True)
    return x0 + H[:, None] * nh, tris, H


if __name__ == "__main__":
    from score import row, score
    opts = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    run, cams, out = opts.pop("run", "hull_noisy_strict"), opts.pop("cams", "noisy"), opts.pop("out", None)
    p = dict(P, **{k: float(v) for k, v in opts.items()})
    for name in [a for a in sys.argv[1:] if "=" not in a]:
        case = cm.load_case(name)
        noisy = cams == "noisy"
        verts, tris, _, _ = cm.hull(case, run)
        xs, ys, lit = shadow.page_light(case, verts, tris, noisy)
        L, _ = shadow.light_from_shadow(verts, xs, ys, lit)
        v, t, H = flatten(case, verts, tris, L, noisy, p)
        import json
        print(f"{name} on {run}, {cams} cameras")
        print(f"  outline | {row(json.loads((case.dir / 'baseline.json').read_text())[run])}")
        print(f"  shading | {row(score(case, v, t))}", flush=True)
        if out:
            np.savez_compressed(out, verts=v.astype(np.float32), tris=t.astype(np.int32))
