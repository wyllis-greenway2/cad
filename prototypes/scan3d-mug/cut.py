# usage: cut.py <dir with v1.png .. v7.png> : the mug cut out of each (v<n>_mask.png), and a sheet to look them over (cuts.png).
import sys, numpy as np, cv2
from marks import VIEWS
d = sys.argv[1]
tiles = []
for n, v in VIEWS.items():
    im = cv2.imread(f"{d}/v{n}.png")
    x0, y0, x1, y1 = v["box"]
    m = np.zeros(im.shape[:2], np.uint8); m[y0:y1, x0:x1] = cv2.GC_PR_BGD
    l, r, t, b = v["rim"]
    cx, hw, mid = (l + r) // 2, (r - l) // 2, (t + b) // 2
    body = np.array([[l + 8, mid], [r - 8, mid], [r - 40, v["low"] - 180], [cx + hw // 2, v["low"] - 40], [cx - hw // 2, v["low"] - 40], [l + 40, v["low"] - 180]])
    cv2.fillPoly(m, [body], cv2.GC_PR_FGD)
    cv2.ellipse(m, (cx, mid), (hw - 2, (b - t) // 2 - 2), 0, 0, 360, cv2.GC_PR_FGD, -1)
    cv2.fillPoly(m, [(body - [cx, mid]) .__mul__(7).__floordiv__(10) + [cx, mid + 60]], cv2.GC_FGD)
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 8, cv2.GC_INIT_WITH_MASK)
    out = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    k, lab, stat, _ = cv2.connectedComponentsWithStats(out)
    out = np.where(lab == 1 + np.argmax(stat[1:, 4]), 255, 0).astype(np.uint8)
    cv2.imwrite(f"{d}/v{n}_mask.png", out)
    shown = im.copy(); shown[out == 0] = (shown[out == 0] * 0.3 + (0, 120, 0)).astype(np.uint8)
    tiles.append(cv2.resize(shown[450:1500], (462, 525)))
tiles.append(np.zeros_like(tiles[0]))
cv2.imwrite(f"{d}/cuts.png", np.vstack([np.hstack(tiles[:4]), np.hstack(tiles[4:])]))
