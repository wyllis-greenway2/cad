"""Found outline (red) and true outline (green) drawn on frames.  usage: look.py CASE OUT.png [TAG] [FRAME...]"""
import sys
from pathlib import Path

import cv2
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "bench"))
from case import load_case  # noqa: E402

c = load_case(sys.argv[1])
tag = sys.argv[3] if len(sys.argv) > 3 and not sys.argv[3].isdigit() else ""
frames = [int(a) for a in sys.argv[3:] if a.isdigit()] or [0, 12, 30, 42, 54, 66]
m = np.load(c.dir / f"masks_real{tag}.npz")["masks"]
tiles = []
for i in frames:
    im = c.frame(i)
    ys, xs = np.nonzero(c.masks[i] | m[i])
    x0, x1, y0, y1 = max(xs.min() - 25, 0), xs.max() + 25, max(ys.min() - 25, 0), ys.max() + 25
    for mask, colour in ((c.masks[i], (0, 255, 0)), (m[i], (0, 0, 255))):
        cv2.drawContours(im, cv2.findContours(mask.astype(np.uint8), cv2.RETR_LIST, cv2.CHAIN_APPROX_NONE)[0], -1, colour, 1)
    tiles.append(cv2.resize(im[y0:y1, x0:x1], (300, 300), interpolation=cv2.INTER_CUBIC))
cv2.imwrite(sys.argv[2], np.hstack(tiles), [cv2.IMWRITE_JPEG_QUALITY, 80])
