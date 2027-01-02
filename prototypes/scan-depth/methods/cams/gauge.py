"""Camera error with the frame of reference taken out. Uses truth: for scoring only.

A set of cameras can be wrong in two ways: against each other (this bends the model), or all together, as if the
whole world were shifted, turned or scaled (this moves or sizes the model and leaves its shape alone). Here the
one shift, turn and scale of the world that best lays the cameras' view of the truth mesh on the true cameras'
view is found (7 numbers, least squares over all frames), and the error that is left is the first kind.

usage: gauge.py CASE [FILE...]    FILE: a camera file in the case (cams_real.npz, cams_refined*.npz); none: the
                                  page cameras (noisy) and cams_refined.npz
Prints per camera set: object px as measure.py has it, then world scale, shift mm, turn degrees, and object px left.
"""
import sys

import numpy as np
from scipy.optimize import least_squares
from scipy.spatial.transform import Rotation

import ba
import measure
from case import load_case


def fit(case, R, t, K, dist, frames):
    V = np.float64(case.truth["verts"])
    V = V[:: max(1, len(V) // 300)]
    lens_true, lens = ba.lens_of(case.K, case.dist), ba.lens_of(K, dist)
    rep = lambda R, t, X, lens: ba.project(np.repeat(R[None], len(X), 0), np.repeat(t[None], len(X), 0), X, lens)[0]
    want = [rep(case.R[i], case.t[i], V, lens_true) for i in frames]
    mid = V.mean(0)

    def miss(p):
        W = np.exp(p[6]) * (V - mid) @ Rotation.from_rotvec(p[:3]).as_matrix().T + mid + p[3:6]
        return np.stack([rep(R[i], t[i], W, lens) - w for i, w in zip(frames, want)])

    p = least_squares(lambda p: miss(p).ravel(), np.zeros(7), loss="huber", f_scale=1.0).x
    left = np.median(np.linalg.norm(miss(p), axis=2), axis=1)  # per frame
    return dict(p=p, mid=mid, scale=np.exp(p[6]), shift=np.linalg.norm(p[3:6]), shift_xyz=p[3:6], turn=np.degrees(np.linalg.norm(p[:3])), px=left)


def line(case, label, R, t, K, dist, frames):
    e = measure.errors(case, R, t, K, dist, frames=frames)
    g = fit(case, R, t, K, dist, frames)
    q = lambda a: f"{np.median(a):.2f} / {np.percentile(a, 95):.2f} / {a.max():.2f}"
    return (f"| {case.name} | {label} | {q(e['px'])} | {g['scale'] - 1:+.2%} | {g['shift']:.2f} "
            f"({g['shift_xyz'][0]:+.2f}, {g['shift_xyz'][1]:+.2f}, {g['shift_xyz'][2]:+.2f}) | {g['turn']:.2f} | {q(g['px'])} |")


if __name__ == "__main__":
    c = load_case(sys.argv[1])
    files = sys.argv[2:]
    if not files:
        print(line(c, "page cameras", c.R_noisy, c.t_noisy, c.K, c.dist, np.arange(c.n)), flush=True)
        files = ["cams_refined.npz"]
    for f in files:
        z = np.load(c.dir / f)
        frames = np.where(z["ok"])[0] if "ok" in z.files else z["used"]
        print(line(c, f[5:-4], z["R"], z["t"], z["K"], z["dist"], frames), flush=True)
