"""A copy of a case in which the "page finder's" cameras are other cameras, so round 1 methods run unchanged.

usage: shadow.py WORLD CASE... [cams=refined|noisy|refined_TAG] [every=1]
Makes DATA/cams/worlds/WORLD/cases/CASE/ with links to the case's frames and truth, and a cams.npz whose
R_noisy, t_noisy are the chosen cameras (R, t stay the true ones, for scoring). Frames the camera file marks
keep = false are left out, as are frames skipped by every=. Then run any track with
SCAN_DEPTH_DATA=DATA/cams/worlds/WORLD and cameras "noisy".
"""
import json
import os
import shutil
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
from case import CASES, DATA  # noqa: E402

WORLDS = Path(os.environ.get("CAMS_WORLDS", DATA / "cams" / "worlds"))
REAL = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/cases")  # where the bench's cases are


def make(world, name, cams="refined", every=1, R=None, t=None, keep=None, K=None, dist=None):
    src = REAL / name
    dst = WORLDS / world / "cases" / name
    shutil.rmtree(dst, ignore_errors=True)
    (dst / "frames").mkdir(parents=True)
    z = dict(np.load(src / "cams.npz"))
    n = len(z["R"])
    if R is None and cams != "noisy":
        c = np.load(src / f"cams_{cams}.npz")
        R, t, keep = c["R"], c["t"], c["keep"]
        z["K"], z["dist"] = c["K"], c["dist"]
    elif R is None:
        R, t = z["R_noisy"], z["t_noisy"]
    keep = np.ones(n, bool) if keep is None else keep
    if K is not None:  # a found lens goes with the cameras that were fitted through it
        z["K"], z["dist"] = K, dist
    idx = np.array([i for i in range(0, n, every) if keep[i]])
    for k, i in enumerate(idx):
        os.symlink(src / "frames" / f"{i:03d}.jpg", dst / "frames" / f"{k:03d}.jpg")
    np.savez(dst / "cams.npz", K=z["K"], dist=z["dist"], R=z["R"][idx], t=z["t"][idx], R_noisy=R[idx], t_noisy=t[idx])
    for f in ("truth.npz", "scoregrid.npz"):
        os.symlink(src / f, dst / f)
    if len(idx) == n:
        os.symlink(src / "masks_true.npz", dst / "masks_true.npz")
        os.symlink(src / "depth_true.npz", dst / "depth_true.npz")
    else:
        np.savez_compressed(dst / "masks_true.npz", masks=np.load(src / "masks_true.npz")["masks"][idx])
    meta = json.loads((src / "meta.json").read_text())
    meta["frames"], meta["from_frames"], meta["cameras"] = len(idx), idx.tolist(), cams
    (dst / "meta.json").write_text(json.dumps(meta, indent=1))
    return dst


if __name__ == "__main__":
    o = dict(a.split("=") for a in sys.argv[1:] if "=" in a)
    args = [a for a in sys.argv[1:] if "=" not in a]
    for name in args[1:]:
        print(make(args[0], name, o.get("cams", "refined"), int(o.get("every", 1))))
