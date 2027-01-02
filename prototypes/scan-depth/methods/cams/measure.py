"""How far cameras are from the true ones. Uses truth: for scoring only.  usage: measure.py CASE [TAG]"""
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
import ba  # noqa: E402
from case import load_case  # noqa: E402


def errors(case, R, t, K=None, dist=None, frames=None):
    """Per frame: position mm, turn degrees, and how far the object lands from where the true camera and the
    true lens put it (px, median over 1500 corners of the truth mesh, as bench/checks/check_noisy.py)."""
    frames = np.arange(case.n) if frames is None else frames
    V = np.float64(case.truth["verts"])
    V = V[:: max(1, len(V) // 1500)]
    lens_true = ba.lens_of(case.K, case.dist)
    lens = lens_true if K is None else ba.lens_of(K, dist)
    pos, rot, px, px95 = [], [], [], []
    for i in frames:
        pos.append(np.linalg.norm(-R[i].T @ t[i] + case.R[i].T @ case.t[i]))
        rot.append(np.degrees(np.arccos(np.clip((np.trace(R[i] @ case.R[i].T) - 1) / 2, -1, 1))))
        rep = lambda R, t, lens: ba.project(np.repeat(R[None], len(V), 0), np.repeat(t[None], len(V), 0), V, lens)[0]
        d = np.linalg.norm(rep(R[i], t[i], lens) - rep(case.R[i], case.t[i], lens_true), axis=1)
        px.append(np.median(d)), px95.append(np.percentile(d, 95))
    return dict(pos=np.array(pos), rot=np.array(rot), px=np.array(px), px95=np.array(px95))


def line(e):
    q = lambda a: f"{np.median(a):.2f} / {np.percentile(a, 95):.2f} / {a.max():.2f}"
    return f"{q(e['pos'])} | {q(e['rot'])} | {q(e['px'])}"


if __name__ == "__main__":
    c = load_case(sys.argv[1])
    tag = sys.argv[2] if len(sys.argv) > 2 else ""
    z = np.load(c.dir / f"cams_refined{'_' + tag if tag else ''}.npz")
    fr = z["used"]
    print("position mm | turn degrees | object px   (median / 95% / worst over frames)")
    print("page    ", line(errors(c, c.R_noisy, c.t_noisy, frames=fr)))
    print("refined ", line(errors(c, z["R"], z["t"], z["K"], z["dist"], frames=fr)))
