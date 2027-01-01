"""Look at the mug alone: crops of frames with everything outside the outline model (grown a little) set to grey.
usage: peek.py CASE_DIR OUT.jpg [FRAME...]      No page shows, so such a picture may be looked at and kept.
"""
import sys

import numpy as np

from mugc import cv2
from case import load_case
import open3d as o3d


def mug_only(c, i, verts, tris, grow=3, side=420):
    """Frame i cut square round the model, page and room blanked. Returns the crop and its (x0, y0)."""
    im = c.frame(i)
    xy, _ = c.project(verts, i, True)
    mask = np.zeros(im.shape[:2], np.uint8)
    p = np.round(xy).astype(np.int32)
    for t in p[tris[::1]]:
        cv2.fillConvexPoly(mask, t, 1)
    mask = cv2.dilate(mask, np.ones((2 * grow + 1,) * 2, np.uint8)) if grow > 0 else cv2.erode(mask, np.ones((1 - 2 * grow,) * 2, np.uint8))
    im[mask == 0] = 127
    mid = np.round((xy.min(0) + xy.max(0)) / 2).astype(int)
    x0, y0 = max(mid[0] - side // 2, 0), max(mid[1] - side // 2, 0)
    return im[y0:y0 + side, x0:x0 + side], (x0, y0)


if __name__ == "__main__":
    c = load_case(sys.argv[1])
    z = np.load(c.dir / "hull_noisy.npz")
    frames = [int(a) for a in sys.argv[3:]] or list(range(0, c.n, c.n // 8))[:8]
    tiles = [cv2.copyMakeBorder(t, 0, 420 - t.shape[0], 0, 420 - t.shape[1], cv2.BORDER_CONSTANT, value=(127,) * 3)
             for t in (mug_only(c, i, z["verts"], z["tris"])[0] for i in frames)]
    rows = [np.hstack(tiles[k:k + 4]) for k in range(0, len(tiles), 4)]
    rows = [cv2.copyMakeBorder(r, 0, 0, 0, rows[0].shape[1] - r.shape[1], cv2.BORDER_CONSTANT, value=(127,) * 3) for r in rows]
    cv2.imwrite(sys.argv[2], np.vstack(rows), [cv2.IMWRITE_JPEG_QUALITY, 88])
