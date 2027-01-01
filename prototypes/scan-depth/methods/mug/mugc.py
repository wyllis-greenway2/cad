"""Shared paths and helpers of the "mug" track (the one real scan). Data stays OUTSIDE the repo, under R2:
the page under the mug is a personal document. Pictures for the repo must show geometry only.
"""
import os
import sys
from pathlib import Path

UP = Path(os.environ.get("MUG_UPLOAD", "/tmp/claude-0/s/895284824290/scratchpad/mug-upload"))
R2 = UP / "r2"
os.environ["SCAN_DEPTH_DATA"] = str(R2)  # bench/case.py and every track then read and write under R2 only
os.environ.setdefault("OMP_NUM_THREADS", "2")
sys.modules["openvino_telemetry"] = None  # openvino would phone home; made unimportable it is skipped

import cv2  # noqa: E402
import numpy as np  # noqa: E402

cv2.setNumThreads(2)
HERE = Path(__file__).resolve().parent
METHODS = HERE.parent
sys.path.insert(0, str(METHODS.parent / "bench"))
WORK = UP / "work"  # what scan-fresh's run.py left
CASES = R2 / "cases"
SUFFIX = os.environ.get("MUG_SUFFIX", "")  # "t": the cases with every steep view added (add_top.py)


def tracked():
    """The page pipeline's cameras of the object video: frame number, R [n,3,3], t [n,3] in mm, K at 1440 size, lens."""
    p = np.load(WORK / "poses_tracked.npz")
    sel = np.nonzero(p["video"] == 1)[0]
    R = np.array([cv2.Rodrigues(r)[0] for r in p["rvec"][sel]])
    return dict(row=sel, frame=p["frame"][sel], R=R, t=p["tvec"][sel] * 1000, K=p["K"][sel[0]], dist=p["dist"])


def load_field(path):
    z = np.load(path)
    return z["field"], [z["x"], z["y"], z["z"]], np.float64(z["verts"]), np.int64(z["tris"])
