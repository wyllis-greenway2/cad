"""Is the turn error against the AR cameras one fixed offset?  usage: python3 -I objectron_turn.py ID...

Reads the saved reconstruction. Prints the turn error as it is, then after taking out the one rotation (in the
camera's own frame) that all frames share, and that shared rotation as angles. A shared offset is a matter of
where the lens middle is taken to be, or of the two clocks, not of tracking.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import cv2
import numpy as np
import pycolmap

import align

DATA = Path("/tmp/claude-0/s/895284824290/scratchpad/scan-depth-data/pagefree/objectron")

for ident in sys.argv[1:]:
    for lens in ("known", "free"):
        d = DATA / ident.replace("/", "_")
        if not (d / f"colmap_{lens}" / "sparse").exists():
            continue
        ar = np.load(d / "ar.npz")
        recs = [pycolmap.Reconstruction(str(p)) for p in sorted((d / f"colmap_{lens}" / "sparse").iterdir())]
        rec = max(recs, key=lambda r: r.num_reg_images())
        got = {int(im.name[:3]): im.cam_from_world().matrix() for im in rec.images.values() if im.has_pose}
        i = np.array(sorted(got))
        R, t = np.array([got[k][:, :3] for k in i]), np.array([got[k][:, 3] for k in i])
        R, t, s = align.similarity(R, t, ar["R"][i], ar["t"][i] * 1000)
        pos, turn = align.errors(R, t, ar["R"][i], ar["t"][i] * 1000)
        rel = np.einsum("nij,nkj->nik", R, ar["R"][i])  # camera frame: found = rel @ AR
        U, _, Vt = np.linalg.svd(rel.mean(0))
        mean = U @ np.diag([1, 1, np.linalg.det(U @ Vt)]) @ Vt
        left = np.einsum("ij,njk->nik", mean.T, rel)
        rest = np.degrees(np.arccos(np.clip((np.trace(left, axis1=1, axis2=2) - 1) / 2, -1, 1)))
        print(ident, lens, "turn deg median", np.median(turn).round(2), "| shared offset (rotation vector, deg)",
              np.degrees(cv2.Rodrigues(mean)[0].ravel()).round(2), "| left after it: median", np.median(rest).round(3),
              "95%", np.percentile(rest, 95).round(3), "| position mm median", np.median(pos).round(2))
