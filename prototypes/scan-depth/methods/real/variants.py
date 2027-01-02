"""A bench case with its cameras, lens and outlines each swapped for the found or the true version.

usage: variants.py CASE CODE...      e.g. variants.py cup__textured__phone__v144 RRR TTT NTT RRT TTR RTR TRR

CODE is three letters: cameras, lens, outlines.
  cameras   T true | N the bench's imitation of a page finder | R found by scan-fresh's track.py
  lens      T exact | R found by scan-fresh's calibrate.py
  outlines  T masks_true | R found by scan-fresh (depth network, then GrabCut at the rough model's edge)
Mixed camera and lens: a page finder fits a camera to the page THROUGH a lens, so the pair is solved again.
  RT: the page as the found camera and found lens drew it, fitted with the exact lens (what tracking alone costs)
  TR: the page as the true camera drew it, fitted with the found lens (what the lens alone costs, perfect tracking)
Writes DATA/cases/CASE__CODE/: the swapped cameras sit in the "noisy" slot of cams.npz with the chosen lens as K and
dist, hull_noisy.npz (8% of views may disagree) and hull_noisy_strict.npz are carved from the chosen outlines, and
baseline.json holds their scores. So round 1's methods run on it unchanged with their "noisy" option.
All variants of a case hold the same frames: those the real pipeline gave a camera and an outline.
(The "true" slot of such a folder keeps the true cameras; with a found lens it is not a camera of anything.)
"""
import json
import os
import shutil
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from adapt import carve  # noqa: E402
from case import CASES, load_case  # noqa: E402
from score import row, score  # noqa: E402

TAG = os.environ.get("REAL_TAG", "")  # e.g. _asis: the unchanged pipeline's files; the folder is then CASE__CODE_asis
GRID = np.float64([[x, y, 0] for x in range(0, 211, 30) for y in range(0, 298, 33)])


def refit(K0, d0, R, t, K1, d1):
    """Cameras that explain, through lens (K1, d1), the page as cameras R, t drew it through (K0, d0)."""
    Rs, ts = [], []
    for Ri, ti in zip(R, t):
        seen = cv2.projectPoints(GRID, cv2.Rodrigues(Ri)[0], ti, K0, d0)[0].reshape(-1, 2)
        ok, rv, tv = cv2.solvePnP(GRID, seen, K1, d1, flags=cv2.SOLVEPNP_IPPE)
        rv, tv = cv2.solvePnPRefineLM(GRID, seen, K1, d1, rv, tv)
        Rs.append(cv2.Rodrigues(rv)[0]), ts.append(tv.ravel())
    return np.array(Rs), np.array(ts)


def build(name, code, log=print):
    c = load_case(name)
    cr, mr = np.load(c.dir / f"cams_real{TAG}.npz"), np.load(c.dir / f"masks_real{TAG}.npz")
    keep = cr["ok"] & mr["ok"] & mr["masks"].any((1, 2))
    cams, lens, outl = code
    K, dist = (c.K, c.dist) if lens == "T" else (cr["K"], cr["dist"])
    if cams == "T":
        R, t = (c.R, c.t) if lens == "T" else refit(c.K, c.dist, c.R, c.t, K, dist)
    elif cams == "N":
        assert lens == "T"
        R, t = c.R_noisy, c.t_noisy
    else:
        R, t = (cr["R"], cr["t"]) if lens == "R" else refit(cr["K"], cr["dist"], cr["R"], cr["t"], K, dist)
    masks = c.masks if outl == "T" else mr["masks"]
    out = CASES / f"{name}__{code}{TAG}"
    (out / "frames").mkdir(parents=True, exist_ok=True)
    idx = np.nonzero(keep)[0]
    for k, i in enumerate(idx):
        link = out / "frames" / f"{k:03d}.jpg"
        if not link.exists():
            os.symlink(c.dir / "frames" / f"{i:03d}.jpg", link)
    for f in ("truth.npz", "scoregrid.npz"):
        if not (out / f).exists():
            os.symlink(c.dir / f, out / f)
    for f, key in (("masks_true.npz", "masks"), ("depth_true.npz", "depth")):
        if not (out / f).exists():
            if keep.all():
                os.symlink(c.dir / f, out / f)
            else:
                np.savez_compressed(out / f, **{key: getattr(c, key)[idx]})
    np.savez(out / "cams.npz", K=K, dist=dist, R=c.R[idx], t=c.t[idx], R_noisy=R[idx], t_noisy=t[idx])
    meta = dict(c.meta, frames=len(idx), variant=code, of=name, frames_of_parent=idx.tolist())
    (out / "meta.json").write_text(json.dumps(meta, indent=1))
    res = {}
    for file, q in (("hull_noisy", 0.08), ("hull_noisy_strict", 0.0)):
        h = carve(c, K, dist, R, t, masks, keep, q)
        np.savez_compressed(out / f"{file}.npz", **h)
        res[file] = score(c, h["verts"], h["tris"])
        log(f"| {name} | {code} | {file} | {row(res[file])} |", flush=True)
    (out / "baseline.json").write_text(json.dumps(res, indent=1))
    return out


if __name__ == "__main__":
    for code in sys.argv[2:]:
        build(sys.argv[1], code)
