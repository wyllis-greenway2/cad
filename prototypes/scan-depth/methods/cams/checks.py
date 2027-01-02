"""Catch a wild frame without truth: does a frame's outline agree with the solid the other frames carve?

outline_fit(case, R, t, field, axes, masks) -> per frame the share of the frame's outline that the picture of the
tolerant outline carve covers (8% of views may disagree, so one wild frame cannot spoil the carve). A frame whose
share is far below the others' is wild. how="iou" is the first version (intersection over union): it gave false
alarms on the bracket, where the tolerant carve is swollen and sticks out of good frames' outlines (6 of 72).
In this bench the outlines are the TRUE ones; a real scan has found cutouts, which are worse.

usage: checks.py CASE_FOLDER [iou]     (a case or shadow case with hull_noisy.npz; checks its "noisy" cameras)
"""
import sys
from pathlib import Path

import cv2
import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "bench"))
import ba  # noqa: E402
from case import load_case  # noqa: E402


def outline_fit(case, R, t, field, axes, masks, frames=None, how="covered"):
    pts = np.stack(np.meshgrid(*axes, indexing="ij"), -1)[field > 0]
    lens = ba.lens_of(case.K, case.dist)
    out = []
    for i in (range(len(R)) if frames is None else frames):
        xy, _ = ba.project(np.repeat(R[i][None], len(pts), 0), np.repeat(t[i][None], len(pts), 0), pts, lens)
        xy = np.round(xy).astype(int)
        ok = (xy[:, 0] >= 0) & (xy[:, 0] < case.width) & (xy[:, 1] >= 0) & (xy[:, 1] < case.height)
        im = np.zeros((case.height, case.width), np.uint8)
        im[xy[ok, 1], xy[ok, 0]] = 1
        im = cv2.morphologyEx(im, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8)) > 0  # a voxel is 2 to 3 px
        m = masks[i]
        out.append((im & m).sum() / max((im | m).sum() if how == "iou" else m.sum(), 1))
    return np.array(out)


def wild(fit, drop=0.05, mads=8.0):
    """Frames whose outline overlap is below the median by more than 'drop' and by more than 'mads' spreads."""
    med = np.median(fit)
    mad = np.median(np.abs(fit - med)) + 1e-6
    return (fit < med - drop) & (fit < med - mads * mad)


if __name__ == "__main__":
    c = load_case(sys.argv[1])
    z = np.load(c.dir / "hull_noisy.npz")
    how = sys.argv[2] if len(sys.argv) > 2 else "covered"
    fit = outline_fit(c, c.R_noisy, c.t_noisy, z["field"], [z["x"], z["y"], z["z"]], c.masks, how=how)
    print(f"{c.name} outline {how}: median {np.median(fit):.3f}, lowest {fit.min():.3f} (frame {fit.argmin()}), "
          f"wild frames {np.where(wild(fit))[0].tolist()}")
