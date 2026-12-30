# usage: cut.py <dir> : the object cut out of each photo (m<n>.png, at half the photo's size), and a sheet to look them over (cuts.jpg).
import sys, numpy as np, cv2
from marks import ROUGH
d = sys.argv[1]
tiles = []
for n, (wide, pts) in ROUGH.items():
    im = cv2.imread(f"{d}/f{n}.jpg"); im = cv2.resize(im, None, fx=0.5, fy=0.5, interpolation=cv2.INTER_AREA)
    poly = (np.array(pts) * im.shape[1] / wide).astype(np.int32)
    inside = np.zeros(im.shape[:2], np.uint8); cv2.fillPoly(inside, [poly], 1)
    k = np.ones((15, 15), np.uint8)
    m = np.full(im.shape[:2], cv2.GC_BGD, np.uint8)
    m[cv2.dilate(inside, k, iterations=4) > 0] = cv2.GC_PR_BGD
    m[inside > 0] = cv2.GC_PR_FGD
    m[cv2.erode(inside, k, iterations=4) > 0] = cv2.GC_FGD
    cv2.grabCut(im, m, None, np.zeros((1, 65)), np.zeros((1, 65)), 6, cv2.GC_INIT_WITH_MASK)
    out = np.where((m == cv2.GC_FGD) | (m == cv2.GC_PR_FGD), 255, 0).astype(np.uint8)
    out = cv2.morphologyEx(out, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    lab = cv2.connectedComponentsWithStats(out); out = np.where(lab[1] == 1 + np.argmax(lab[2][1:, 4]), 255, 0).astype(np.uint8)
    cv2.imwrite(f"{d}/m{n}.png", out)
    shown = im.copy(); shown[out == 0] = (shown[out == 0] * 0.3 + (0, 140, 0)).astype(np.uint8)
    s = 900 / max(shown.shape[:2]); shown = cv2.resize(shown, None, fx=s, fy=s)
    tiles.append(np.pad(shown, ((0, 900 - shown.shape[0]), (0, 900 - shown.shape[1]), (0, 0))))
cv2.imwrite(f"{d}/cuts.jpg", np.vstack([np.hstack(tiles[:3]), np.hstack(tiles[3:])]))
